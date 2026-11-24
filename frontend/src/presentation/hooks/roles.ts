import type { ContactState, RequestState, VaultState } from "@/src/application/ports";
import { contactState } from "@/src/domain/contact";
import type { HistoryContext } from "@/src/domain/history";

import { useContacts, useNow, useOffline, useProtegidoAddress, useRequests, useVaultByProtegido, useVaultLive, useVaultsByGuardian } from "./queries";
import { useSession } from "./session";

// Protegido: the device key -> its vault.
export function useProtegidoVault() {
  const key = useProtegidoAddress();
  const vaultQ = useVaultByProtegido(key.data);
  useVaultLive(vaultQ.data?.address);
  return { key, vaultQ, vault: vaultQ.data ?? null, offline: useOffline(vaultQ.error) };
}

// Guardián: the connected wallet -> its vaults; the selected one is kept in the session.
export function useGuardianVault() {
  const address = useSession((s) => s.guardianAddress);
  const selected = useSession((s) => s.guardianVault);
  const vaultsQ = useVaultsByGuardian(address);
  const vaults = vaultsQ.data ?? [];
  const vault = vaults.find((v) => v.address === selected) ?? vaults[0] ?? null;
  useVaultLive(vault?.address);
  return { address, vaultsQ, vaults, vault, offline: useOffline(vaultsQ.error) };
}

export function usePendingCounts(vault: VaultState | null) {
  const now = useNow(5_000);
  const contacts = useContacts(vault?.address).data ?? [];
  const requests = useRequests(vault?.address).data ?? [];
  const pendingRequests = requests.filter((r) => r.status === "pending");
  const pendingContacts = contacts.filter((c) => !contactState(c.activeAt, now).active);
  return { pendingRequests, pendingContacts, total: pendingRequests.length + pendingContacts.length };
}

export function historyContext(vault: VaultState, contacts: ContactState[], requests: RequestState[], name: string): HistoryContext {
  return {
    name,
    guardian: vault.guardian,
    monedero: vault.monedero,
    labelFor: (a) => contacts.find((c) => c.address === a)?.label,
    requestAmount: (id) => requests.find((r) => r.id === id)?.amount,
  };
}
