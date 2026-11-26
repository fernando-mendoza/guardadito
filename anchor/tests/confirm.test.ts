// Confirmation of a transaction that was already sent (pure TS). Manual clock: no real timers.
import { describe, expect, it } from "vitest";

import { BUSY_LABEL, stageLabel, txProgress } from "../../frontend/src/application/txProgress";
import { assertBlockhashFresh, BLOCKHASH_MAX_AGE_MS, BLOCKHASH_TOO_OLD_MESSAGE, blockhashTooOld } from "../../frontend/src/infrastructure/solana/blockhashAge";
import { UserError } from "../../frontend/src/domain/errors";
import { CONFIRM_TIMEOUT_MESSAGE, defaultInterval, waitForConfirmation, type SignatureState } from "../../frontend/src/infrastructure/solana/confirm";

function clock() {
  let t = 0;
  const sleeps: { until: number; wake: () => void }[] = [];
  const flush = async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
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
  return {
    now: () => t,
    sleep: (ms: number) => new Promise<void>((wake) => sleeps.push({ until: t + ms, wake })),
    // Fixed here so the scenarios below do not depend on the app's default pace.
    intervalMs: () => 500,
    advance,
  };
}

const CONFIRMED: SignatureState = { err: null, confirmed: true };
const SEEN: SignatureState = { err: null, confirmed: false };

describe("confirmación de una transacción enviada", () => {
  it("confirma por consulta en cuanto la red la da por confirmada", async () => {
    const c = clock();
    const answers: SignatureState[] = [null, SEEN, CONFIRMED];
    let polls = 0;
    const p = waitForConfirmation({ ...c, poll: async () => answers[polls++] });
    await c.advance(1_000);
    expect(await p).toBe("poll");
    expect(polls).toBe(3);
  });

  it("pregunta seguido al principio y más despacio después", () => {
    expect(defaultInterval(0)).toBe(1_500);
    expect(defaultInterval(8_999)).toBe(1_500);
    expect(defaultInterval(9_000)).toBe(2_500);
  });

  it("una consulta que falla no es una transacción que falla", async () => {
    const c = clock();
    let polls = 0;
    const p = waitForConfirmation({
      ...c,
      poll: async () => {
        polls += 1;
        if (polls < 3) throw new Error("429 Too Many Requests");
        return CONFIRMED;
      },
    });
    await c.advance(1_000);
    expect(await p).toBe("poll");
  });

  it("falla solo cuando la cadena dice que falló", async () => {
    const c = clock();
    const p = waitForConfirmation({ ...c, poll: async () => ({ err: { InstructionError: [0, { Custom: 6001 }] }, confirmed: true }) });
    await expect(p).rejects.toThrow('Transaction failed: {"InstructionError":[0,{"Custom":6001}]}');
  });

  it("el aviso en vivo gana aunque la consulta esté atorada en la fila", async () => {
    const c = clock();
    let notify: (err: unknown) => void = () => {};
    let stopped = false;
    const p = waitForConfirmation({
      ...c,
      // The case seen on the phone: the status check waited 8 s on a rate-limit retry.
      poll: () => c.sleep(8_000).then(() => CONFIRMED),
      listen: (onResult) => {
        notify = onResult;
        return () => {
          stopped = true;
        };
      },
    });
    await c.advance(700);
    notify(null);
    expect(await p).toBe("push");
    expect(c.now()).toBe(700);
    expect(stopped).toBe(true);
  });

  it("el aviso en vivo interrumpe la espera entre consultas", async () => {
    const c = clock();
    let notify: (err: unknown) => void = () => {};
    const p = waitForConfirmation({
      ...c,
      poll: async () => null,
      intervalMs: () => 5_000,
      listen: (onResult) => {
        notify = onResult;
        return () => {};
      },
    });
    await c.advance(1_000);
    notify(null);
    expect(await p).toBe("push");
  });

  it("el aviso en vivo también puede traer el fallo", async () => {
    const c = clock();
    let notify: (err: unknown) => void = () => {};
    const p = waitForConfirmation({
      ...c,
      poll: async () => null,
      listen: (onResult) => {
        notify = onResult;
        return () => {};
      },
    });
    const outcome = expect(p).rejects.toThrow("Transaction failed");
    await c.advance(100);
    notify({ InstructionError: [0, "Custom"] });
    await outcome;
  });

  it("sin conexión en vivo sigue funcionando con la consulta", async () => {
    const c = clock();
    const p = waitForConfirmation({
      ...c,
      poll: async () => CONFIRMED,
      listen: () => {
        throw new Error("websocket caído");
      },
    });
    expect(await p).toBe("poll");
  });

  it("al agotar el tiempo pide revisar antes de repetir, sin decir que falló", async () => {
    const c = clock();
    const p = waitForConfirmation({ ...c, poll: async () => null, timeoutMs: 10_000 });
    const outcome = p.catch((e: unknown) => e);
    await c.advance(12_000);
    const e = await outcome;
    expect(e).toBeInstanceOf(UserError);
    expect((e as Error).message).toBe(CONFIRM_TIMEOUT_MESSAGE);
  });
});

describe("avance de una firma", () => {
  it("avisa a quien escucha solo cuando el paso cambia", () => {
    const seen: (string | null)[] = [];
    const stop = txProgress.subscribe(() => seen.push(txProgress.get()));
    txProgress.set("wallet");
    txProgress.set("wallet");
    txProgress.set("sending");
    txProgress.set("confirming");
    txProgress.set(null);
    stop();
    txProgress.set("sending");
    txProgress.set(null);
    expect(seen).toEqual(["wallet", "sending", "confirming", null]);
  });

  it("cada paso tiene un texto corto", () => {
    for (const s of ["preparing", "wallet", "fingerprint", "sending", "confirming"] as const) {
      expect(stageLabel(s).length).toBeGreaterThan(0);
      expect(stageLabel(s).length).toBeLessThanOrEqual(22);
    }
    expect(BUSY_LABEL.length).toBeLessThanOrEqual(22);
  });

  it("dice que la red está ocupada, menos mientras la persona está en la wallet o en la huella", () => {
    expect(txProgress.label()).toBeNull();
    txProgress.set("preparing");
    expect(txProgress.label()).toBe("Preparando…");
    txProgress.setBusy(true);
    expect(txProgress.label()).toBe(BUSY_LABEL);
    txProgress.set("wallet");
    expect(txProgress.label()).toBe("Esperando tu wallet…");
    txProgress.set("sending");
    expect(txProgress.label()).toBe(BUSY_LABEL);
    txProgress.setBusy(false);
    expect(txProgress.label()).toBe("Enviando…");
    // a finished action clears it
    txProgress.setBusy(true);
    txProgress.set(null);
    txProgress.set("confirming");
    expect(txProgress.label()).toBe("Confirmando…");
    txProgress.set(null);
  });
});

describe("edad del blockhash", () => {
  it("no se pide firmar algo que ya no va a ser válido", () => {
    expect(blockhashTooOld(0, BLOCKHASH_MAX_AGE_MS)).toBe(false);
    expect(blockhashTooOld(0, BLOCKHASH_MAX_AGE_MS + 1)).toBe(true);
    expect(() => assertBlockhashFresh(1_000, 5_000)).not.toThrow();
    expect(() => assertBlockhashFresh(0, 60_000)).toThrow(BLOCKHASH_TOO_OLD_MESSAGE);
    try {
      assertBlockhashFresh(0, 60_000);
    } catch (e) {
      expect(e).toBeInstanceOf(UserError);
    }
  });
});
