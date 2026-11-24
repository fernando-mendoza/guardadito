// Web preview: Mobile Wallet Adapter does not exist here.
import type { Transaction } from "@solana/web3.js";

export function isMwaAvailable(): boolean {
  return false;
}

export async function mwaAuthorize(): Promise<string> {
  throw new Error("ERROR_WALLET_NOT_FOUND");
}

export async function mwaSignAndSend(_tx: Transaction): Promise<string> {
  throw new Error("ERROR_WALLET_NOT_FOUND");
}

export async function mwaDeauthorize(): Promise<void> {}
