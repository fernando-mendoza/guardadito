import Ionicons from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { useMonedero } from "@/src/infrastructure/pollar/monedero";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Screen } from "@/src/presentation/components/Screen";
import { useSession } from "@/src/presentation/hooks/session";
import { space, useTheme } from "@/src/theme";

// H2: a single "Entrar con Google" button (Pollar).
export default function ProtegidoLogin() {
  const { colors } = useTheme();
  const router = useRouter();
  const monedero = useMonedero();
  const resetRole = useSession((s) => s.resetRole);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (monedero.isAuthenticated) router.replace("/protegido");
  }, [monedero.isAuthenticated, router]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const login = async () => {
    setBusy(true);
    setFailed(false);
    timer.current = setTimeout(() => {
      setBusy(false);
      setFailed(true);
    }, 90_000);
    try {
      await monedero.login();
    } catch {
      setFailed(true);
      setBusy(false);
      if (timer.current) clearTimeout(timer.current);
    }
  };

  return (
    <Screen
      testID="protegido-login-screen"
      footer={
        <>
          <BigButton testID="google-login-button" label="Entrar con Google" icon="logo-google" loading={busy} onPress={login} />
          <BigButton
            testID="change-role-button"
            label="No soy yo, cambiar de rol"
            variant="ghost"
            size="md"
            onPress={async () => {
              await resetRole();
              router.replace("/");
            }}
          />
        </>
      }
    >
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: colors.brandTertiary }]}>
          <Ionicons name="heart" size={48} color={colors.brandSecondary} />
        </View>
        <AppText variant="display" style={styles.center}>
          ¡Hola!
        </AppText>
        <AppText variant="body" color={colors.onSurfaceTertiary} style={styles.center}>
          Entra con tu cuenta de Google. No necesitas contraseñas nuevas ni palabras secretas.
        </AppText>
      </View>
      {failed ? <Banner kind="error" testID="login-error-banner" text="No pudimos entrar. Intenta de nuevo." /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: "center", gap: space.md, paddingTop: space.xxl },
  icon: { width: 104, height: 104, borderRadius: 52, alignItems: "center", justifyContent: "center" },
  center: { textAlign: "center" },
});
