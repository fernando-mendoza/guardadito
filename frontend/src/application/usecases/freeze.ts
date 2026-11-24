import type { GuardianDeps, VaultState } from "../ports";
import { sendTranslated } from "./shared";

export async function freeze(deps: GuardianDeps, input: { vault: VaultState }): Promise<string> {
  const ix = deps.client.freeze({ guardian: input.vault.guardian, vault: input.vault.address });
  return sendTranslated("guardian", () => deps.signer.send([ix]));
}
