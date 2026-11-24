import Ionicons from "@react-native-vector-icons/ionicons";
import React from "react";
import { StyleSheet, View } from "react-native";

import { radius, space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";

type Kind = "warning" | "error" | "info" | "success" | "danger";

export function Banner({ kind = "info", text, testID, small }: { kind?: Kind; text: string; testID: string; small?: boolean }) {
  const { colors } = useTheme();
  const map = {
    warning: { bg: colors.warningSoft, fg: colors.onWarningSoft, icon: "warning" as const },
    error: { bg: colors.errorSoft, fg: colors.onErrorSoft, icon: "alert-circle" as const },
    danger: { bg: colors.error, fg: colors.onError, icon: "pause-circle" as const },
    info: { bg: colors.surfaceTertiary, fg: colors.onSurfaceTertiary, icon: "information-circle" as const },
    success: { bg: colors.brandTertiary, fg: colors.onBrandTertiary, icon: "shield-checkmark" as const },
  }[kind];
  return (
    <View testID={testID} accessibilityRole="alert" style={[styles.box, { backgroundColor: map.bg }]}>
      <Ionicons name={map.icon} size={small ? 20 : 26} color={map.fg} />
      <AppText variant={small ? "label" : "bodyStrong"} color={map.fg} style={styles.text}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "flex-start", gap: space.sm, padding: space.md, borderRadius: radius.md },
  text: { flex: 1 },
});
