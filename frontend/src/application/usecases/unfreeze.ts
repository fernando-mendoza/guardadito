import { isFrozen } from "@/src/domain/freeze";

import type { GuardianDeps, VaultState } from "../ports";
import { fail, sendTranslated } from "./shared";

export async function unfreeze(deps: GuardianDeps, input: { vault: VaultState }): Promise<string> {
  if (!isFrozen(deps.clock.now(), input.vault.frozenUntil)) fail(6011, "guardian");
  const ix = deps.client.unfreeze({ guardian: input.vault.guardian, vault: input.vault.address });
  return sendTranslated("guardian", () => deps.signer.send([ix]));
}
