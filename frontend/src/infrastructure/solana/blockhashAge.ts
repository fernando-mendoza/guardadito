// A transaction is only valid for 150 blocks after its blockhash was read. How long that is depends
// on the cluster: measured on devnet on 2026-11-29, one block every 250 ms, so about 38 seconds
// (with 400 ms blocks it would be a minute). The guardian's blockhash is read BEFORE the wallet opens
// and again right after the wallet authorizes (freshBlockhash.ts). This limit applies when that
// second read fails: past this age the wallet is not asked to sign something that would be rejected
// anyway. It leaves about 18 seconds to sign and send. Pure TypeScript: unit-tested from anchor/tests.

import { UserError } from "../../domain/errors";

export const BLOCKHASH_MAX_AGE_MS = 20_000;
export const BLOCKHASH_TOO_OLD_MESSAGE = "Pasó mucho tiempo antes de firmar. Inténtalo de nuevo.";

export function blockhashTooOld(readAtMs: number, nowMs: number, maxAgeMs = BLOCKHASH_MAX_AGE_MS): boolean {
  return nowMs - readAtMs > maxAgeMs;
}

export function assertBlockhashFresh(readAtMs: number, nowMs: number): void {
  if (blockhashTooOld(readAtMs, nowMs)) throw new UserError(BLOCKHASH_TOO_OLD_MESSAGE);
}
