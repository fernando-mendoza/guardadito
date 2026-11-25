// Mobile Wallet Adapter (Android dev/production build only; never Expo Go).
import Constants, { ExecutionEnvironment } from "expo-constants";
import { PublicKey, type Transaction } from "@solana/web3.js";
import { Buffer } from "buffer";
import { Platform } from "react-native";

import { UserError } from "@/src/domain/errors";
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

// A wallet checks the identity URI against the calling app with Digital Asset Links
// (appUrl/.well-known/assetlinks.json listing this package and its signing certificate).
// Observed with Phantom while that file is missing:
//   - it shows "identity could not be verified" but still lets the user connect and sign;
//   - it declines EVERY reauthorization with a saved auth_token (-1), and after a declined
//     reauthorization the rest of that session hangs;
//   - without a URI at all it declines sign requests outright (-3), so the URI is always sent.
// Hence: a saved token is only reused when config.mwaReauth says the identity is verifiable.
const identity = () => ({ name: "Guardadito", uri: config.appUrl, icon: "favicon.png" });

const addressOf = (auth: { accounts: readonly { address: string }[] }) =>
  new PublicKey(Buffer.from(auth.accounts[0].address, "base64")).toBase58();

const devLog = (step: string, detail: unknown) => {
  if (__DEV__) console.warn(`[mwa] ${step}: ${detail instanceof Error ? detail.message : String(detail)}`);
};

export async function mwaAuthorize(): Promise<string> {
  return transact()(async (wallet) => {
    const auth = await wallet.authorize({ chain: CHAIN, identity: identity() });
    await storage.secureSet(AUTH_KEY, auth.auth_token);
    return addressOf(auth);
  });
}

type Build = () => Promise<Transaction>;

// One wallet session: authorize (silently when `token` is still good), then sign.
// The transaction is built AFTER the authorization so its blockhash does not age while the user
// unlocks or connects the wallet. `authorized` tells the caller which step failed.
async function signSession(token: string | undefined, build: Build, expected: string, state: { authorized: boolean }): Promise<Transaction> {
  return transact()(async (wallet) => {
    const auth = await wallet.authorize({ chain: CHAIN, identity: identity(), ...(token ? { auth_token: token } : {}) });
    state.authorized = true;
    await storage.secureSet(AUTH_KEY, auth.auth_token);
    if (addressOf(auth) !== expected) throw new UserError("Tu wallet tiene otra cuenta activa. Cambia a la cuenta con la que te conectaste.");
    const [signed] = await wallet.signTransactions({ transactions: [await build()] });
    return signed;
  });
}

// The wallet only signs; the app submits the transaction itself (see mwaGuardianSigner).
// If the wallet rejects the saved token, that session is closed and a NEW one asks for a fresh
// authorization: continuing inside the session whose reauthorization was declined leaves Phantom stuck.
export async function mwaSign(build: Build, expected: string): Promise<Transaction> {
  const token = config.mwaReauth ? await storage.secureGet(AUTH_KEY, null) : null;
  if (typeof token === "string") {
    const state = { authorized: false };
    try {
      return await signSession(token, build, expected, state);
    } catch (e) {
      if (state.authorized) throw e;
      devLog("saved token rejected, opening a new session", e);
      await storage.secureRemove(AUTH_KEY);
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  return signSession(undefined, build, expected, { authorized: false });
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
