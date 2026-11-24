const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// "23 nov, 14:05" in the phone's local time (no Intl dependency).
export function formatDateTime(unixSecs: bigint): string {
  const d = new Date(Number(unixSecs) * 1000);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${hh}:${mm}`;
}

export function durationLabel(secs: bigint): string {
  if (secs % 86_400n === 0n) return secs === 86_400n ? "1 día" : `${secs / 86_400n} días`;
  if (secs % 3_600n === 0n) return secs === 3_600n ? "1 hora" : `${secs / 3_600n} horas`;
  if (secs % 60n === 0n) return `${secs / 60n} min`;
  return `${secs} s`;
}

export const SCAM_WARNING = "Ojo: si alguien te está presionando por teléfono, cuelga y llama a tu hijo/a.";

export const HOLD_OPTIONS = [3_600n, 43_200n, 86_400n, 259_200n];
export const FREEZE_OPTIONS = [86_400n, 259_200n, 604_800n, 1_209_600n];
