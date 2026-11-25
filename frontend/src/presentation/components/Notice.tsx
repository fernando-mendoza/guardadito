import Ionicons from "@react-native-vector-icons/ionicons";
import React from "react";
import { StyleSheet, View } from "react-native";

import { radius, space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";
import { BigButton } from "./BigButton";

// News that stays on screen until the person says they saw it (a toast is gone in seconds).
export function Notice({
  kind,
  title,
  text,
  actionLabel = "Entendido",
  onAction,
  testID,
}: {
  kind: "success" | "neutral";
  title: string;
  text: string;
  actionLabel?: string;
  onAction: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const c =
    kind === "success"
      ? { bg: colors.brandTertiary, fg: colors.onBrandTertiary, icon: "checkmark-circle" as const }
      : { bg: colors.surfaceTertiary, fg: colors.onSurfaceTertiary, icon: "close-circle" as const };
  return (
    <View testID={testID} accessibilityRole="alert" style={[styles.box, { backgroundColor: c.bg }]}>
      <View style={styles.head}>
        <Ionicons name={c.icon} size={32} color={c.fg} />
        <AppText variant="subtitle" color={c.fg} style={styles.flex}>
          {title}
        </AppText>
      </View>
      <AppText variant="body" color={c.fg}>
        {text}
      </AppText>
      <BigButton testID={`${testID}-ok`} label={actionLabel} size="md" variant="outline" onPress={onAction} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.lg, padding: space.md, gap: space.sm },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm },
  flex: { flex: 1 },
});
