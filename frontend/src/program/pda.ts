// Synchronous PDA / ATA derivation with pure-JS crypto (works in Expo Go, web and Node).
import { ed25519 } from "@noble/curves/ed25519";
import { sha256 } from "@noble/hashes/sha2";
import bs58 from "bs58";

import { utf8Encode } from "./codec";

export const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";
export const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const ASSOCIATED_TOKEN_PROGRAM_ID = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";

const PDA_MARKER = utf8Encode("ProgramDerivedAddress");
const Point = (ed25519 as unknown as { Point?: typeof ed25519.ExtendedPoint }).Point ?? ed25519.ExtendedPoint;

export const addressBytes = (a: string): Uint8Array => bs58.decode(a);

function isOnCurve(bytes: Uint8Array): boolean {
  try {
    Point.fromHex(bytes);
    return true;
  } catch {
    return false;
  }
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export function createProgramAddress(seeds: Uint8Array[], programId: string): string | null {
  const hash = sha256(concat([...seeds, addressBytes(programId), PDA_MARKER]));
  return isOnCurve(hash) ? null : bs58.encode(hash);
}

const cache = new Map<string, [string, number]>();

export function findProgramAddress(seeds: Uint8Array[], programId: string): [string, number] {
  const key = `${programId}:${seeds.map((s) => bs58.encode(s)).join(",")}`;
  const hit = cache.get(key);
  if (hit) return hit;
  for (let bump = 255; bump >= 0; bump--) {
    const addr = createProgramAddress([...seeds, new Uint8Array([bump])], programId);
    if (addr) {
      cache.set(key, [addr, bump]);
      return [addr, bump];
    }
  }
  throw new Error("No viable PDA bump");
}

export function getAssociatedTokenAddress(owner: string, mint: string, tokenProgram = TOKEN_PROGRAM_ID): string {
  return findProgramAddress([addressBytes(owner), addressBytes(tokenProgram), addressBytes(mint)], ASSOCIATED_TOKEN_PROGRAM_ID)[0];
}
