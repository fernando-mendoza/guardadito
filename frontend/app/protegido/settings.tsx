import Constants from "expo-constants";
import { useRouter } from "expo-router";
import React, { useState } from "react";

import { useMonedero } from "@/src/infrastructure/pollar/monedero";
import { AppText } from "@/src/presentation/components/AppText";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card, ListRow } from "@/src/presentation/components/Card";
import { ConfirmSheet } from "@/src/presentation/components/ConfirmSheet";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useProtegidoVault } from "@/src/presentation/hooks/roles";
import { useSession } from "@/src/presentation/hooks/session";
import { useTheme } from "@/src/theme";

// H1-CA3: name, change role (keeps the device key) and version.
export default function ProtegidoSettings() {
  const { colors } = useTheme();
  const router = useRouter();
  const monedero = useMonedero();
  const { vault } = useProtegidoVault();
  const storedName = useSession((s) => s.protegidoName);
  const resetRole = useSession((s) => s.resetRole);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const changeRole = async () => {
    setBusy(true);
    try {
      if (monedero.mode === "pollar") await monedero.logout().catch(() => {});
      await resetRole();
      setConfirm(false);
      router.replace("/");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen testID="protegido-settings-screen" header={<ScreenHeader title="Ajustes" />}>
      <Card testID="settings-info">
        <ListRow testID="settings-name" icon="person-circle" title={vault?.name || storedName} subtitle="Tu nombre en la app" />
        <ListRow
          testID="settings-monedero"
          icon="wallet"
          title="Tu monedero"
          subtitle={monedero.mode === "pollar" ? "Con tu cuenta de Google" : "En este teléfono"}
        />
        <ListRow testID="settings-key" icon="finger-print" title="Tu llave" subtitle="Protegida con tu huella o PIN. Nunca sale del teléfono." />
      </Card>
      <Card testID="settings-privacy">
        <AppText variant="bodyStrong">Privacidad</AppText>
        <AppText variant="caption" color={colors.muted}>
          No usamos rastreadores. Los movimientos del guardadito quedan en una red pública.
        </AppText>
      </Card>
      <BigButton testID="change-role-button" label="Cambiar de rol" icon="swap-horizontal" variant="outline" onPress={() => setConfirm(true)} />
      <AppText testID="app-version-text" variant="caption" color={colors.muted} style={{ textAlign: "center" }}>
        Guardadito {Constants.expoConfig?.version ?? ""} · red de pruebas
      </AppText>
      <ConfirmSheet
        testID="change-role-sheet"
        visible={confirm}
        title="¿Cambiar de rol?"
        message="Se borra lo guardado de este rol en el teléfono. Tu llave se queda guardada."
        confirmLabel="Sí, cambiar"
        busy={busy}
        onCancel={() => setConfirm(false)}
        onConfirm={changeRole}
      />
    </Screen>
  );
}
