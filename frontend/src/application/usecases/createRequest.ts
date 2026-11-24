import { contactState } from "@/src/domain/contact";
import { UserError } from "@/src/domain/errors";

import type { ContactState, ProtegidoDeps, VaultState } from "../ports";
import { fail, sendTranslated } from "./shared";

// destination: the monedero, or an active contact. Allowed even when frozen.
export async function createRequest(
  deps: ProtegidoDeps,
  input: { vault: VaultState; amount: bigint; contact: ContactState | null },
): Promise<string> {
  const v = input.vault;
  if (input.amount <= 0n) fail(6003, "protegido");
  if (input.contact && !contactState(input.contact.activeAt, deps.clock.now()).active) fail(6004, "protegido");
  const fresh = await deps.reader.get(v.address);
  if (!fresh) throw new UserError("No encontramos tu guardadito.");
  const destination = input.contact ? input.contact.address : v.monedero;
  const ix = deps.client.createRequest({
    protegido: v.protegido,
    vault: v.address,
    requestId: fresh.requestCount,
    destination,
    viaContact: !!input.contact,
    amount: input.amount,
  });
  return sendTranslated("protegido", () => deps.signer.send([ix]));
}
