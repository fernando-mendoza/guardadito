import Constants from "expo-constants";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Linking } from "react-native";

import { shortAddress } from "@/src/domain/address";
import { SOL_FAUCET_URL, USDC_FAUCET_URL } from "@/src/infrastructure/config";
import { AppText } from "@/src/presentation/components/AppText";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card, ListRow } from "@/src/presentation/components/Card";
import { ConfirmSheet } from "@/src/presentation/components/ConfirmSheet";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useToast } from "@/src/presentation/components/Toast";
import { useGuardianDeps } from "@/src/presentation/hooks/queries";
import { useSession } from "@/src/presentation/hooks/session";
import { useTheme } from "@/src/theme";

// H5-CA3: disconnect the wallet; change role.
export default function GuardianSettings() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const address = useSession((s) => s.guardianAddress);
  const mode = useSession((s) => s.guardianMode);
  const update = useSession((s) => s.update);
  const resetRole = useSession((s) => s.resetRole);
  const deps = useGuardianDeps();
  const [sheet, setSheet] = useState<"disconnect" | "role" | null>(null);

  const confirm = async () => {
    await deps.signer.disconnect().catch(() => {});
    if (sheet === "role") {
      await resetRole();
      router.replace("/");
    } else {
      await update({ guardianAddress: null, guardianMode: null, guardianVault: null });
      router.replace("/guardian/connect");
    }
    setSheet(null);
  };

  return (
    <Screen testID="guardian-settings-screen" header={<ScreenHeader title="Ajustes" />}>
      <Card testID="guardian-wallet-info">
        <ListRow
          testID="settings-wallet-row"
          icon="wallet"
          title={address ? shortAddress(address) : "Sin wallet"}
          subtitle={mode === "test" ? "Wallet de prueba (devnet) · toca para copiar" : "Wallet conectada · toca para copiar"}
          onPress={async () => {
            if (!address) return;
            await Clipboard.setStringAsync(address);
            toast.show("Dirección copiada.", "success");
          }}
        />
        <ListRow testID="settings-sol-faucet" icon="water-outline" title="Pedir SOL de devnet" subtitle="faucet.solana.com" onPress={() => Linking.openURL(SOL_FAUCET_URL)} />
        <ListRow testID="settings-usdc-faucet" icon="cash-outline" title="Pedir USDC de devnet" subtitle="faucet.circle.com" onPress={() => Linking.openURL(USDC_FAUCET_URL)} />
      </Card>
      <BigButton testID="disconnect-wallet-button" label="Desconectar wallet" icon="log-out-outline" variant="outline" onPress={() => setSheet("disconnect")} />
      <BigButton testID="guardian-change-role-button" label="Cambiar de rol" icon="swap-horizontal" variant="ghost" onPress={() => setSheet("role")} />
      <AppText testID="guardian-version-text" variant="caption" color={colors.muted} style={{ textAlign: "center" }}>
        Guardadito {Constants.expoConfig?.version ?? ""} · Solana devnet
      </AppText>
      <ConfirmSheet
        testID="guardian-settings-sheet"
        visible={!!sheet}
        title={sheet === "role" ? "¿Cambiar de rol?" : "¿Desconectar tu wallet?"}
        message={sheet === "role" ? "Se borra lo guardado de este rol en el teléfono. La wallet de prueba se queda." : "Podrás volver a conectarla cuando quieras."}
        confirmLabel={sheet === "role" ? "Sí, cambiar" : "Desconectar"}
        onCancel={() => setSheet(null)}
        onConfirm={confirm}
      />
    </Screen>
  );
}
