// Client-side throttle for a rate-limited RPC.
// Pure TypeScript, no React Native imports: it is unit-tested from anchor/tests.
//
// Measured on the public devnet endpoint (docs/rpc.md): about 35 requests in 10 seconds per IP
// address, counted per HTTP request. One request too many and the server answers 429 to EVERYTHING
// from that address for the next 10 to 13 seconds. Two phones on the same Wi-Fi share that budget.
//
// - A budget per window: background requests stop early so that the ones a signature is waiting
//   on always find room.
// - At most `maxConcurrent` requests in flight and at least `minGapMs` between two starts.
// - Urgent requests jump ahead of the polling.
// - After a 429 nothing is sent until the penalty is over. Asking again sooner cannot work, and
//   it is one more request the server counts.

export type ThrottleOptions = {
  maxConcurrent: number;
  minGapMs: number;
  // Requests this client may start in any `windowMs`.
  windowMs: number;
  maxPerWindow: number;
  // Background requests (polling) stop here; the rest of maxPerWindow is kept for urgent ones.
  backgroundPerWindow: number;
  // How long the server rejects everything after a 429: Retry-After plus a margin, or the default.
  penaltyDefaultMs: number;
  penaltyMarginMs: number;
  penaltyMaxMs: number;
  // Tries after a 429. Polling asks again by itself, so it needs few.
  maxRetries: number;
  urgentMaxRetries?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  onRateLimited?: (info: { method: string; attempt: number; waitMs: number }) => void;
  // An urgent request has to wait `waitMs` (penalty or budget); 0 when it starts. For the UI.
  onUrgentWait?: (waitMs: number) => void;
};

type ResponseLike = { status: number; headers?: { get(name: string): string | null } };
type Job = { urgent: boolean; start: () => void };

// Requests that block a person who just tapped "confirm".
const URGENT_METHODS = new Set(["sendTransaction", "simulateTransaction", "getLatestBlockhash", "getSignatureStatuses"]);

export function rpcMethodOf(body: unknown): string {
  if (typeof body !== "string") return "";
  return /"method"\s*:\s*"([^"]+)"/.exec(body)?.[1] ?? "";
}

export function isUrgentMethod(method: string): boolean {
  return URGENT_METHODS.has(method);
}

export function createThrottle(opts: ThrottleOptions) {
  const now = opts.now ?? (() => Date.now());
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const queue: Job[] = [];
  const starts: number[] = []; // start times inside the current window, oldest first
  let active = 0;
  let lastStart = -Infinity;
  let blockedUntil = -Infinity;
  let timer = 0; // only the newest scheduled wake-up acts

  // Milliseconds until a job of this kind may start; 0 means now.
  const waitFor = (urgent: boolean): number => {
    const t = now();
    while (starts.length > 0 && starts[0] <= t - opts.windowMs) starts.shift();
    let wait = Math.max(lastStart + opts.minGapMs - t, blockedUntil - t, 0);
    const cap = urgent ? opts.maxPerWindow : opts.backgroundPerWindow;
    if (starts.length >= cap) wait = Math.max(wait, starts[starts.length - cap] + opts.windowMs - t);
    return wait;
  };

  const pump = () => {
    while (queue.length > 0 && active < opts.maxConcurrent) {
      const job = queue[0];
      const wait = waitFor(job.urgent);
      if (wait > 0) {
        if (job.urgent) opts.onUrgentWait?.(wait);
        // A newer pump (an urgent job arrived, a request finished) replaces this wake-up.
        const mine = ++timer;
        void sleep(wait).then(() => {
          if (mine === timer) pump();
        });
        return;
      }
      queue.shift();
      active += 1;
      lastStart = now();
      starts.push(lastStart);
      if (job.urgent) opts.onUrgentWait?.(0);
      job.start();
    }
  };

  const schedule = <T>(urgent: boolean, fn: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const job: Job = {
        urgent,
        start: () => {
          fn()
            .then(resolve, reject)
            .finally(() => {
              active -= 1;
              pump();
            });
        },
      };
      // Urgent jobs go after the urgent ones already waiting and before all the polling.
      const firstNormal = urgent ? queue.findIndex((j) => !j.urgent) : -1;
      if (firstNormal === -1) queue.push(job);
      else queue.splice(firstNormal, 0, job);
      pump();
    });

  const penalty = (res: ResponseLike): number => {
    const retryAfter = Number(res.headers?.get("retry-after"));
    const ms = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 + opts.penaltyMarginMs : opts.penaltyDefaultMs;
    return Math.min(ms, opts.penaltyMaxMs);
  };

  // Runs `send` through the queue. A 429 closes the queue for the penalty and the request goes
  // again after it. The last answer is returned as is.
  const request = async <R extends ResponseLike>(method: string, send: () => Promise<R>): Promise<R> => {
    const urgent = isUrgentMethod(method);
    const retries = urgent ? opts.urgentMaxRetries ?? opts.maxRetries : opts.maxRetries;
    for (let attempt = 0; ; attempt += 1) {
      const res = await schedule(urgent, send);
      if (res.status !== 429) return res;
      const waitMs = penalty(res);
      blockedUntil = Math.max(blockedUntil, now() + waitMs);
      if (attempt >= retries) return res;
      opts.onRateLimited?.({ method, attempt: attempt + 1, waitMs });
    }
  };

  return { request, pending: () => queue.length, inFlight: () => active, blockedForMs: () => Math.max(0, blockedUntil - now()) };
}
