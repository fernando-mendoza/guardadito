import { PublicKey } from "@solana/web3.js";
import bs58 from "bs58";

import type { ContactState, RequestState, VaultEvent, VaultFields, VaultReader, VaultState } from "@/src/application/ports";
import {
  ACCOUNT_DISCRIMINATORS,
  decodeContact,
  decodeRequest,
  decodeVault,
  getAssociatedTokenAddress,
  parseEventsFromLogs,
  type ProgramClient,
  type VaultAccount,
} from "@/src/program";

import { devLog } from "@/src/utils/devLog";

import { createKeyCache, MAX_ACCOUNTS_PER_CALL, requestIdsToRead } from "./discovery";
import { connection, rpcBatch, scanConnection } from "./rpc";

// Scans (getProgramAccounts) only discover addresses; see discovery.ts. Between scans the accounts
// are read by key. Contacts are rescanned more often because the other phone can add one.
const vaultKeys = createKeyCache(60_000);
const contactKeys = createKeyCache(30_000);
const requestCounts = new Map<string, bigint>();

const discFilter = (d: Uint8Array) => ({ memcmp: { offset: 0, bytes: bs58.encode(d) } });

// Per-signature cache: a confirmed transaction never changes.
const txEventCache = new Map<string, VaultEvent[]>();
// Transactions read per history refresh, and how many of a vault are still unread.
const HISTORY_CHUNK = 5;
const historyGaps = new Map<string, number>();

