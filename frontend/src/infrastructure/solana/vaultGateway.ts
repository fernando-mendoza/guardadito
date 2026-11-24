import { PublicKey } from "@solana/web3.js";
import bs58 from "bs58";

import type { ContactState, RequestState, VaultEvent, VaultReader, VaultState } from "@/src/application/ports";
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

import { connection } from "./rpc";

const discFilter = (d: Uint8Array) => ({ memcmp: { offset: 0, bytes: bs58.encode(d) } });

// Per-signature cache: a confirmed transaction never changes.
const txEventCache = new Map<string, VaultEvent[]>();

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}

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

  const withBalance = async (address: string, a: VaultAccount): Promise<VaultState> => ({
    address,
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
    balance: await tokenBalance(address, a.mint),
  });

  const findVaults = async (offset: number, key: string) => {
    const accs = await connection().getProgramAccounts(programKey, {
      commitment: "confirmed",
      filters: [discFilter(ACCOUNT_DISCRIMINATORS.Vault), { memcmp: { offset, bytes: key } }],
    });
    return Promise.all(accs.map((a) => withBalance(a.pubkey.toBase58(), decodeVault(new Uint8Array(a.account.data)))));
  };

  return {
    findByGuardian: (guardian) => findVaults(8, guardian),
    findByProtegido: async (protegido) => (await findVaults(40, protegido))[0] ?? null,

    async get(vault) {
      const info = await connection().getAccountInfo(new PublicKey(vault), "confirmed");
      if (!info) return null;
      return withBalance(vault, decodeVault(new Uint8Array(info.data)));
    },

    async contacts(vault): Promise<ContactState[]> {
      const accs = await connection().getProgramAccounts(programKey, {
        commitment: "confirmed",
        filters: [discFilter(ACCOUNT_DISCRIMINATORS.Contact), { memcmp: { offset: 8, bytes: vault } }],
      });
      return accs
        .map((a) => {
          const c = decodeContact(new Uint8Array(a.account.data));
          return { address: c.address, pda: a.pubkey.toBase58(), label: c.label, activeAt: c.activeAt, addedBy: c.addedBy, rentPayer: c.rentPayer };
        })
        .sort((x, y) => x.label.localeCompare(y.label));
    },

    async requests(vault): Promise<RequestState[]> {
      const accs = await connection().getProgramAccounts(programKey, {
        commitment: "confirmed",
        filters: [discFilter(ACCOUNT_DISCRIMINATORS.Request), { memcmp: { offset: 8, bytes: vault } }],
      });
      return accs
        .map((a) => {
          const r = decodeRequest(new Uint8Array(a.account.data));
          return { pda: a.pubkey.toBase58(), id: r.id, amount: r.amount, destination: r.destination, status: r.status, createdAt: r.createdAt, resolvedAt: r.resolvedAt };
        })
        .sort((x, y) => Number(y.id - x.id));
    },

    async history(vault): Promise<VaultEvent[]> {
      const sigs = await connection().getSignaturesForAddress(new PublicKey(vault), { limit: 50 }, "confirmed");
      const ok = sigs.filter((s) => !s.err);
      const lists = await mapLimit(ok, 5, async (s) => {
        const cached = txEventCache.get(s.signature);
        if (cached) return cached;
        const tx = await connection().getTransaction(s.signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
        const events = parseEventsFromLogs(tx?.meta?.logMessages ?? [])
          .filter((e) => e.data.vault === vault)
          .map((e) => ({ kind: e.name, ts: (e.data.ts as bigint) ?? BigInt(s.blockTime ?? 0), signature: s.signature, data: e.data }));
        if (tx) txEventCache.set(s.signature, events);
        return events;
      });
      return lists.flat().sort((a, b) => Number(b.ts - a.ts));
    },

    solBalance: async (a) => BigInt(await connection().getBalance(new PublicKey(a), "confirmed")),
    tokenBalance,
    accountExists: async (a) => !!(await connection().getAccountInfo(new PublicKey(a), "confirmed")),

    subscribe(vault, onChange) {
      const c = connection();
      const ids: number[] = [];
      try {
        ids.push(c.onAccountChange(new PublicKey(vault), () => onChange(), { commitment: "confirmed" }));
        ids.push(c.onLogs(programKey, () => onChange(), "confirmed"));
      } catch {
        // websocket unavailable: polling still refreshes every 10 s
      }
      return () => {
        c.removeAccountChangeListener(ids[0]).catch(() => {});
        if (ids[1] !== undefined) c.removeOnLogsListener(ids[1]).catch(() => {});
      };
    },
  };
}
