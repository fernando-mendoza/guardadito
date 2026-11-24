import { isValidAddress } from "@/src/domain/address";
import { translateError, UserError } from "@/src/domain/errors";

import type { ProtegidoDeps, VaultState } from "../ports";
import { fail } from "./shared";

export async function payFromMonedero(
  deps: ProtegidoDeps,
  input: { vault: VaultState; destination: string; amount: bigint },
): Promise<{ signature: string }> {
  const dest = input.destination.trim();
  if (!isValidAddress(dest)) throw new UserError("Esa dirección no es válida. Revísala.");
  if (dest === input.vault.monedero) throw new UserError("Esa es la dirección de tu propio monedero.");
  if (input.amount <= 0n) fail(6003, "protegido");
  const balance = await deps.reader.tokenBalance(input.vault.monedero, deps.mint);
  if (input.amount > balance) throw new UserError("No tienes suficiente en tu monedero.");
  try {
    return await deps.monedero.pay(dest, input.amount);
  } catch (e) {
    throw new UserError(translateError(e, "protegido"));
  }
}
