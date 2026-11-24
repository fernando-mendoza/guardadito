// Limits from TDD §4.3 (constants.rs).
export const MIN_HOLD_SECS = 60n;
export const MAX_HOLD_SECS = 30n * 86_400n;
export const MIN_FREEZE_SECS = 60n;
export const MAX_FREEZE_SECS = 30n * 86_400n;
export const MAX_NAME_BYTES = 24;

export const DEFAULT_RULES = { dailyCapUsd: "50", holdSecs: 86_400n, freezeSecs: 7n * 86_400n };
export const DEMO_RULES = { holdSecs: 120n, freezeSecs: 300n };

export function validateRules(dailyCap: bigint, holdSecs: bigint, freezeSecs: bigint): string | null {
  if (dailyCap <= 0n) return "El tope diario debe ser mayor a 0.";
  if (holdSecs < MIN_HOLD_SECS || holdSecs > MAX_HOLD_SECS) return "La espera debe ser de 1 minuto a 30 días.";
  if (freezeSecs < MIN_FREEZE_SECS || freezeSecs > MAX_FREEZE_SECS)
    return "El congelamiento debe ser de 1 minuto a 30 días.";
  return null;
}
