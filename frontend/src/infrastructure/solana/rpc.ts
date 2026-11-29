import "@/src/polyfills";

import { Connection } from "@solana/web3.js";

import { txProgress } from "@/src/application/txProgress";
import { devLog, isDev } from "@/src/utils/devLog";

import { config } from "../config";
import { createThrottle, rpcMethodOf } from "./rateLimit";

// Every HTTP request to the RPC goes through one queue (see rateLimit.ts).
// Measured on the public devnet endpoint (docs/rpc.md): about 35 requests per 10 seconds per IP
// address, and after one request too many it rejects everything for 10 to 13 seconds. Two phones on
// the same Wi-Fi share that budget, so each one keeps to 16: 11 for polling, the rest for signing.
const throttle = createThrottle({
  maxConcurrent: 3,
  minGapMs: 250,
  windowMs: 10_000,
  maxPerWindow: 16,
  backgroundPerWindow: 11,
  penaltyDefaultMs: 12_000,
  penaltyMarginMs: 2_500,
  penaltyMaxMs: 15_000,
  maxRetries: 1,
  urgentMaxRetries: 2,
  onRateLimited: ({ method, attempt, waitMs }) => devLog("rpc", `429 en ${method || "?"} (intento ${attempt}), la fila espera ${waitMs} ms`),
  // The button of the action in progress says the network is busy instead of only spinning.
  onUrgentWait: (waitMs) => txProgress.setBusy(waitMs > 700),
});

const throttledFetch = ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) =>
  throttle.request(rpcMethodOf(init?.body), () => fetch(input, init))) as typeof fetch;

let conn: Connection | null = null;

// Development only: Fast Refresh runs this module again and the previous connection would keep its
// websocket open. The public endpoint accepts 5 websocket connections per IP address (measured).
const previous = globalThis as unknown as { __guardaditoConn?: Connection };

export function connection(): Connection {
  if (!conn) {
    if (isDev() && previous.__guardaditoConn) {
      try {
        (previous.__guardaditoConn as unknown as { _rpcWebSocket: { close(): void } })._rpcWebSocket.close();
      } catch {
        // nothing to close
      }
    }
    conn = new Connection(config.rpcUrl, {
      commitment: "confirmed",
      wsEndpoint: config.wsUrl,
      fetch: throttledFetch,
      // The queue above already handles a 429; the built-in retry would only add requests.
      disableRetryOnRateLimit: true,
    });
    if (isDev()) previous.__guardaditoConn = conn;
  }
  return conn;
}

let scanConn: Connection | null = null;

// Connection for account scans (getProgramAccounts). The same one unless EXPO_PUBLIC_SCAN_RPC_URL
// names another endpoint. Same queue, no websocket.
export function scanConnection(): Connection {
  if (config.scanRpcUrl === config.rpcUrl) return connection();
  if (!scanConn) scanConn = new Connection(config.scanRpcUrl, { commitment: "confirmed", fetch: throttledFetch, disableRetryOnRateLimit: true });
  return scanConn;
}

export type BatchAnswer<T> = { result: T } | { error: string };

// Several calls in ONE HTTP request (a JSON-RPC batch). The endpoint counts the HTTP request once
// against the budget above, but each call still counts against the limit of its own method, and a
// call over that limit comes back as an error in its slot while the others succeed (docs/rpc.md).
export async function rpcBatch<T>(calls: { method: string; params: unknown[] }[]): Promise<BatchAnswer<T>[]> {
  if (calls.length === 0) return [];
  const body = JSON.stringify(calls.map((c, id) => ({ jsonrpc: "2.0", id, method: c.method, params: c.params })));
  const res = await throttledFetch(config.rpcUrl, { method: "POST", headers: { "content-type": "application/json" }, body });
  if (!res.ok) throw new Error(`${res.status} : ${await res.text()}`);
  const answers = (await res.json()) as { id: number; result?: T; error?: { message?: string } }[];
  const out: BatchAnswer<T>[] = calls.map(() => ({ error: "sin respuesta" }));
  for (const a of Array.isArray(answers) ? answers : []) {
    if (typeof a.id !== "number" || a.id < 0 || a.id >= out.length) continue;
    out[a.id] = a.error ? { error: a.error.message ?? "error" } : { result: a.result as T };
  }
  return out;
}
