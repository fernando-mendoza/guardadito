import Ionicons from "@react-native-vector-icons/ionicons";
import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { radius, space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";

export function Card({ children, testID, style }: { children: React.ReactNode; testID?: string; style?: object }) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        { backgroundColor: colors.surfaceSecondary, borderColor: colors.border, shadowColor: colors.onSurface },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function ListRow({
  icon,
  iconColor,
  iconBg,
  title,
  subtitle,
  right,
  onPress,
  testID,
  disabled,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  iconColor?: string;
  iconBg?: string;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  testID: string;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const content = (
    <View style={[styles.row, disabled && { opacity: 0.55 }]}>
      <View style={[styles.icon, { backgroundColor: iconBg ?? colors.brandTertiary }]}>
        <Ionicons name={icon} size={24} color={iconColor ?? colors.brandSecondary} />
      </View>
      <View style={styles.texts}>
        <AppText variant="bodyStrong">{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" color={colors.muted}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
      {onPress ? <Ionicons name="chevron-forward" size={22} color={colors.muted} /> : null}
    </View>
  );
  if (!onPress) return <View testID={testID}>{content}</View>;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [{ borderRadius: radius.md, backgroundColor: pressed ? colors.surfaceTertiary : "transparent" }]}
    >
      {content}
    </Pressable>
  );
}

export function EmptyState({ icon, title, text, testID }: { icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; text?: string; testID: string }) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.brandTertiary }]}>
        <Ionicons name={icon} size={40} color={colors.brandSecondary} />
      </View>
      <AppText variant="subtitle" style={styles.center}>
        {title}
      </AppText>
      {text ? (
        <AppText variant="caption" color={colors.muted} style={styles.center}>
          {text}
        </AppText>
      ) : null}
    </View>
  );
}

export function Loading({ testID = "loading" }: { testID?: string }) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={styles.loading}>
      <ActivityIndicator size="large" color={colors.brandPrimary} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: space.lg,
    gap: space.sm,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.sm, paddingHorizontal: space.xs, minHeight: 64 },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  texts: { flex: 1, gap: 2 },
  empty: { alignItems: "center", paddingVertical: space.xl, paddingHorizontal: space.lg, gap: space.sm },
  emptyIcon: { width: 80, height: 80, borderRadius: 40, alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  center: { textAlign: "center" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
});
