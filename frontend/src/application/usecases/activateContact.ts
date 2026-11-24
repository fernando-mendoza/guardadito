import { contactState } from "@/src/domain/contact";

import type { ContactState, GuardianDeps, VaultState } from "../ports";
import { fail, sendTranslated } from "./shared";

export async function activateContact(deps: GuardianDeps, input: { vault: VaultState; contact: ContactState }): Promise<string> {
  if (contactState(input.contact.activeAt, deps.clock.now()).active) fail(6005, "guardian");
  const ix = deps.client.activateContact({ guardian: input.vault.guardian, vault: input.vault.address, address: input.contact.address });
  return sendTranslated("guardian", () => deps.signer.send([ix]));
}
