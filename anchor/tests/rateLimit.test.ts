// Throttle of the RPC client (pure TS). Uses a manual clock: no real timers.
import { describe, expect, it } from "vitest";

import { createThrottle, isUrgentMethod, rpcMethodOf } from "../../frontend/src/infrastructure/solana/rateLimit";

function harness(over: Partial<Parameters<typeof createThrottle>[0]> = {}) {
  let t = 0;
  const sleeps: { until: number; wake: () => void }[] = [];
  const limited: { method: string; attempt: number; waitMs: number }[] = [];
  const urgentWaits: number[] = [];
  const throttle = createThrottle({
    maxConcurrent: 2,
    minGapMs: 100,
    windowMs: 10_000,
    maxPerWindow: 100,
    backgroundPerWindow: 100,
    penaltyDefaultMs: 12_000,
    penaltyMarginMs: 2_500,
    penaltyMaxMs: 15_000,
    maxRetries: 3,
    now: () => t,
    sleep: (ms) => new Promise<void>((wake) => sleeps.push({ until: t + ms, wake })),
    onRateLimited: (i) => limited.push(i),
    onUrgentWait: (ms) => urgentWaits.push(ms),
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
  return { throttle, advance, limited, urgentWaits, time: () => t };
}

const ok = { status: 200 };
const retryAfter = (v: string) => ({ get: (n: string) => (n === "retry-after" ? v : null) });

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

describe("presupuesto por ventana", () => {
  it("las consultas de fondo no pasan de su parte en 10 segundos", async () => {
    const h = harness({ minGapMs: 0, maxConcurrent: 10, maxPerWindow: 5, backgroundPerWindow: 3 });
    const starts: number[] = [];
    const all = Promise.all(
      [0, 1, 2, 3, 4].map(() =>
        h.throttle.request("getBalance", async () => {
          starts.push(h.time());
          return ok;
        }),
      ),
    );
    await h.advance(25_000);
    await all;
    // three now, the other two when the first ones leave the window
    expect(starts).toEqual([0, 0, 0, 10_000, 10_000]);
  });

  it("lo urgente encuentra lugar aunque el fondo ya gastó su parte", async () => {
    const h = harness({ minGapMs: 0, maxConcurrent: 10, maxPerWindow: 5, backgroundPerWindow: 3 });
    const starts: string[] = [];
    const run = (name: string, method: string) =>
      h.throttle.request(method, async () => {
        starts.push(`${name}@${h.time()}`);
        return ok;
      });
    const all = Promise.all([run("a", "getBalance"), run("b", "getBalance"), run("c", "getBalance"), run("d", "getBalance"), run("firma", "getLatestBlockhash")]);
    await h.advance(25_000);
    await all;
    // a, b and c use up the background share; the signature still starts at once
    expect(starts).toEqual(["a@0", "b@0", "c@0", "firma@0", "d@10000"]);
  });

  it("lo urgente también tiene tope: el total de la ventana", async () => {
    const h = harness({ minGapMs: 0, maxConcurrent: 10, maxPerWindow: 2, backgroundPerWindow: 1 });
    const starts: number[] = [];
    const all = Promise.all(
      [0, 1, 2].map(() =>
        h.throttle.request("getSignatureStatuses", async () => {
          starts.push(h.time());
          return ok;
        }),
      ),
    );
    await h.advance(25_000);
    await all;
    expect(starts).toEqual([0, 0, 10_000]);
  });

  it("una petición urgente que llega mientras la fila duerme no espera ese sueño", async () => {
    const h = harness({ minGapMs: 0, maxConcurrent: 10, maxPerWindow: 5, backgroundPerWindow: 1 });
    const starts: string[] = [];
    const run = (name: string, method: string) =>
      h.throttle.request(method, async () => {
        starts.push(`${name}@${h.time()}`);
        return ok;
      });
    const bg = Promise.all([run("a", "getBalance"), run("b", "getBalance")]); // b sleeps until 10 s
    await h.advance(2_000);
    const urgent = run("firma", "sendTransaction");
    await h.advance(20_000);
    await Promise.all([bg, urgent]);
    // b waits for the window to have room again, counting the urgent start too
    expect(starts).toEqual(["a@0", "firma@2000", "b@12000"]);
  });
});

describe("castigo después de un 429", () => {
  it("nada sale hasta que pasa el castigo, y la petición se repite después", async () => {
    const h = harness({ minGapMs: 0 });
    const calls: number[] = [];
    const answers = [{ status: 429, headers: retryAfter("10") }, ok];
    const p = h.throttle.request("getMultipleAccounts", async () => {
      calls.push(h.time());
      return answers[calls.length - 1];
    });
    const other: number[] = [];
    await h.advance(100);
    const q = h.throttle.request("getBalance", async () => {
      other.push(h.time());
      return ok;
    });
    await h.advance(30_000);
    expect((await p).status).toBe(200);
    await q;
    // Retry-After (10 s) plus the margin: 12.5 s
    expect(calls).toEqual([0, 12_500]);
    expect(other).toEqual([12_500]);
    expect(h.limited).toEqual([{ method: "getMultipleAccounts", attempt: 1, waitMs: 12_500 }]);
  });

  it("lo urgente tampoco insiste durante el castigo: espera y pasa primero", async () => {
    const h = harness({ minGapMs: 0, maxConcurrent: 1 });
    const order: string[] = [];
    const first = [{ status: 429, headers: retryAfter("10") }, ok];
    let n = 0;
    const bg = h.throttle.request("getBalance", async () => first[n++]);
    await h.advance(50);
    const urgent = h.throttle.request("getLatestBlockhash", async () => {
      order.push(`firma@${h.time()}`);
      return ok;
    });
    await h.advance(30_000);
    await Promise.all([bg, urgent]);
    expect(order).toEqual(["firma@12500"]);
    // the button was told to say the network is busy, then that it is not
    expect(h.urgentWaits[0]).toBeGreaterThan(10_000);
    expect(h.urgentWaits[h.urgentWaits.length - 1]).toBe(0);
  });

  it("sin Retry-After usa el castigo por defecto, y nunca pasa del máximo", async () => {
    const h = harness();
    const answers = [{ status: 429 }, { status: 429, headers: retryAfter("60") }, ok];
    let calls = 0;
    const p = h.throttle.request("getBalance", async () => answers[calls++]);
    await h.advance(60_000);
    await p;
    expect(h.limited.map((l) => l.waitMs)).toEqual([12_000, 15_000]);
  });

  it("se rinde después del máximo de intentos y entrega el 429", async () => {
    const h = harness({ maxRetries: 1, urgentMaxRetries: 2 });
    let bg = 0;
    const p = h.throttle.request("getBalance", async () => {
      bg += 1;
      return { status: 429 };
    });
    await h.advance(60_000);
    expect((await p).status).toBe(429);
    expect(bg).toBe(2);

    let urgent = 0;
    const u = h.throttle.request("sendTransaction", async () => {
      urgent += 1;
      return { status: 429 };
    });
    await h.advance(60_000);
    expect((await u).status).toBe(429);
    expect(urgent).toBe(3);
  });

  it("dice cuánto falta de castigo", async () => {
    const h = harness({ maxRetries: 0 });
    await h.throttle.request("getBalance", async () => ({ status: 429, headers: retryAfter("10") }));
    expect(h.throttle.blockedForMs()).toBe(12_500);
    await h.advance(12_500);
    expect(h.throttle.blockedForMs()).toBe(0);
  });
});
