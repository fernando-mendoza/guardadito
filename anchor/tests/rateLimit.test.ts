// Throttle of the RPC client (pure TS). Uses a manual clock: no real timers.
import { describe, expect, it } from "vitest";

import { createThrottle, isUrgentMethod, rpcMethodOf } from "../../frontend/src/infrastructure/solana/rateLimit";

function harness(over: Partial<Parameters<typeof createThrottle>[0]> = {}) {
  let t = 0;
  const sleeps: { until: number; wake: () => void }[] = [];
  const limited: { method: string; attempt: number; waitMs: number }[] = [];
  const throttle = createThrottle({
    maxConcurrent: 2,
    minGapMs: 100,
    maxRetries: 3,
    baseBackoffMs: 500,
    maxBackoffMs: 8_000,
    now: () => t,
    sleep: (ms) => new Promise<void>((wake) => sleeps.push({ until: t + ms, wake })),
    onRateLimited: (i) => limited.push(i),
    ...over,
  });
  const flush = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
  // Advances the clock, waking sleepers in order.
  const advance = async (ms: number) => {
    const end = t + ms;
    await flush();
    for (;;) {
      sleeps.sort((a, b) => a.until - b.until);
      const next = sleeps[0];
      if (!next || next.until > end) break;
      sleeps.shift();
      t = next.until;
      next.wake();
      await flush();
    }
    t = end;
    await flush();
  };
  return { throttle, advance, limited, time: () => t };
}

const ok = { status: 200 };

describe("throttle del RPC", () => {
  it("lee el método del cuerpo JSON-RPC y sabe cuáles son urgentes", () => {
    expect(rpcMethodOf('{"jsonrpc":"2.0","id":1,"method":"getBalance","params":[]}')).toBe("getBalance");
    expect(rpcMethodOf(undefined)).toBe("");
    expect(isUrgentMethod("sendTransaction")).toBe(true);
    expect(isUrgentMethod("getLatestBlockhash")).toBe(true);
    expect(isUrgentMethod("getProgramAccounts")).toBe(false);
  });

  it("espacia los inicios: una ráfaga se vuelve una fila", async () => {
    const h = harness();
    const starts: number[] = [];
    const all = Promise.all(
      [0, 1, 2, 3].map(() =>
        h.throttle.request("getBalance", async () => {
          starts.push(h.time());
          return ok;
        }),
      ),
    );
    await h.advance(1_000);
    await all;
    expect(starts).toEqual([0, 100, 200, 300]);
  });

  it("nunca hay más peticiones en vuelo que el máximo", async () => {
    const h = harness({ minGapMs: 0 });
    let inFlight = 0;
    let peak = 0;
    const releases: (() => void)[] = [];
    const all = Promise.all(
      [0, 1, 2, 3, 4].map(() =>
        h.throttle.request("getBalance", async () => {
          inFlight += 1;
          peak = Math.max(peak, inFlight);
          await new Promise<void>((r) => releases.push(r));
          inFlight -= 1;
          return ok;
        }),
      ),
    );
    for (let i = 0; i < 5; i++) {
      await h.advance(0);
      releases.shift()?.();
    }
    await h.advance(0);
    await all;
    expect(peak).toBe(2);
  });

  it("lo urgente pasa delante de las consultas que esperan", async () => {
    const h = harness({ maxConcurrent: 1 });
    const order: string[] = [];
    const run = (name: string, method: string) =>
      h.throttle.request(method, async () => {
        order.push(name);
        return ok;
      });
    const all = Promise.all([run("a", "getBalance"), run("b", "getProgramAccounts"), run("c", "getProgramAccounts"), run("enviar", "sendTransaction")]);
    await h.advance(1_000);
    await all;
    expect(order).toEqual(["a", "enviar", "b", "c"]);
  });

  it("reintenta un 429 con espera creciente y devuelve la respuesta buena", async () => {
    const h = harness();
    const answers = [{ status: 429 }, { status: 429 }, { status: 200 }];
    let calls = 0;
    const p = h.throttle.request("getProgramAccounts", async () => answers[calls++]);
    await h.advance(10_000);
    expect((await p).status).toBe(200);
    expect(calls).toBe(3);
    expect(h.limited.map((l) => l.waitMs)).toEqual([500, 1_000]);
    expect(h.limited[0].method).toBe("getProgramAccounts");
  });

  it("respeta Retry-After, con tope", async () => {
    const h = harness();
    const headers = (v: string) => ({ get: (n: string) => (n === "retry-after" ? v : null) });
    const answers = [{ status: 429, headers: headers("2") }, { status: 429, headers: headers("60") }, { status: 200 }];
    let calls = 0;
    const p = h.throttle.request("getBalance", async () => answers[calls++]);
    await h.advance(20_000);
    await p;
    expect(h.limited.map((l) => l.waitMs)).toEqual([2_000, 8_000]);
  });

  it("lo urgente no espera un Retry-After largo: alguien está mirando la pantalla", async () => {
    const h = harness({ urgentMaxBackoffMs: 1_000 });
    const headers = { get: (n: string) => (n === "retry-after" ? "10" : null) };
    const answers = [{ status: 429, headers }, { status: 200 }];
    let calls = 0;
    const p = h.throttle.request("getSignatureStatuses", async () => answers[calls++]);
    await h.advance(1_100);
    expect((await p).status).toBe(200);
    expect(h.limited.map((l) => l.waitMs)).toEqual([1_000]);
  });

  it("se rinde después del máximo de reintentos y entrega el 429", async () => {
    const h = harness({ maxRetries: 2 });
    let calls = 0;
    const p = h.throttle.request("getBalance", async () => {
      calls += 1;
      return { status: 429 };
    });
    await h.advance(20_000);
    expect((await p).status).toBe(429);
    expect(calls).toBe(3);
  });

  it("un fallo de red no atasca la fila", async () => {
    const h = harness({ maxConcurrent: 1 });
    const bad = h.throttle.request("getBalance", async () => {
      throw new Error("Network request failed");
    });
    const good = h.throttle.request("getBalance", async () => ok);
    await h.advance(1_000);
    await expect(bad).rejects.toThrow("Network request failed");
    expect((await good).status).toBe(200);
    expect(h.throttle.inFlight()).toBe(0);
  });
});
