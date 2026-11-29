// A second, newer blockhash read from INSIDE the wallet session, right after the wallet authorizes.
//
// Why: a transaction is valid for about a minute after its blockhash was read. The blockhash is read
// before the wallet opens (tx.ts), so connecting and the wallet's own delay before it shows the sign
// sheet both eat into that minute. Measured with Phantom on devnet: 5 to 14 seconds to authorize plus
// 40 to 47 seconds until the sheet, and the signed transaction came back already expired
// ("Blockhash not found"). Reading the blockhash again at this point gives those seconds back.
//
// This is the ONE network read allowed inside the session (docs/wallet-mwa.md), under these rules:
//   - no timers: with the wallet in front this app's timers do not run, so the limit is the native
//     timeout of XMLHttpRequest, not setTimeout;
//   - it does not go through the request queue (rateLimit.ts waits on timers);
//   - it never throws and never waits longer than `timeoutMs`: on any failure the transaction keeps
//     the blockhash it already had.
import { config } from "../config";

export type FreshBlockhash = { blockhash: string; lastValidBlockHeight: number };

export function parseBlockhashAnswer(text: string): FreshBlockhash | null {
  try {
    const value = (JSON.parse(text) as { result?: { value?: { blockhash?: unknown; lastValidBlockHeight?: unknown } } }).result?.value;
    if (!value || typeof value.blockhash !== "string" || value.blockhash.length < 32) return null;
    if (typeof value.lastValidBlockHeight !== "number" || !Number.isFinite(value.lastValidBlockHeight)) return null;
    return { blockhash: value.blockhash, lastValidBlockHeight: value.lastValidBlockHeight };
  } catch {
    return null;
  }
}

export function freshBlockhash(timeoutMs = 3_000): Promise<FreshBlockhash | null> {
  return new Promise((resolve) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", config.rpcUrl);
      xhr.setRequestHeader("content-type", "application/json");
      xhr.timeout = timeoutMs;
      xhr.onload = () => resolve(xhr.status === 200 ? parseBlockhashAnswer(xhr.responseText) : null);
      xhr.onerror = () => resolve(null);
      xhr.ontimeout = () => resolve(null);
      xhr.onabort = () => resolve(null);
      xhr.send(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getLatestBlockhash", params: [{ commitment: "confirmed" }] }));
    } catch {
      resolve(null);
    }
  });
}
