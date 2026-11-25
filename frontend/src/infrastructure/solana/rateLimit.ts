// Client-side throttle for a rate-limited RPC (the public devnet endpoint answers HTTP 429 quickly).
// Pure TypeScript, no React Native imports: it is unit-tested from anchor/tests.
//
// - At most `maxConcurrent` requests in flight and at least `minGapMs` between two starts,
//   so a refresh of every query becomes a short queue instead of a burst.
// - Urgent requests (the ones a signature is waiting on) jump ahead of the polling.
// - A 429 is retried quietly with backoff, honouring Retry-After when the server sends it.

export type ThrottleOptions = {
  maxConcurrent: number;
  minGapMs: number;
  maxRetries: number;
  baseBackoffMs: number;
  maxBackoffMs: number;
  // Cap for urgent requests. A person is looking at a spinner: obeying a long Retry-After there
  // froze the confirmation for 8 seconds. Defaults to maxBackoffMs.
  urgentMaxBackoffMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  onRateLimited?: (info: { method: string; attempt: number; waitMs: number }) => void;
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
  let active = 0;
  let lastStart = -Infinity;
  let waking = false;

  const pump = () => {
    if (waking) return;
    while (queue.length > 0 && active < opts.maxConcurrent) {
      const wait = lastStart + opts.minGapMs - now();
      if (wait > 0) {
        waking = true;
        void sleep(wait).then(() => {
          waking = false;
          pump();
        });
        return;
      }
      const job = queue.shift()!;
      active += 1;
      lastStart = now();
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

  const backoff = (res: ResponseLike, attempt: number, urgent: boolean): number => {
    const retryAfter = Number(res.headers?.get("retry-after"));
    const ms = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : opts.baseBackoffMs * 2 ** attempt;
    return Math.min(ms, urgent ? opts.urgentMaxBackoffMs ?? opts.maxBackoffMs : opts.maxBackoffMs);
  };

  // Runs `send` through the queue; retries while the answer is 429. The last answer is returned as is.
  const request = async <R extends ResponseLike>(method: string, send: () => Promise<R>): Promise<R> => {
    const urgent = isUrgentMethod(method);
    for (let attempt = 0; ; attempt += 1) {
      const res = await schedule(urgent, send);
      if (res.status !== 429 || attempt >= opts.maxRetries) return res;
      const waitMs = backoff(res, attempt, urgent);
      opts.onRateLimited?.({ method, attempt: attempt + 1, waitMs });
      await sleep(waitMs);
    }
  };

  return { request, pending: () => queue.length, inFlight: () => active };
}
