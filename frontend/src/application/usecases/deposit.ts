import { UserError } from "@/src/domain/errors";

import type { GuardianDeps, VaultState } from "../ports";
import { fail, sendTranslated } from "./shared";

export async function deposit(deps: GuardianDeps, input: { vault: VaultState; amount: bigint }): Promise<string> {
  const guardian = deps.signer.address();
  if (!guardian) throw new UserError("Conecta tu wallet primero.");
  if (input.amount <= 0n) fail(6003, "guardian");
  const balance = await deps.reader.tokenBalance(guardian, deps.mint);
  if (balance < input.amount) throw new UserError("No tienes suficientes USDC de devnet.");
  const ix = deps.client.deposit({ depositor: guardian, vault: input.vault.address, mint: deps.mint, amount: input.amount });
  return sendTranslated("guardian", () => deps.signer.send([ix]));
}
