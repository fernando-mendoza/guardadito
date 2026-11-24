import Ionicons from "@react-native-vector-icons/ionicons";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Platform, StyleSheet, View } from "react-native";

import { translateError } from "@/src/domain/errors";
import { deviceKeySigner, deviceLockStatus, type LockStatus } from "@/src/infrastructure/signers/deviceKeySigner";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Loading } from "@/src/presentation/components/Card";
import { Screen } from "@/src/presentation/components/Screen";
import { useToast } from "@/src/presentation/components/Toast";
import { space, useTheme } from "@/src/theme";

// H3: creates the device key protected by the phone's fingerprint/PIN.
export default function SetupKey() {
  const { colors } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState<LockStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const check = useCallback(() => {
    deviceLockStatus()
      .then(setStatus)
      .catch(() => setStatus("unsupported"));
  }, []);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => sub.remove();
  }, [check]);

  const create = async () => {
    setBusy(true);
    try {
      await deviceKeySigner.create();
      await qc.invalidateQueries({ queryKey: ["protegido-address"] });
      router.replace("/protegido/pair");
    } catch (e) {
      toast.show(translateError(e, "protegido"), "error");
    } finally {
      setBusy(false);
    }
  };

  if (!status) return <Loading testID="setup-key-loading" />;
  const noLock = status === "no-lock";

  return (
    <Screen
      testID="setup-key-screen"
      footer={
        noLock ? (
          <>
            <BigButton
              testID="open-settings-button"
              label="Abrir Ajustes"
              icon="settings"
              onPress={() => (Platform.OS === "android" ? Linking.sendIntent("android.settings.SECURITY_SETTINGS").catch(() => Linking.openSettings()) : Linking.openSettings())}
            />
            <BigButton testID="recheck-lock-button" label="Ya lo activé" variant="outline" onPress={check} />
          </>
        ) : (
          <BigButton testID="create-key-button" label="Crear mi llave" icon="finger-print" loading={busy} onPress={create} />
        )
      }
    >
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: colors.brandTertiary }]}>
          <Ionicons name="finger-print" size={56} color={colors.brandSecondary} />
        </View>
        <AppText variant="title" style={styles.center}>
          Tu teléfono te protege
        </AppText>
        <AppText variant="body" color={colors.onSurfaceTertiary} style={styles.center}>
          Cada vez que muevas dinero, lo confirmarás con tu huella o tu PIN. Nadie más podrá hacerlo.
        </AppText>
      </View>
      {noLock ? (
        <Banner kind="warning" testID="no-lock-banner" text="Activa el bloqueo de pantalla (huella o PIN) en Ajustes › Seguridad para seguir." />
      ) : null}
      {status === "unsupported" ? (
        <Banner kind="info" testID="preview-key-banner" small text="Vista previa: aquí no se pide huella. En el teléfono sí." />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: "center", gap: space.md, paddingTop: space.xxl },
  icon: { width: 112, height: 112, borderRadius: 56, alignItems: "center", justifyContent: "center" },
  center: { textAlign: "center" },
});
