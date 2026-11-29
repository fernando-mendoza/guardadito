// Reads and validates EXPO_PUBLIC_* at startup (TDD §7).
// Each variable is read statically so Expo can inline it into the bundle.

const raw = {
  rpcUrl: process.env.EXPO_PUBLIC_RPC_URL,
  wsUrl: process.env.EXPO_PUBLIC_WS_URL,
  scanRpcUrl: process.env.EXPO_PUBLIC_SCAN_RPC_URL,
  programId: process.env.EXPO_PUBLIC_PROGRAM_ID,
  usdcMint: process.env.EXPO_PUBLIC_USDC_MINT,
  appUrl: process.env.EXPO_PUBLIC_APP_URL,
  pollarApiKey: process.env.EXPO_PUBLIC_POLLAR_API_KEY,
  mwaReauth: process.env.EXPO_PUBLIC_MWA_REAUTH,
};

const requiredKeys = ["rpcUrl", "wsUrl", "programId", "usdcMint", "appUrl"] as const;
const missing = requiredKeys.filter((k) => !raw[k]);

export const config = {
  rpcUrl: raw.rpcUrl ?? "",
  wsUrl: raw.wsUrl ?? "",
  // Optional: where account scans (getProgramAccounts) go. Some providers do not serve that method
  // on their free plan; scans are rare (docs/rpc.md), so they can stay on the public endpoint.
  scanRpcUrl: raw.scanRpcUrl || raw.rpcUrl || "",
  programId: raw.programId ?? "",
  usdcMint: raw.usdcMint ?? "",
  appUrl: raw.appUrl ?? "",
  // Optional: without it the app uses plan B (monedero = llave del dispositivo).
  pollarApiKey: raw.pollarApiKey && raw.pollarApiKey.startsWith("pub_") ? raw.pollarApiKey : null,
  // Optional: "1" only once appUrl serves /.well-known/assetlinks.json for this app (see mwa.ts).
  mwaReauth: raw.mwaReauth === "1",
  error: missing.length ? `Faltan variables: ${missing.map((k) => k).join(", ")}` : null,
};

export const USDC_DECIMALS = 6;
export const PROTEGIDO_FUNDING_LAMPORTS = 50_000_000n; // 0.05 SOL
export const TOPUP_LAMPORTS = 50_000_000n; // 0.05 SOL
export const GUARDIAN_LOW_SOL = 10_000_000n; // 0.01 SOL
export const PROTEGIDO_LOW_SOL = 5_000_000n; // 0.005 SOL
export const SOL_FAUCET_URL = "https://faucet.solana.com";
export const USDC_FAUCET_URL = "https://faucet.circle.com";
