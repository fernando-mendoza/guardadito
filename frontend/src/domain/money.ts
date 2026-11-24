// baseUnits <-> display. Amounts are always bigint internally (TDD §6.11).
export const USDC_DECIMALS = 6;
export const LAMPORTS_PER_SOL = 1_000_000_000n;

export type AmountError = "EMPTY" | "INVALID" | "NEGATIVE" | "TOO_MANY_DECIMALS";
export type ParseResult = { ok: true; value: bigint } | { ok: false; error: AmountError };

export function parseAmount(input: string, decimals = USDC_DECIMALS): ParseResult {
  const s = input.trim().replace(",", ".");
  if (!s) return { ok: false, error: "EMPTY" };
  if (s.startsWith("-")) return { ok: false, error: "NEGATIVE" };
  if (!/^\d*\.?\d*$/.test(s) || s === ".") return { ok: false, error: "INVALID" };
  const [whole, frac = ""] = s.split(".");
  if (frac.length > decimals) return { ok: false, error: "TOO_MANY_DECIMALS" };
  const unit = 10n ** BigInt(decimals);
  const fracPadded = (frac + "0".repeat(decimals)).slice(0, decimals);
  return { ok: true, value: BigInt(whole || "0") * unit + BigInt(fracPadded || "0") };
}

export function toBaseUnits(input: string, decimals = USDC_DECIMALS): bigint {
  const r = parseAmount(input, decimals);
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

function groupThousands(n: bigint): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

// "$1,234.50": thousands separator ",", 2 decimals, truncating (never rounding up).
export function formatUsd(base: bigint, decimals = USDC_DECIMALS): string {
  const neg = base < 0n;
  const abs = neg ? -base : base;
  const unit = 10n ** BigInt(decimals);
  const whole = abs / unit;
  const cents = (abs % unit) / (unit / 100n);
  return `${neg ? "-" : ""}$${groupThousands(whole)}.${cents.toString().padStart(2, "0")}`;
}

export function formatUsdc(base: bigint, decimals = USDC_DECIMALS): string {
  return `${formatUsd(base, decimals).replace("$", "")} USDC`;
}

// For pre-filling numeric inputs: "20", "20.5", "0.25".
export function toInputString(base: bigint, decimals = USDC_DECIMALS): string {
  const unit = 10n ** BigInt(decimals);
  const whole = base / unit;
  const cents = (base % unit) / (unit / 100n);
  if (cents === 0n) return whole.toString();
  return `${whole}.${cents.toString().padStart(2, "0").replace(/0$/, "")}`;
}

export function formatSol(lamports: bigint): string {
  const whole = lamports / LAMPORTS_PER_SOL;
  const frac = (lamports % LAMPORTS_PER_SOL).toString().padStart(9, "0").slice(0, 4);
  return `${whole}.${frac} SOL`;
}

export function minBig(...xs: bigint[]): bigint {
  return xs.reduce((a, b) => (b < a ? b : a));
}
