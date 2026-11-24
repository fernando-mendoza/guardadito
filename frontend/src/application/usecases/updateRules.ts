import { UserError } from "@/src/domain/errors";
import { validateRules } from "@/src/domain/rules";

import type { GuardianDeps, VaultState } from "../ports";
import { sendTranslated } from "./shared";

export async function updateRules(
  deps: GuardianDeps,
  input: { vault: VaultState; dailyCap: bigint; holdSecs: bigint; freezeSecs: bigint },
): Promise<string> {
  const err = validateRules(input.dailyCap, input.holdSecs, input.freezeSecs);
  if (err) throw new UserError(err);
  const ix = deps.client.updateRules({
    guardian: input.vault.guardian,
    vault: input.vault.address,
    dailyCap: input.dailyCap,
    holdSecs: input.holdSecs,
    freezeSecs: input.freezeSecs,
  });
  return sendTranslated("guardian", () => deps.signer.send([ix]));
}
