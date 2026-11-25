import "@/src/polyfills";

import { Connection } from "@solana/web3.js";

import { config } from "../config";
import { createThrottle, rpcMethodOf } from "./rateLimit";

// Every HTTP request to the RPC goes through one queue (see rateLimit.ts). The public devnet
// endpoint limits requests per IP, and two phones on the same network share that limit.
// 4 starts per second per phone keeps two phones under 100 requests per 10 seconds.
const throttle = createThrottle({
  maxConcurrent: 3,
  minGapMs: 250,
  maxRetries: 4,
  baseBackoffMs: 600,
  maxBackoffMs: 8_000,
  urgentMaxBackoffMs: 1_000,
  onRateLimited: ({ method, attempt, waitMs }) => {
    if (__DEV__) console.warn(`[rpc] 429 en ${method || "?"} (intento ${attempt}), espero ${waitMs} ms`);
  },
});

const throttledFetch = ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) =>
  throttle.request(rpcMethodOf(init?.body), () => fetch(input, init))) as typeof fetch;

let conn: Connection | null = null;

export function connection(): Connection {
  if (!conn) {
    conn = new Connection(config.rpcUrl, {
      commitment: "confirmed",
      wsEndpoint: config.wsUrl,
      fetch: throttledFetch,
      // The queue above already retries a 429; the built-in retry would only add requests.
      disableRetryOnRateLimit: true,
    });
  }
  return conn;
}
