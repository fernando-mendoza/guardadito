// Exact replica of rule R1 in the program (time.rs).
export const SECONDS_PER_DAY = 86_400n;
export const TZ_OFFSET_CDMX = -21_600;

export function divEuclid(a: bigint, b: bigint): bigint {
  const q = a / b;
  const r = a % b;
  if (r < 0n) return b > 0n ? q - 1n : q + 1n;
  return q;
}

export function localDay(now: bigint, tzOffset: number): bigint {
  return divEuclid(now + BigInt(tzOffset), SECONDS_PER_DAY);
}

export interface BudgetState {
  dailyCap: bigint;
  spentToday: bigint;
  dayIndex: bigint;
  tzOffsetSecs: number;
}

export function remainingToday(v: BudgetState, now: bigint): bigint {
  if (localDay(now, v.tzOffsetSecs) === v.dayIndex) {
    return v.dailyCap > v.spentToday ? v.dailyCap - v.spentToday : 0n;
  }
  return v.dailyCap;
}

export function consumeToday(
  v: BudgetState,
  now: bigint,
  amount: bigint,
): { ok: true; state: BudgetState } | { ok: false; error: "DailyCapExceeded" } {
  const today = localDay(now, v.tzOffsetSecs);
  const spent = today === v.dayIndex ? v.spentToday : 0n;
  const next = spent + amount;
  if (next > v.dailyCap) return { ok: false, error: "DailyCapExceeded" };
  return { ok: true, state: { ...v, dayIndex: today, spentToday: next } };
}

// Unix seconds of the next 00:00 in the vault's local time.
export function nextLocalMidnight(now: bigint, tzOffset: number): bigint {
  return (localDay(now, tzOffset) + 1n) * SECONDS_PER_DAY - BigInt(tzOffset);
}
