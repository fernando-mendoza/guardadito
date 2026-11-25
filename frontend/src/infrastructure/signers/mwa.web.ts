// Web preview: Mobile Wallet Adapter does not exist here.
import type { Transaction } from "@solana/web3.js";

export function isMwaAvailable(): boolean {
  return false;
}

export async function mwaAuthorize(): Promise<string> {
  throw new Error("ERROR_WALLET_NOT_FOUND");
}

export async function mwaSign(_build: () => Promise<Transaction>, _expected: string): Promise<Transaction> {
  throw new Error("ERROR_WALLET_NOT_FOUND");
}

export async function mwaDeauthorize(): Promise<void> {}
