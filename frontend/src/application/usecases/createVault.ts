import { UserError } from "@/src/domain/errors";
import type { Pairing } from "@/src/domain/pairing";
import { isValidName } from "@/src/domain/pairing";
import { validateRules } from "@/src/domain/rules";

import type { GuardianDeps, VaultState } from "../ports";
import { sendTranslated } from "./shared";

export async function createVault(
  deps: GuardianDeps,
  input: { pairing: Pairing; name: string; dailyCap: bigint; holdSecs: bigint; freezeSecs: bigint; fundingLamports: bigint },
): Promise<{ vault: VaultState; existed: boolean }> {
  const guardian = deps.signer.address();
  if (!guardian) throw new UserError("Conecta tu wallet primero.");
  const ruleError = validateRules(input.dailyCap, input.holdSecs, input.freezeSecs);
  if (ruleError) throw new UserError(ruleError);
  if (!isValidName(input.name)) throw new UserError("El nombre debe tener de 1 a 24 letras.");
  const { protegido, monedero } = input.pairing;
  if (protegido === guardian || monedero === guardian) throw new UserError("Ese código es de tu propia wallet.");

  // H6-CA4: if a vault already exists for this pair, open it instead of creating another.
  const vaultAddr = deps.client.vaultPda(guardian, protegido);
  const existing = await deps.reader.get(vaultAddr);
  if (existing) return { vault: existing, existed: true };

  const ix = deps.client.createVault({
    guardian,
    protegido,
    monedero,
    mint: deps.mint,
    name: input.name.trim(),
    dailyCap: input.dailyCap,
    holdSecs: input.holdSecs,
    freezeSecs: input.freezeSecs,
    fundingLamports: input.fundingLamports,
  });
  await sendTranslated("guardian", () => deps.signer.send([ix]));
  const created = await deps.reader.get(vaultAddr);
  if (!created) throw new UserError("La bóveda se creó pero aún no aparece. Actualiza en unos segundos.");
  deps.reader.noteVault(guardian, vaultAddr);
  return { vault: created, existed: false };
}
