import type { ContactState, GuardianDeps, VaultState } from "../ports";
import { sendTranslated } from "./shared";

export async function cancelContact(deps: GuardianDeps, input: { vault: VaultState; contact: ContactState }): Promise<string> {
  const ix = deps.client.cancelContact({
    guardian: input.vault.guardian,
    vault: input.vault.address,
    address: input.contact.address,
    rentPayer: input.contact.rentPayer,
  });
  return sendTranslated("guardian", () => deps.signer.send([ix]));
}
