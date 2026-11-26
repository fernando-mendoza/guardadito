// A transaction is only valid for about a minute after its blockhash was read (150 blocks).
// The guardian's blockhash is read BEFORE the wallet opens (docs/wallet-mwa.md), so the time spent
// in the wallet eats into that minute. Past this age the wallet is not asked to sign something
// that would be rejected anyway. Pure TypeScript: unit-tested from anchor/tests.

import { UserError } from "../../domain/errors";

export const BLOCKHASH_MAX_AGE_MS = 45_000;
export const BLOCKHASH_TOO_OLD_MESSAGE = "Pasó mucho tiempo antes de firmar. Inténtalo de nuevo.";

export function blockhashTooOld(readAtMs: number, nowMs: number, maxAgeMs = BLOCKHASH_MAX_AGE_MS): boolean {
  return nowMs - readAtMs > maxAgeMs;
}

export function assertBlockhashFresh(readAtMs: number, nowMs: number): void {
  if (blockhashTooOld(readAtMs, nowMs)) throw new UserError(BLOCKHASH_TOO_OLD_MESSAGE);
}
