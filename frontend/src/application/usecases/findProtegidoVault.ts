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
    if (vault?.protegido === protegido) return vault;
  }
  const found = await deps.reader.findByProtegido(protegido);
  if (found) await deps.pin.set(found.address);
  return found;
}
