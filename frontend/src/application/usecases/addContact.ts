import type { ProtegidoDeps, VaultState } from "../ports";
import { sendTranslated } from "./shared";
import { validateNewContact } from "./validateContact";

export async function addContact(deps: ProtegidoDeps, input: { vault: VaultState; label: string; address: string }): Promise<string> {
  const existing = await deps.reader.contacts(input.vault.address);
  validateNewContact(input.vault, input.label, input.address, existing, "protegido");
  const ix = deps.client.addContact({
    protegido: input.vault.protegido,
    vault: input.vault.address,
    address: input.address.trim(),
    label: input.label.trim(),
  });
  const signature = await sendTranslated("protegido", () => deps.signer.send([ix]));
  deps.reader.noteContact(input.vault.address, input.address.trim());
  return signature;
}
