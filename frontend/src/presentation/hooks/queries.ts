import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import type { GuardianDeps, ProtegidoDeps } from "@/src/application/ports";
import { findProtegidoVault } from "@/src/application/usecases/findProtegidoVault";
import { createVaultExpectations, patchVaultData, type VaultPatch } from "@/src/application/vaultExpectations";
import { isNetworkError } from "@/src/domain/errors";
import { config } from "@/src/infrastructure/config";
import { programClient, systemClock, vaultReader } from "@/src/infrastructure/container";
import { useMonedero } from "@/src/infrastructure/pollar/monedero";
import { deviceKeySigner } from "@/src/infrastructure/signers/deviceKeySigner";
import { createGuardianSigner } from "@/src/infrastructure/signers/mwaGuardianSigner";

import { useSession } from "./session";

// 10 s, as in the TDD (§6.10). It is affordable because a refresh reads accounts by address
// (docs/rpc.md); the websocket in useVaultLive is a bonus that drops often on the public RPC.
const POLL = 10_000;
// The history costs one call per transaction it has not seen yet: slower.
const HISTORY_POLL = 40_000;
// While part of the history is still unread: the next piece.
const HISTORY_FILL = 6_000;

// The three queries that hold vaults, by key prefix.
const VAULT_QUERIES = ["vaults-by-guardian", "vault-by-protegido", "vault"] as const;
// How long a read that disagrees with what the app just saw is treated as stale (docs/rpc.md).
const AFTER_ACTION_MS = 15_000;
const AFTER_PUSH_MS = 5_000;
const expectations = createVaultExpectations();

// Shows a vault change on screen now and keeps it there until a read confirms it.
export function showVaultChange(qc: QueryClient, address: string, patch: VaultPatch, ttlMs = AFTER_ACTION_MS) {
  expectations.expect(address, patch, ttlMs);
  for (const key of VAULT_QUERIES) qc.setQueriesData({ queryKey: [key] }, (old: unknown) => patchVaultData(old, address, patch));
}

export function useNow(intervalMs = 1_000): bigint {
  const [now, setNow] = useState(systemClock.now());
  useEffect(() => {
    const id = setInterval(() => setNow(systemClock.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function useProtegidoAddress() {
  return useQuery({ queryKey: ["protegido-address"], queryFn: () => deviceKeySigner.address(), staleTime: Infinity });
}

export function useVaultByProtegido(protegido: string | null | undefined, interval = POLL) {
  return useQuery({
    queryKey: ["vault-by-protegido", protegido],
    queryFn: async () => {
      const pin = { get: () => useSession.getState().protegidoVault, set: (vault: string) => useSession.getState().update({ protegidoVault: vault }) };
      return expectations.apply(await findProtegidoVault({ reader: vaultReader, pin }, protegido!));
    },
    enabled: !!protegido,
    refetchInterval: interval,
  });
}

export function useVaultsByGuardian(guardian: string | null) {
  return useQuery({
    queryKey: ["vaults-by-guardian", guardian],
    queryFn: async () => (await vaultReader.findByGuardian(guardian!)).map((v) => expectations.apply(v)),
    enabled: !!guardian,
    refetchInterval: POLL,
  });
}

export function useVault(vault: string | null | undefined) {
  return useQuery({ queryKey: ["vault", vault], queryFn: async () => expectations.apply(await vaultReader.get(vault!)), enabled: !!vault, refetchInterval: POLL });
}

export function useContacts(vault: string | null | undefined) {
  return useQuery({ queryKey: ["contacts", vault], queryFn: () => vaultReader.contacts(vault!), enabled: !!vault, refetchInterval: POLL });
}

export function useRequests(vault: string | null | undefined) {
  return useQuery({ queryKey: ["requests", vault], queryFn: () => vaultReader.requests(vault!), enabled: !!vault, refetchInterval: POLL });
}

export function useHistory(vault: string | null | undefined) {
  return useQuery({
    queryKey: ["history", vault],
    queryFn: () => vaultReader.history(vault!),
    enabled: !!vault,
    // The first load comes in pieces (the RPC limits how many transactions can be read at once).
    refetchInterval: () => (vault && vaultReader.historyMissing(vault) > 0 ? HISTORY_FILL : HISTORY_POLL),
  });
}

export function useSol(address: string | null | undefined) {
  return useQuery({ queryKey: ["sol", address], queryFn: () => vaultReader.solBalance(address!), enabled: !!address, refetchInterval: POLL });
}

export function useToken(owner: string | null | undefined, mint = config.usdcMint) {
  return useQuery({
    queryKey: ["token", owner, mint],
    queryFn: () => vaultReader.tokenBalance(owner!, mint),
    enabled: !!owner,
    refetchInterval: POLL,
  });
}

// Websocket on top of polling: a change in the vault refreshes all queries. The notification of the
// vault account carries its new state, so that part reaches the screen without a read.
// One subscription per vault for the whole app, however many screens ask for it.
const liveSubs = new Map<string, { users: number; stop: () => void }>();

export function useVaultLive(vault: string | null | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!vault) return;
    let sub = liveSubs.get(vault);
    if (!sub) {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const unsub = vaultReader.subscribe(
        vault,
        () => {
          if (timer) clearTimeout(timer);
          // Reads already on their way are kept (see useAction): no duplicates.
          timer = setTimeout(() => qc.invalidateQueries(undefined, { cancelRefetch: false }), 800);
        },
        (fields) => showVaultChange(qc, vault, fields, AFTER_PUSH_MS),
      );
      sub = {
        users: 0,
        stop: () => {
          unsub();
          if (timer) clearTimeout(timer);
        },
      };
      liveSubs.set(vault, sub);
    }
    const mine = sub;
    mine.users += 1;
    return () => {
      mine.users -= 1;
      if (mine.users === 0) {
        mine.stop();
        liveSubs.delete(vault);
      }
    };
  }, [vault, qc]);
}

export function useOffline(...errors: unknown[]): boolean {
  return errors.some((e) => e && isNetworkError(e));
}

export function useGuardianDeps(): GuardianDeps {
  const mode = useSession((s) => s.guardianMode);
  const address = useSession((s) => s.guardianAddress);
  return useMemo(
    () => ({ reader: vaultReader, client: programClient, clock: systemClock, mint: config.usdcMint, signer: createGuardianSigner(mode, address) }),
    [mode, address],
  );
}

export function useProtegidoDeps(): ProtegidoDeps {
  const monedero = useMonedero();
  return useMemo(
    () => ({ reader: vaultReader, client: programClient, clock: systemClock, mint: config.usdcMint, signer: deviceKeySigner, monedero }),
    [monedero],
  );
}
