import { contactState } from "@/src/domain/contact";
import { isFrozen } from "@/src/domain/freeze";

import type { GuardianDeps, RequestState, VaultState } from "../ports";
import { fail, sendTranslated } from "./shared";

export async function approveRequest(deps: GuardianDeps, input: { vault: VaultState; request: RequestState }): Promise<string> {
  const v = input.vault;
  const req = input.request;
  const now = deps.clock.now();
  if (req.status !== "pending") fail(6007, "guardian");
  if (isFrozen(now, v.frozenUntil)) fail(6001, "guardian");
  if (req.amount > v.balance) fail(6008, "guardian");
  let contactExists = false;
  if (req.destination !== v.monedero) {
    const contact = (await deps.reader.contacts(v.address)).find((c) => c.address === req.destination);
    if (!contact || !contactState(contact.activeAt, now).active) fail(6004, "guardian");
    contactExists = true;
  }
  const ix = deps.client.approveRequest({
    guardian: v.guardian,
    vault: v.address,
    mint: deps.mint,
    requestId: req.id,
    destination: req.destination,
    contactExists,
  });
  return sendTranslated("guardian", () => deps.signer.send([ix]));
}
