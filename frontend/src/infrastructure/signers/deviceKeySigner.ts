// Mamá's device key (TDD §6.9). Seed lives in the secure store; every signature is
// gated by the phone's biometrics/PIN via LocalAuthentication (plan B of §10.2).
import { Keypair, PublicKey } from "@solana/web3.js";
import { Buffer } from "buffer";
import * as Crypto from "expo-crypto";
import * as LocalAuthentication from "expo-local-authentication";
import { Platform } from "react-native";

import type { ProtegidoSigner } from "@/src/application/ports";
import { txProgress } from "@/src/application/txProgress";
import { LOW_FEE_MESSAGE, UserError } from "@/src/domain/errors";
import { storage } from "@/src/utils/storage";

import { PROTEGIDO_LOW_SOL } from "../config";
import { connection } from "../solana/rpc";
import { buildTx, sendSignedTx } from "../solana/tx";

const SEED_KEY = "protegido-seed-v1";
const ADDRESS_KEY = "protegido-address-v1";

export type LockStatus = "ok" | "no-lock" | "unsupported";

export async function deviceLockStatus(): Promise<LockStatus> {
  if (Platform.OS === "web") return "unsupported";
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  return level === LocalAuthentication.SecurityLevel.NONE ? "no-lock" : "ok";
}

export async function confirmWithBiometrics(): Promise<void> {
  if (Platform.OS === "web") return; // preview only: browsers have no device lock
  const res = await LocalAuthentication.authenticateAsync({
    promptMessage: "Confirma con tu huella",
    cancelLabel: "Cancelar",
    disableDeviceFallback: false,
  });
  if (!res.success) throw new UserError("No confirmaste con tu huella. Intenta de nuevo.");
}

async function withKeypair<T>(fn: (kp: Keypair) => Promise<T>): Promise<T> {
  await confirmWithBiometrics();
  const b64 = await storage.secureGet(SEED_KEY, null);
  if (typeof b64 !== "string") throw new UserError("No encontramos la llave de este teléfono.");
  const seed = new Uint8Array(Buffer.from(b64, "base64"));
  try {
    return await fn(Keypair.fromSeed(seed));
  } finally {
    seed.fill(0);
  }
}

export const deviceKeySigner: ProtegidoSigner = {
  exists: async () => typeof (await storage.secureGet(ADDRESS_KEY, null)) === "string",

  async create() {
    const existing = await storage.secureGet(ADDRESS_KEY, null);
    if (typeof existing === "string") return existing;
    const seed = Crypto.getRandomBytes(32);
    const address = Keypair.fromSeed(seed).publicKey.toBase58();
    const saved = await storage.secureSet(SEED_KEY, Buffer.from(seed).toString("base64"));
    seed.fill(0);
    if (!saved) throw new UserError("No pudimos guardar tu llave. Intenta de nuevo.");
    await storage.secureSet(ADDRESS_KEY, address);
    return address;
  },

  async address() {
    const a = await storage.secureGet(ADDRESS_KEY, null);
    return typeof a === "string" ? a : null;
  },

  async send(instructions) {
    const addr = await this.address();
    if (!addr) throw new UserError("No encontramos la llave de este teléfono.");
    txProgress.set("preparing");
    const sol = BigInt(await connection().getBalance(new PublicKey(addr), "confirmed"));
    if (sol < PROTEGIDO_LOW_SOL) throw new UserError(LOW_FEE_MESSAGE.protegido);
    const tx = await buildTx(addr, instructions);
    txProgress.set("fingerprint");
    return withKeypair(async (kp) => {
      tx.sign(kp);
      return sendSignedTx(tx);
    });
  },
};
