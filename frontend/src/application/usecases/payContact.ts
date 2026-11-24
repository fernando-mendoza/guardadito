import { contactState } from "@/src/domain/contact";
import { remainingToday } from "@/src/domain/dailyBudget";
import { isFrozen } from "@/src/domain/freeze";

import type { ContactState, ProtegidoDeps, VaultState } from "../ports";
import { fail, sendTranslated } from "./shared";

export async function payContact(deps: ProtegidoDeps, input: { vault: VaultState; contact: ContactState; amount: bigint }): Promise<string> {
  const now = deps.clock.now();
  const v = input.vault;
  if (input.amount <= 0n) fail(6003, "protegido");
  if (isFrozen(now, v.frozenUntil)) fail(6001, "protegido");
  if (!contactState(input.contact.activeAt, now).active) fail(6004, "protegido");
  if (input.amount > remainingToday(v, now)) fail(6002, "protegido");
  if (input.amount > v.balance) fail(6008, "protegido");
  const ix = deps.client.payContact({ protegido: v.protegido, vault: v.address, mint: deps.mint, destination: input.contact.address, amount: input.amount });
  return sendTranslated("protegido", () => deps.signer.send([ix]));
}
