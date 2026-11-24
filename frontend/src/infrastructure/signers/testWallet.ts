// "Wallet de prueba" for the preview (Expo Go / web), where MWA is unavailable.
// Devnet only. Kept when switching roles, like an installed wallet app would be.
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";

import { UserError } from "@/src/domain/errors";
import { storage } from "@/src/utils/storage";

const KEY = "guardian-test-secret-v1";

export async function loadTestWallet(): Promise<Keypair | null> {
  const secret = await storage.secureGet(KEY, null);
  if (typeof secret !== "string" || !secret) return null;
  return Keypair.fromSecretKey(bs58.decode(secret));
}

export async function createTestWallet(): Promise<Keypair> {
  const existing = await loadTestWallet();
  if (existing) return existing;
  const kp = Keypair.generate();
  await storage.secureSet(KEY, bs58.encode(kp.secretKey));
  return kp;
}

// Accepts a base58 secret key (64 bytes) or a JSON array like solana-keygen's id.json.
export async function importTestWallet(secret: string): Promise<Keypair> {
  const t = secret.trim();
  let bytes: Uint8Array;
  try {
    bytes = t.startsWith("[") ? Uint8Array.from(JSON.parse(t) as number[]) : bs58.decode(t);
  } catch {
    throw new UserError("Esa llave secreta no es válida.");
  }
  if (bytes.length !== 64) throw new UserError("La llave secreta debe tener 64 bytes.");
  const kp = Keypair.fromSecretKey(bytes);
  await storage.secureSet(KEY, bs58.encode(kp.secretKey));
  return kp;
}
