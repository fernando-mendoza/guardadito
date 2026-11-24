import Ionicons from "@react-native-vector-icons/ionicons";
import React from "react";
import { StyleSheet, View } from "react-native";

import { describeEvent, relativeTime, type HistoryContext, type HistoryIcon } from "@/src/domain/history";
import type { Role } from "@/src/domain/request";
import type { VaultEvent } from "@/src/application/ports";
import { space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";

const ICONS: Record<HistoryIcon, React.ComponentProps<typeof Ionicons>["name"]> = {
  create: "sparkles",
  in: "arrow-down-circle",
  out: "arrow-up-circle",
  contact: "person-add",
  check: "checkmark-circle",
  close: "close-circle",
  request: "hand-left",
  pause: "pause-circle",
  play: "play-circle",
  rules: "options",
};

export function HistoryRow({ ev, role, ctx, now, index }: { ev: VaultEvent; role: Role; ctx: HistoryContext; now: bigint; index: number }) {
  const { colors } = useTheme();
  const { icon, text } = describeEvent(ev, role, ctx);
  const danger = icon === "pause" || icon === "close";
  return (
    <View testID={`history-item-${index}`} style={[styles.row, { borderBottomColor: colors.divider }]}>
      <View style={[styles.icon, { backgroundColor: danger ? colors.errorSoft : colors.brandTertiary }]}>
        <Ionicons name={ICONS[icon]} size={24} color={danger ? colors.error : colors.brandSecondary} />
      </View>
      <View style={styles.texts}>
        <AppText variant={role === "protegido" ? "bodyStrong" : "label"}>{text}</AppText>
        <AppText variant="caption" color={colors.muted}>
          {relativeTime(ev.ts, now)}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.md, paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: "center" },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  texts: { flex: 1, gap: 2 },
});
