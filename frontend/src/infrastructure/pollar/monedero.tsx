// Monedero de la mamá. Pollar (Google login + managed Solana wallet) when a Pollar
// publishable key is configured; otherwise plan B (TDD §10.2): monedero = device key.
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { UserError } from "@/src/domain/errors";
import { config } from "@/src/infrastructure/config";
import { useTheme } from "@/src/theme";

import { deviceMonedero, type MonederoApi } from "./deviceMonedero";

export type { MonederoApi } from "./deviceMonedero";

const Ctx = createContext<MonederoApi>(deviceMonedero);

export function useMonedero(): MonederoApi {
  return useContext(Ctx);
}

type PollarModules = {
  rn: typeof import("@pollar/react-native");
  adapter: typeof import("@pollar/core/adapters/expo");
};

function loadPollar(): PollarModules | null {
  try {
    require("react-native-polyfill-globals/auto");
    return { rn: require("@pollar/react-native"), adapter: require("@pollar/core/adapters/expo") };
  } catch {
    return null;
  }
}

function PollarBridge({ usePollar, children }: { usePollar: PollarModules["rn"]["usePollar"]; children: React.ReactNode }) {
  const p = usePollar();
  const solana = p.wallets?.find((w) => w.chain === "SOLANA")?.address ?? null;
  const triedCreate = useRef(false);

  useEffect(() => {
    if (p.isAuthenticated && !solana && !triedCreate.current) {
      triedCreate.current = true;
      p.createWallet().catch(() => {});
    }
  }, [p, solana]);

  const api = useMemo<MonederoApi>(
    () => ({
      mode: "pollar",
      isAuthenticated: p.isAuthenticated,
      solanaAddress: solana,
      login: async () => p.login({ provider: "google" }),
      address: async () => solana,
      pay: async (destination, amount) => {
        const r = await p.sendPayment({ chain: "SOLANA", destination, amount: amount.toString(), mint: config.usdcMint });
        if (r.status === "success" || r.status === "pending") return { signature: r.hash };
        if (r.status === "cosign_pending") throw new UserError("Tu monedero pide una confirmación extra; intenta de nuevo.");
        throw new UserError(r.message || r.details || "No se pudo pagar. Intenta de nuevo.");
      },
      logout: () => p.logout(),
    }),
    [p, solana],
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

function PollarMonederoProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const mods = useMemo(() => loadPollar(), []);
  const [storageAdapter, setStorageAdapter] = useState<unknown>(null);
  const [failed, setFailed] = useState(!mods);

  useEffect(() => {
    if (!mods) return;
    mods.adapter
      .createSecureStoreAdapter()
      .then(setStorageAdapter)
      .catch(() => setFailed(true));
  }, [mods]);

  // Stable config object: Pollar restarts its client if it changes.
  const pollarConfig = useMemo(() => {
    if (!storageAdapter || !config.pollarApiKey) return null;
    return {
      apiKey: config.pollarApiKey,
      storage: storageAdapter,
      oauthRedirectUri: Linking.createURL("auth"),
      openAuthUrl: async ({ getUrl, redirectUri }: { getUrl: () => Promise<string | null | undefined>; redirectUri: string }) => {
        const url = await getUrl();
        if (url) await WebBrowser.openAuthSessionAsync(url, redirectUri);
      },
    };
  }, [storageAdapter]);

  if (failed || !mods) return <Ctx.Provider value={deviceMonedero}>{children}</Ctx.Provider>;
  if (!pollarConfig) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface }}>
        <ActivityIndicator color={colors.brandPrimary} size="large" />
      </View>
    );
  }
  const { PollarProvider, usePollar } = mods.rn;
  return (
    <PollarProvider config={pollarConfig as never}>
      <PollarBridge usePollar={usePollar}>{children}</PollarBridge>
    </PollarProvider>
  );
}

// Wraps ONLY the protegido tree (TDD §5.1).
export function MonederoProvider({ children }: { children: React.ReactNode }) {
  if (!config.pollarApiKey) return <Ctx.Provider value={deviceMonedero}>{children}</Ctx.Provider>;
  return <PollarMonederoProvider>{children}</PollarMonederoProvider>;
}
