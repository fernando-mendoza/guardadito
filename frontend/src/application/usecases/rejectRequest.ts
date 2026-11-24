import type { GuardianDeps, RequestState, VaultState } from "../ports";
import { fail, sendTranslated } from "./shared";

export async function rejectRequest(deps: GuardianDeps, input: { vault: VaultState; request: RequestState }): Promise<string> {
  if (input.request.status !== "pending") fail(6007, "guardian");
  const ix = deps.client.rejectRequest({ guardian: input.vault.guardian, vault: input.vault.address, requestId: input.request.id });
  return sendTranslated("guardian", () => deps.signer.send([ix]));
}
