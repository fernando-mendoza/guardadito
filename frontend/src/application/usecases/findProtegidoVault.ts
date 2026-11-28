import type { Address, VaultReader, VaultState } from "../ports";

export interface VaultPin {
  get(): Address | null;
  set(vault: Address): Promise<void>;
}

// Anyone can create a vault that names this phone's key as protegido. The phone keeps the first
// vault it paired with and reads it by address; a later vault with the same protegido is ignored.
export async function findProtegidoVault(deps: { reader: Pick<VaultReader, "get" | "findByProtegido">; pin: VaultPin }, protegido: Address): Promise<VaultState | null> {
  const pinned = deps.pin.get();
  if (pinned) {
    const vault = await deps.reader.get(pinned);
    // A read that does not find it is not proof it is gone (a vault is never closed): keep the pin
    // and let the next refresh ask again, instead of scanning and taking whatever comes first.
    if (!vault) throw new Error("pinned vault not found");
    if (vault.protegido === protegido) return vault;
  }
  const found = await deps.reader.findByProtegido(protegido);
  if (found) await deps.pin.set(found.address);
  return found;
}
