import Ionicons from "@react-native-vector-icons/ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";

import { formatUsd } from "@/src/domain/money";
import { AppText } from "@/src/presentation/components/AppText";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card } from "@/src/presentation/components/Card";
import { Screen } from "@/src/presentation/components/Screen";
import { formatDateTime } from "@/src/presentation/format";
import { space, useTheme } from "@/src/theme";

const TITLES: Record<string, string> = {
  withdraw: "¡Listo! Ya está en tu monedero",
  pay: "¡Pago enviado!",
  request: "Solicitud enviada",
};

// H9-CA4: amount, destination and time.
export default function Success() {
  const { colors } = useTheme();
  const router = useRouter();
  const { kind = "pay", amount = "0", to = "" } = useLocalSearchParams<{ kind?: string; amount?: string; to?: string }>();
  const when = useMemo(() => formatDateTime(BigInt(Math.floor(Date.now() / 1000))), []);

  return (
    <Screen
      testID="success-screen"
      footer={<BigButton testID="success-home-button" label="Volver al inicio" icon="home" onPress={() => router.dismissTo("/protegido")} />}
    >
      <View style={styles.top}>
        <Animated.View entering={ZoomIn.springify().damping(14)} style={[styles.icon, { backgroundColor: colors.brandPrimary }]}>
          <Ionicons name={kind === "request" ? "paper-plane" : "checkmark"} size={64} color={colors.onBrandPrimary} />
        </Animated.View>
        <AppText testID="success-title" variant="title" style={styles.center}>
          {TITLES[kind] ?? TITLES.pay}
        </AppText>
      </View>
      <Card testID="success-details">
        <AppText variant="label" color={colors.muted}>
          Monto
        </AppText>
        <AppText testID="success-amount" variant="amount">
          {formatUsd(BigInt(amount))}
        </AppText>
        <AppText variant="label" color={colors.muted}>
          {kind === "request" ? "Para" : "A"}
        </AppText>
        <AppText testID="success-destination" variant="bodyStrong">
          {to}
        </AppText>
        <AppText variant="label" color={colors.muted}>
          Hora
        </AppText>
        <AppText variant="bodyStrong">{when}</AppText>
        {kind === "request" ? (
          <AppText variant="caption" color={colors.muted}>
            Tu hijo/a tiene que aprobarla. La verás en Mis solicitudes.
          </AppText>
        ) : null}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: "center", gap: space.lg, paddingTop: space.xl },
  icon: { width: 120, height: 120, borderRadius: 60, alignItems: "center", justifyContent: "center" },
  center: { textAlign: "center" },
});
