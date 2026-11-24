import type { ProtegidoDeps, RequestState, VaultState } from "../ports";
import { fail, sendTranslated } from "./shared";

export async function cancelRequest(deps: ProtegidoDeps, input: { vault: VaultState; request: RequestState }): Promise<string> {
  if (input.request.status !== "pending") fail(6007, "protegido");
  const ix = deps.client.cancelRequest({ protegido: input.vault.protegido, vault: input.vault.address, requestId: input.request.id });
  return sendTranslated("protegido", () => deps.signer.send([ix]));
}
