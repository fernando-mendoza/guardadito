// Domain tests (TDD §8.2). Run with vitest from anchor/ (pure TS, no React/Expo).
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { isValidAddress } from "../../frontend/src/domain/address";
import { contactState, formatDuration } from "../../frontend/src/domain/contact";
import { consumeToday, localDay, remainingToday, TZ_OFFSET_CDMX } from "../../frontend/src/domain/dailyBudget";
import { describeError, extractProgramErrorCode, messageForCode, PROGRAM_ERRORS, translateError } from "../../frontend/src/domain/errors";
import { isFrozen } from "../../frontend/src/domain/freeze";
import { formatUsd, parseAmount, toBaseUnits, toInputString } from "../../frontend/src/domain/money";
import { parsePairing, serializePairing } from "../../frontend/src/domain/pairing";

const A = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
const B = "6Woeb3fgCEiXqfPUoofQx31rsu5ZHVJ2Jxf6XSFGGQf";

describe("money", () => {
  it("parse", () => {
    expect(toBaseUnits("12.5")).toBe(12_500_000n);
    expect(toBaseUnits("0.000001")).toBe(1n);
    expect(parseAmount("")).toEqual({ ok: false, error: "EMPTY" });
    expect(parseAmount("-1")).toEqual({ ok: false, error: "NEGATIVE" });
    expect(parseAmount("1.0000001")).toEqual({ ok: false, error: "TOO_MANY_DECIMALS" });
    expect(parseAmount("abc")).toEqual({ ok: false, error: "INVALID" });
  });
  it("format (trunca, nunca redondea hacia arriba)", () => {
    expect(formatUsd(12_500_000n)).toBe("$12.50");
    expect(formatUsd(1_234_500_000n)).toBe("$1,234.50");
    expect(formatUsd(9_999n)).toBe("$0.00");
    expect(formatUsd(19_999_999n)).toBe("$19.99");
    expect(toInputString(20_000_000n)).toBe("20");
    expect(toInputString(20_500_000n)).toBe("20.5");
  });
});

describe("dailyBudget (mismos casos que T5–T7)", () => {
  const base = { dailyCap: 50_000_000n, spentToday: 0n, dayIndex: 0n, tzOffsetSecs: TZ_OFFSET_CDMX };
  const noon = BigInt(Date.UTC(2026, 10, 25, 18) / 1000);
  it("T5 excede lo que queda", () => {
    const v = { ...base, dayIndex: localDay(noon, TZ_OFFSET_CDMX), spentToday: 30_000_000n };
    expect(consumeToday(v, noon, 21_000_000n).ok).toBe(false);
    expect(remainingToday(v, noon)).toBe(20_000_000n);
  });
  it("T6 se reinicia al cambiar el día", () => {
    const v = { ...base, dayIndex: localDay(noon, TZ_OFFSET_CDMX), spentToday: 50_000_000n };
    const next = BigInt(Date.UTC(2026, 10, 26, 6, 0, 1) / 1000);
    expect(remainingToday(v, next)).toBe(50_000_000n);
  });
  it("T7 frontera 23:59:59 vs 00:00:00 CDMX", () => {
    expect(localDay(BigInt(Date.UTC(2026, 10, 26, 5, 59, 59) / 1000), TZ_OFFSET_CDMX)).toBe(
      localDay(BigInt(Date.UTC(2026, 10, 26, 6, 0, 0) / 1000), TZ_OFFSET_CDMX) - 1n,
    );
    expect(localDay(-1n, 0)).toBe(-1n); // div_euclid
  });
});

describe("contact / freeze", () => {
  it("pendiente / activo", () => {
    expect(contactState(100n, 40n)).toEqual({ active: false, remainingSecs: 60n });
    expect(contactState(100n, 100n).active).toBe(true);
    expect(formatDuration(3_660n)).toBe("1 h 1 min");
    expect(formatDuration(120n)).toBe("2 min");
  });
  it("isFrozen", () => {
    expect(isFrozen(10n, 11n)).toBe(true);
    expect(isFrozen(11n, 11n)).toBe(false);
    expect(isFrozen(5n, 0n)).toBe(false);
  });
});

describe("pairing", () => {
  it("válido", () => {
    const text = serializePairing({ protegido: A, monedero: B, name: "Mamá" });
    expect(parsePairing(text)).toEqual({ ok: true, value: { protegido: A, monedero: B, name: "Mamá" } });
  });
  it("versión distinta / base58 inválido / nombre largo / basura", () => {
    expect(parsePairing(JSON.stringify({ v: 2, t: "guardadito-pair", p: A, m: B, n: "Mamá" })).ok).toBe(false);
    expect(parsePairing(JSON.stringify({ v: 1, t: "guardadito-pair", p: "0OIl", m: B, n: "Mamá" })).ok).toBe(false);
    expect(parsePairing(JSON.stringify({ v: 1, t: "guardadito-pair", p: A, m: B, n: "x".repeat(25) })).ok).toBe(false);
    expect(parsePairing("hola").ok).toBe(false);
    expect(isValidAddress(A)).toBe(true);
  });

  it("el código de ejemplo del README se puede pegar", () => {
    const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
    const line = readme.split("\n").find((l) => l.includes('"t":"guardadito-pair"'));
    expect(line).toBeDefined();
    expect(parsePairing(line!.trim()).ok).toBe(true);
  });
});

describe("errors", () => {
  it("cada código tiene mensaje para los dos roles", () => {
    for (let c = 6000; c <= 6012; c++) {
      expect(PROGRAM_ERRORS[c]).toBeDefined();
      expect(messageForCode(c, "protegido").length).toBeGreaterThan(0);
      expect(messageForCode(c, "guardian").length).toBeGreaterThan(0);
    }
  });
  it("extrae el código de logs, de status.err y de hex", () => {
    expect(extractProgramErrorCode("Error Code: Frozen. Error Number: 6001.")).toBe(6001);
    expect(extractProgramErrorCode('{"InstructionError":[0,{"Custom":6002}]}')).toBe(6002);
    expect(extractProgramErrorCode("custom program error: 0x1770")).toBe(6000);
    expect(translateError(new Error("Error Number: 6001"), "protegido")).toBe("Tu guardadito está en pausa.");
  });
  it("traduce los errores de la wallet tal como llegan desde el teléfono", () => {
    // Textos reales devueltos por Mobile Wallet Adapter con Phantom.
    expect(translateError(new Error("-1/authorization request failed"), "guardian")).toBe("Cancelaste la firma.");
    expect(translateError(new Error("-3/sign request declined"), "guardian")).toBe("Cancelaste la firma.");
    expect(translateError(new Error("java.util.concurrent.CancellationException"), "guardian")).toBe(
      "La wallet se cerró antes de firmar. Intenta de nuevo.",
    );
    expect(translateError(new Error("Transaction simulation failed: Blockhash not found"), "guardian")).toBe(
      "Tardó demasiado. Intenta de nuevo.",
    );
    expect(translateError(new Error('429 Too Many Requests: {"jsonrpc":"2.0","error":{"code":429}}'), "guardian")).toBe(
      "La red está ocupada. Espera unos segundos e intenta de nuevo.",
    );
    expect(describeError({ name: "WalletError", code: -1, message: "authorization request failed" })).toBe(
      "WalletError · code=-1 · authorization request failed",
    );
  });
});