export function createVaultReader(client: ProgramClient): VaultReader {
  const programKey = new PublicKey(client.programId);

  const tokenBalance = async (owner: string, mint: string): Promise<bigint> => {
    try {
      const res = await connection().getTokenAccountBalance(new PublicKey(getAssociatedTokenAddress(owner, mint)), "confirmed");
      return BigInt(res.value.amount);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/could not find account|Invalid param|not a Token account/i.test(msg)) return 0n;
      throw e;
    }
  };

  const fields = (a: VaultAccount): VaultFields => ({
    guardian: a.guardian,
    protegido: a.protegido,
    monedero: a.monedero,
    mint: a.mint,
    name: a.name,
    dailyCap: a.dailyCap,
    holdSecs: a.holdSecs,
    freezeSecs: a.freezeSecs,
    tzOffsetSecs: a.tzOffsetSecs,
    dayIndex: a.dayIndex,
    spentToday: a.spentToday,
    frozenUntil: a.frozenUntil,
    requestCount: a.requestCount,
  });

  const withBalance = async (address: string, a: VaultAccount): Promise<VaultState> => ({
    address,
    ...fields(a),
    balance: await tokenBalance(address, a.mint),
  });

  const getMany = async (keys: string[]) => {
    const out: ({ data: Uint8Array } | null)[] = [];
    for (let i = 0; i < keys.length; i += MAX_ACCOUNTS_PER_CALL) {
      const part = keys.slice(i, i + MAX_ACCOUNTS_PER_CALL).map((k) => new PublicKey(k));
      out.push(...(await connection().getMultipleAccountsInfo(part, "confirmed")));
    }
    return out;
  };

  const findVaults = async (offset: number, key: string) => {
    const cacheId = `${offset}:${key}`;
    const known = vaultKeys.get(cacheId);
    if (known && known.length > 0) {
      const infos = await getMany(known);
      // A missing account means the list is stale: fall through to a scan.
      if (infos.every((i) => i)) return Promise.all(known.map((k, i) => withBalance(k, decodeVault(new Uint8Array(infos[i]!.data)))));
    }
    const accs = await scanConnection().getProgramAccounts(programKey, {
      commitment: "confirmed",
      filters: [discFilter(ACCOUNT_DISCRIMINATORS.Vault), { memcmp: { offset, bytes: key } }],
    });
    // An empty answer is not remembered: a phone waiting to be paired must see its vault at once.
    if (accs.length > 0) vaultKeys.set(cacheId, accs.map((a) => a.pubkey.toBase58()));
    return Promise.all(accs.map((a) => withBalance(a.pubkey.toBase58(), decodeVault(new Uint8Array(a.account.data)))));
  };

  const toContact = (pda: string, data: Uint8Array): ContactState => {
    const c = decodeContact(data);
    return { address: c.address, pda, label: c.label, activeAt: c.activeAt, addedBy: c.addedBy, rentPayer: c.rentPayer };
  };
  const byLabel = (list: ContactState[]) => list.sort((x, y) => x.label.localeCompare(y.label));

  return {
    findByGuardian: (guardian) => findVaults(8, guardian),
    findByProtegido: async (protegido) => (await findVaults(40, protegido))[0] ?? null,

    async get(vault) {
      const info = await connection().getAccountInfo(new PublicKey(vault), "confirmed");
      if (!info) return null;
      return withBalance(vault, decodeVault(new Uint8Array(info.data)));
    },

    async contacts(vault): Promise<ContactState[]> {
      const known = contactKeys.get(vault);
      if (known) {
        // A cancelled contact is a closed account: it comes back empty and drops out of the list.
        const infos = await getMany(known);
        return byLabel(known.flatMap((pda, i) => (infos[i] ? [toContact(pda, new Uint8Array(infos[i]!.data))] : [])));
      }
      const accs = await scanConnection().getProgramAccounts(programKey, {
        commitment: "confirmed",
        filters: [discFilter(ACCOUNT_DISCRIMINATORS.Contact), { memcmp: { offset: 8, bytes: vault } }],
      });
      contactKeys.set(vault, accs.map((a) => a.pubkey.toBase58()));
      return byLabel(accs.map((a) => toContact(a.pubkey.toBase58(), new Uint8Array(a.account.data))));
    },

    async contact(vault, address): Promise<ContactState | null> {
      const pda = client.contactPda(vault, address);
      const info = await connection().getAccountInfo(new PublicKey(pda), "confirmed");
      return info ? toContact(pda, new Uint8Array(info.data)) : null;
    },

    // One call: the vault (for its request counter) plus every request derived from it.
    async requests(vault): Promise<RequestState[]> {
      let count = requestCounts.get(vault) ?? 0n;
      for (;;) {
        const ids = requestIdsToRead(count);
        const pdas = ids.map((id) => client.requestPda(vault, id));
        const [vaultInfo, ...infos] = await getMany([vault, ...pdas]);
        if (!vaultInfo) return [];
        const total = decodeVault(new Uint8Array(vaultInfo.data)).requestCount;
        requestCounts.set(vault, total);
        // More requests than we asked for (first read, or several created at once): ask again.
        if (total > ids[ids.length - 1] + 1n) {
          count = total;
          continue;
        }
        return pdas
          .flatMap((pda, i) => {
            const info = infos[i];
            if (!info) return [];
            const r = decodeRequest(new Uint8Array(info.data));
            return [{ pda, id: r.id, amount: r.amount, destination: r.destination, status: r.status, createdAt: r.createdAt, resolvedAt: r.resolvedAt }];
          })
          .sort((x, y) => Number(y.id - x.id));
      }
    },

    noteVault(guardian, vault) {
      vaultKeys.add(`8:${guardian}`, vault);
    },
    noteContact(vault, address) {
      contactKeys.add(vault, client.contactPda(vault, address));
    },
    rescan() {
      vaultKeys.clear();
      contactKeys.clear();
    },

    historyMissing: (vault) => historyGaps.get(vault) ?? 0,

    async history(vault): Promise<VaultEvent[]> {
      const sigs = await connection().getSignaturesForAddress(new PublicKey(vault), { limit: 50 }, "confirmed");
      const ok = sigs.filter((s) => !s.err);
      // The transactions the app has not seen yet are read a few at a time, newest first, in ONE
      // HTTP request. The public RPC allows 10 getTransaction calls per 10 seconds per IP address:
      // reading them all at once lost most of them. The rest come on the next refresh, which is
      // sooner while something is missing (historyMissing).
      const missing = ok.filter((s) => !txEventCache.has(s.signature)).slice(0, HISTORY_CHUNK);
      if (missing.length > 0) {
        const answers = await rpcBatch<{ meta?: { logMessages?: string[] | null } | null } | null>(
          missing.map((s) => ({ method: "getTransaction", params: [s.signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed", encoding: "json" }] })),
        );
        missing.forEach((s, i) => {
          const answer = answers[i];
          // Rejected or not available yet: it stays missing and is asked again.
          if (!("result" in answer) || !answer.result) return;
          const events = parseEventsFromLogs(answer.result.meta?.logMessages ?? [], client.programId)
            .filter((e) => e.data.vault === vault)
            .map((e) => ({ kind: e.name, ts: (e.data.ts as bigint) ?? BigInt(s.blockTime ?? 0), signature: s.signature, data: e.data }));
          txEventCache.set(s.signature, events);
        });
      }
      historyGaps.set(vault, ok.filter((s) => !txEventCache.has(s.signature)).length);
      return ok.flatMap((s) => txEventCache.get(s.signature) ?? []).sort((a, b) => Number(b.ts - a.ts));
    },

    solBalance: async (a) => BigInt(await connection().getBalance(new PublicKey(a), "confirmed")),
    tokenBalance,
    accountExists: async (a) => !!(await connection().getAccountInfo(new PublicKey(a), "confirmed")),

    subscribe(vault, onChange, onVault) {
      const c = connection();
      const ids: number[] = [];
      const changed = (why: string) => {
        devLog("live", why);
        onChange();
      };
      try {
        ids.push(
          c.onAccountChange(
            new PublicKey(vault),
            (info) => {
              // The notification carries the account: hand it over so the screen does not wait for a read.
              try {
                const a = decodeVault(new Uint8Array(info.data));
                requestCounts.set(vault, a.requestCount);
                onVault?.(fields(a));
              } catch {
                // unreadable account: the refresh below still runs
              }
              changed("cambió la cuenta de la bóveda");
            },
            { commitment: "confirmed" },
          ),
        );
        ids.push(
          c.onLogs(
            programKey,
            (l) => {
              if (l.err) return;
              let events: ReturnType<typeof parseEventsFromLogs>;
              try {
                events = parseEventsFromLogs(l.logs, client.programId).filter((e) => e.data.vault === vault);
              } catch {
                return changed("evento sin leer");
              }
              // Transactions of other vaults share the program: ignore them.
              if (events.length === 0) return;
              // A contact added from the other phone: learn its address here, no scan needed.
              for (const e of events) if (e.name === "ContactAdded") contactKeys.add(vault, client.contactPda(vault, e.data.address as string));
              changed(events.map((e) => e.name).join(", "));
            },
            "confirmed",
          ),
        );
      } catch {
        // websocket unavailable: polling still refreshes
      }
      return () => {
        if (ids[0] !== undefined) c.removeAccountChangeListener(ids[0]).catch(() => {});
        if (ids[1] !== undefined) c.removeOnLogsListener(ids[1]).catch(() => {});
      };
    },
  };
}
