import { messageForCode, translateError, UserError, type Role } from "@/src/domain/errors";

// Every use case: validate with domain rules BEFORE signing, then send and translate errors.
export function fail(code: number, role: Role): never {
  throw new UserError(messageForCode(code, role));
}

export async function sendTranslated(role: Role, send: () => Promise<string>): Promise<string> {
  try {
    return await send();
  } catch (e) {
    throw new UserError(translateError(e, role));
  }
}
