import { remainingToday } from "@/src/domain/dailyBudget";
import { isFrozen } from "@/src/domain/freeze";

import type { ProtegidoDeps, VaultState } from "../ports";
import { fail, sendTranslated } from "./shared";

export async function withdrawDaily(deps: ProtegidoDeps, input: { vault: VaultState; amount: bigint }): Promise<string> {
  const now = deps.clock.now();
  const v = input.vault;
  if (input.amount <= 0n) fail(6003, "protegido");
  if (isFrozen(now, v.frozenUntil)) fail(6001, "protegido");
  if (input.amount > remainingToday(v, now)) fail(6002, "protegido");
  if (input.amount > v.balance) fail(6008, "protegido");
  const ix = deps.client.withdrawDaily({ protegido: v.protegido, vault: v.address, mint: deps.mint, monedero: v.monedero, amount: input.amount });
  return sendTranslated("protegido", () => deps.signer.send([ix]));
}
