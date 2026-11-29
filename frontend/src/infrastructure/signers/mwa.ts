// Mobile Wallet Adapter (Android dev/production build only; never Expo Go).
// Read docs/wallet-mwa.md before changing anything here.
import Constants, { ExecutionEnvironment } from "expo-constants";
import { PublicKey, type Transaction } from "@solana/web3.js";
import { Buffer } from "buffer";
import { AppState, Platform } from "react-native";

import { UserError } from "@/src/domain/errors";
import { config } from "@/src/infrastructure/config";
import { devLog as log, isDev } from "@/src/utils/devLog";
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

const devLog = (step: string, detail: unknown) => log("mwa", `${step}: ${detail instanceof Error ? detail.message : String(detail)}`);

// While the wallet is in front, this app's activity is paused and React Native does not run its
// timers (setTimeout, setInterval): anything that waits on one stays waiting until the person
// comes back (docs/wallet-mwa.md). Development only: measures it on the device.
function probeTimers(): void {
  if (!isDev()) return;
  const t0 = Date.now();
  setTimeout(() => {
    const took = Date.now() - t0;
    if (took > 1_000) log("mwa", `reloj: un temporizador de 250 ms tardó ${took} ms (estuvo detenido con la wallet al frente)`);
  }, 250);
}

// Resolves once this app is in front again, without using a timer.
function whenForeground(): Promise<void> {
  return new Promise<void>((resolve) => {
    if (AppState.currentState === "active") return resolve();
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      sub.remove();
      resolve();
    });
  });
}

export async function mwaAuthorize(): Promise<string> {
  // Same rule as signSession: only wallet calls inside the session.
  const auth = await transact()((wallet) => wallet.authorize({ chain: CHAIN, identity: identity() }));
  await storage.secureSet(AUTH_KEY, auth.auth_token);
  return addressOf(auth);
}

// Hands over the transaction to sign. It is built BEFORE the session opens. This may check it and
// throw, and may make the one bounded read of a newer blockhash (solana/freshBlockhash.ts): nothing
// that waits on a timer or without a limit.
type Ready = () => Transaction | Promise<Transaction>;
type SessionState = { authorized: boolean; token?: string };

// One wallet session: authorize (silently when `token` is still good), then sign.
//
// RULE: nothing in here waits on the network, on storage or on a timer. Only wallet calls, which
// the library bounds (90 seconds each), plus the single bounded blockhash read that `ready` may do. The session used to read the blockhash after authorizing;
// when the RPC rejected that read, the retry waited on a timer that does not run while the wallet
// is in front, and the wallet stayed open with nothing to sign (docs/wallet-mwa.md).
// `state` tells the caller how far the session got.
async function signSession(token: string | undefined, ready: Ready, expected: string, state: SessionState): Promise<Transaction> {
  const t0 = Date.now();
  probeTimers();
  return transact()(async (wallet) => {
    // One line per step, as it happens: when a session hangs, the last line says where.
    log("mwa", `paso 1: la wallet abrió la sesión a los ${Date.now() - t0} ms; pido autorización`);
    const auth = await wallet.authorize({ chain: CHAIN, identity: identity(), ...(token ? { auth_token: token } : {}) });
    state.authorized = true;
    state.token = auth.auth_token;
    const t1 = Date.now();
    log("mwa", `paso 2: la wallet autorizó a los ${t1 - t0} ms; pido la firma`);
    if (addressOf(auth) !== expected) throw new UserError("Tu wallet tiene otra cuenta activa. Cambia a la cuenta con la que te conectaste.");
    const [signed] = await wallet.signTransactions({ transactions: [await ready()] });
    log("mwa", `sesión: autorizar ${t1 - t0} ms, firmar ${Date.now() - t1} ms`);
    return signed;
  });
}

// Saved after the session, not inside it.
async function saveToken(state: SessionState): Promise<void> {
  if (state.token) await storage.secureSet(AUTH_KEY, state.token);
}

// The wallet only signs; the app submits the transaction itself (see mwaGuardianSigner).
// If the wallet rejects the saved token, that session is closed and a NEW one asks for a fresh
// authorization: continuing inside the session whose reauthorization was declined leaves Phantom stuck.
export async function mwaSign(ready: Ready, expected: string): Promise<Transaction> {
  const token = config.mwaReauth ? await storage.secureGet(AUTH_KEY, null) : null;
  if (typeof token === "string") {
    const state: SessionState = { authorized: false };
    try {
      const signed = await signSession(token, ready, expected, state);
      await saveToken(state);
      return signed;
    } catch (e) {
      if (state.authorized) {
        await saveToken(state);
        throw e;
      }
      devLog("saved token rejected, opening a new session", e);
      await storage.secureRemove(AUTH_KEY);
      // A wallet can only be opened from the foreground, and timers only run there.
      await whenForeground();
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  const state: SessionState = { authorized: false };
  try {
    return await signSession(undefined, ready, expected, state);
  } finally {
    await saveToken(state);
  }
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
