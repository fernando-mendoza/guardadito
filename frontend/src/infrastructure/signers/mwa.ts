// Mobile Wallet Adapter (Android dev/production build only; never Expo Go).
import Constants, { ExecutionEnvironment } from "expo-constants";
import { PublicKey, type Transaction } from "@solana/web3.js";
import { Buffer } from "buffer";
import { Platform } from "react-native";

import { config } from "@/src/infrastructure/config";
import { storage } from "@/src/utils/storage";

const AUTH_KEY = "mwa-auth-token-v1";
const CHAIN = "solana:devnet";

type TransactFn = typeof import("@solana-mobile/mobile-wallet-adapter-protocol-web3js").transact;

export function isMwaAvailable(): boolean {
  return Platform.OS === "android" && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
}

function transact(): TransactFn {
  // Lazy: the native module only exists in a custom build.
  return require("@solana-mobile/mobile-wallet-adapter-protocol-web3js").transact as TransactFn;
}

const identity = () => ({ name: "Guardadito", uri: config.appUrl, icon: "favicon.png" });

export async function mwaAuthorize(): Promise<string> {
  return transact()(async (wallet) => {
    const auth = await wallet.authorize({ chain: CHAIN, identity: identity() });
    await storage.secureSet(AUTH_KEY, auth.auth_token);
    return new PublicKey(Buffer.from(auth.accounts[0].address, "base64")).toBase58();
  });
}

export async function mwaSignAndSend(tx: Transaction): Promise<string> {
  const token = await storage.secureGet(AUTH_KEY, null);
  return transact()(async (wallet) => {
    const auth = await wallet.authorize({ chain: CHAIN, identity: identity(), auth_token: typeof token === "string" ? token : undefined });
    await storage.secureSet(AUTH_KEY, auth.auth_token);
    const [signature] = await wallet.signAndSendTransactions({ transactions: [tx] });
    return signature;
  });
}

export async function mwaDeauthorize(): Promise<void> {
  const token = await storage.secureGet(AUTH_KEY, null);
  await storage.secureRemove(AUTH_KEY);
  if (typeof token !== "string") return;
  try {
    await transact()(async (wallet) => {
      await wallet.deauthorize({ auth_token: token });
    });
  } catch {
    // wallet closed: the local token is already gone
  }
}
