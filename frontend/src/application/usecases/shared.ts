import { describeError, messageForCode, translateError, UserError, type Role } from "@/src/domain/errors";

import { devLog } from "../../utils/devLog";
import { txProgress } from "../txProgress";

// Every use case: validate with domain rules BEFORE signing, then send and translate errors.
export function fail(code: number, role: Role): never {
  throw new UserError(messageForCode(code, role));
}

export async function sendTranslated(role: Role, send: () => Promise<string>): Promise<string> {
  // The signer moves the stage on: wallet or fingerprint, then "sending" and "confirming".
  txProgress.set("preparing");
  try {
    return await send();
  } catch (e) {
    devLog(`tx:${role}`, describeError(e));
    throw new UserError(translateError(e, role));
  } finally {
    txProgress.set(null);
  }
}
