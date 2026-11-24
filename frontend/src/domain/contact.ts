export function contactState(activeAt: bigint, now: bigint): { active: boolean; remainingSecs: bigint } {
  const remaining = activeAt - now;
  return { active: remaining <= 0n, remainingSecs: remaining > 0n ? remaining : 0n };
}

export function formatDuration(secs: bigint): string {
  const s = secs < 0n ? 0n : secs;
  const d = s / 86_400n;
  const h = (s % 86_400n) / 3_600n;
  const m = (s % 3_600n) / 60n;
  if (d > 0n) return h > 0n ? `${d} d ${h} h` : `${d} d`;
  if (h > 0n) return m > 0n ? `${h} h ${m} min` : `${h} h`;
  if (m > 0n) return `${m} min`;
  return `${s} s`;
}

export const MAX_LABEL_BYTES = 32;
