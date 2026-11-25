import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";

import type { GuardianDeps, ProtegidoDeps } from "@/src/application/ports";
import { isNetworkError } from "@/src/domain/errors";
import { config } from "@/src/infrastructure/config";
import { programClient, systemClock, vaultReader } from "@/src/infrastructure/container";
import { useMonedero } from "@/src/infrastructure/pollar/monedero";
import { deviceKeySigner } from "@/src/infrastructure/signers/deviceKeySigner";
import { createGuardianSigner } from "@/src/infrastructure/signers/mwaGuardianSigner";

import { useSession } from "./session";

// The TDD (§6.10) says 10 s. On the public devnet RPC two phones polling every 10 s hit the rate
// limit, and the websocket in useVaultLive already refreshes on every change, so polling is the fallback.
const POLL = 20_000;
const HISTORY_POLL = 40_000;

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
    queryFn: () => vaultReader.findByProtegido(protegido!),
    enabled: !!protegido,
    refetchInterval: interval,
  });
}

export function useVaultsByGuardian(guardian: string | null) {
  return useQuery({
    queryKey: ["vaults-by-guardian", guardian],
    queryFn: () => vaultReader.findByGuardian(guardian!),
    enabled: !!guardian,
    refetchInterval: POLL,
  });
}

export function useVault(vault: string | null | undefined) {
  return useQuery({ queryKey: ["vault", vault], queryFn: () => vaultReader.get(vault!), enabled: !!vault, refetchInterval: POLL });
}

export function useContacts(vault: string | null | undefined) {
  return useQuery({ queryKey: ["contacts", vault], queryFn: () => vaultReader.contacts(vault!), enabled: !!vault, refetchInterval: POLL });
}

export function useRequests(vault: string | null | undefined) {
  return useQuery({ queryKey: ["requests", vault], queryFn: () => vaultReader.requests(vault!), enabled: !!vault, refetchInterval: POLL });
}

export function useHistory(vault: string | null | undefined) {
  return useQuery({ queryKey: ["history", vault], queryFn: () => vaultReader.history(vault!), enabled: !!vault, refetchInterval: HISTORY_POLL });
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

// Websocket on top of polling: any change in the vault/program refreshes all queries.
export function useVaultLive(vault: string | null | undefined) {
  const qc = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!vault) return;
    const unsub = vaultReader.subscribe(vault, () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => qc.invalidateQueries(), 800);
    });
    return () => {
      unsub();
      if (timer.current) clearTimeout(timer.current);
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
