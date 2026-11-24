import { isValidAddress, utf8Length } from "@/src/domain/address";
import { MAX_LABEL_BYTES } from "@/src/domain/contact";
import { UserError, type Role } from "@/src/domain/errors";

import type { ContactState, VaultState } from "../ports";

// H10-CA3: validate before signing.
export function validateNewContact(v: VaultState, label: string, address: string, existing: ContactState[], role: Role): void {
  const name = label.trim();
  if (!name) throw new UserError("Escribe un nombre.");
  if (utf8Length(name) > MAX_LABEL_BYTES) throw new UserError("El nombre es muy largo.");
  const a = address.trim();
  const invalid = role === "protegido" ? "Esa dirección no se puede usar." : "Destino inválido.";
  if (!isValidAddress(a)) throw new UserError(role === "protegido" ? "Esa dirección no es válida. Revísala." : "Dirección Solana inválida.");
  if ([v.address, v.monedero, v.protegido, v.guardian].includes(a)) throw new UserError(invalid);
  if (existing.some((c) => c.address === a)) throw new UserError(role === "protegido" ? "Ese contacto ya está en tu lista." : "Ese contacto ya existe.");
}
