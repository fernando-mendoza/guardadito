// Waits until the network confirms a transaction that was ALREADY sent.
// Pure TypeScript, no React Native imports: it is unit-tested from anchor/tests.
//
// Two sources answer "is it confirmed?", and the first one wins:
// - polling getSignatureStatuses (always available, but it can be rate limited or lag);
// - a push from the websocket (instant when the connection is up, absent when it is not).
// A failed poll means "unknown", never "failed": only the chain can say a transaction failed.

import { UserError } from "../../domain/errors";

export type SignatureState = { err: unknown; confirmed: boolean } | null;

export type ConfirmDeps = {
  poll: () => Promise<SignatureState>;
  // Optional push signal. Calls back once with the transaction error (null when it succeeded).
  // Returns a function that stops listening.
  listen?: (onResult: (err: unknown) => void) => () => void;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  timeoutMs?: number;
  intervalMs?: (elapsedMs: number) => number;
};

export const CONFIRM_TIMEOUT_MESSAGE = "No pudimos confirmar todavía. Revisa el saldo en unos segundos antes de repetir.";

// A confirmation usually lands 1 to 3 seconds after sending, and the websocket usually tells first.
// The public RPC allows 10 getSignatureStatuses per 10 seconds per IP address (docs/rpc.md).
export const defaultInterval = (elapsedMs: number): number => (elapsedMs < 9_000 ? 1_500 : 2_500);

const failed = (err: unknown) => new Error(`Transaction failed: ${JSON.stringify(err)}`);

// Resolves with the source that confirmed it. Throws if the chain says it failed, or a UserError on timeout.
export async function waitForConfirmation(d: ConfirmDeps): Promise<"push" | "poll"> {
  const timeoutMs = d.timeoutMs ?? 60_000;
  const interval = d.intervalMs ?? defaultInterval;
  const start = d.now();
  const push = { done: false, err: null as unknown };
  let wake: () => void = () => {};
  const pushed = () =>
    new Promise<void>((resolve) => {
      if (push.done) resolve();
      else wake = resolve;
    });
  let stop: () => void = () => {};
  try {
    stop =
      d.listen?.((err) => {
        push.done = true;
        push.err = err;
        wake();
      }) ?? stop;
  } catch {
    // no websocket: polling alone
  }

  try {
    while (d.now() - start < timeoutMs) {
      // The poll can sit in the request queue for seconds; the push must not wait for it.
      const state = await Promise.race([d.poll().catch(() => null), pushed().then(() => null)]);
      if (push.done) {
        if (push.err) throw failed(push.err);
        return "push";
      }
      if (state?.err) throw failed(state.err);
      if (state?.confirmed) return "poll";
      await Promise.race([d.sleep(interval(d.now() - start)), pushed()]);
      if (push.done) {
        if (push.err) throw failed(push.err);
        return "push";
      }
    }
    throw new UserError(CONFIRM_TIMEOUT_MESSAGE);
  } finally {
    try {
      stop();
    } catch {
      // already gone
    }
  }
}
