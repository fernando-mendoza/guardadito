import { UserError } from "@/src/domain/errors";

import type { GuardianDeps, VaultState } from "../ports";
import { sendTranslated } from "./shared";
import { validateNewContact } from "./validateContact";

export async function addTrustedContact(deps: GuardianDeps, input: { vault: VaultState; label: string; address: string }): Promise<string> {
  const guardian = deps.signer.address();
  if (!guardian) throw new UserError("Conecta tu wallet primero.");
  const existing = await deps.reader.contacts(input.vault.address);
  validateNewContact(input.vault, input.label, input.address, existing, "guardian");
  const ix = deps.client.addContactTrusted({ guardian, vault: input.vault.address, address: input.address.trim(), label: input.label.trim() });
  return sendTranslated("guardian", () => deps.signer.send([ix]));
}
