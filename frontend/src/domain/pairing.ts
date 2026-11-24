// QR payload (TDD §6.3): {"v":1,"t":"guardadito-pair","p":"<protegido>","m":"<monedero>","n":"<nombre>"}
import { isValidAddress, utf8Length } from "./address";
import { MAX_NAME_BYTES } from "./rules";

export interface Pairing {
  protegido: string;
  monedero: string;
  name: string;
}

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export function isValidName(name: string): boolean {
  const n = name.trim();
  return n.length >= 1 && utf8Length(n) <= MAX_NAME_BYTES;
}

export function serializePairing(p: Pairing): string {
  return JSON.stringify({ v: 1, t: "guardadito-pair", p: p.protegido, m: p.monedero, n: p.name.trim() });
}

export function parsePairing(text: string): Result<Pairing, "INVALID_QR"> {
  const bad = { ok: false as const, error: "INVALID_QR" as const };
  let obj: unknown;
  try {
    obj = JSON.parse(text.trim());
  } catch {
    return bad;
  }
  if (!obj || typeof obj !== "object") return bad;
  const o = obj as Record<string, unknown>;
  if (o.v !== 1 || o.t !== "guardadito-pair") return bad;
  if (typeof o.p !== "string" || typeof o.m !== "string" || typeof o.n !== "string") return bad;
  if (!isValidAddress(o.p) || !isValidAddress(o.m) || !isValidName(o.n)) return bad;
  return { ok: true, value: { protegido: o.p, monedero: o.m, name: o.n.trim() } };
}
