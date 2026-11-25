import { describeError, messageForCode, translateError, UserError, type Role } from "@/src/domain/errors";

import { txProgress } from "../txProgress";

// Every use case: validate with domain rules BEFORE signing, then send and translate errors.
export function fail(code: number, role: Role): never {
  throw new UserError(messageForCode(code, role));
}

export async function sendTranslated(role: Role, send: () => Promise<string>): Promise<string> {
  // The signer moves the stage on to "sending" and "confirming" (infrastructure/solana/tx.ts).
  txProgress.set(role === "guardian" ? "wallet" : "fingerprint");
  try {
    return await send();
  } catch (e) {
    if (typeof __DEV__ !== "undefined" && __DEV__) console.warn(`[tx:${role}] ${describeError(e)}`);
    throw new UserError(translateError(e, role));
  } finally {
    txProgress.set(null);
  }
}
