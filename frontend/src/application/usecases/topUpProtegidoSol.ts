import { UserError } from "@/src/domain/errors";
import { systemTransferIx } from "@/src/program";

import type { GuardianDeps, VaultState } from "../ports";
import { sendTranslated } from "./shared";

// H18: not a program instruction; a plain SystemProgram.transfer guardian -> protegido.
export async function topUpProtegidoSol(deps: GuardianDeps, input: { vault: VaultState; lamports: bigint }): Promise<string> {
  const guardian = deps.signer.address();
  if (!guardian) throw new UserError("Conecta tu wallet primero.");
  const sol = await deps.reader.solBalance(guardian);
  if (sol < input.lamports + 5_000n) throw new UserError("Te falta SOL de devnet para la recarga.");
  return sendTranslated("guardian", () => deps.signer.send([systemTransferIx(guardian, input.vault.protegido, input.lamports)]));
}
