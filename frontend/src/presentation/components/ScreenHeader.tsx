import Ionicons from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";

// Sticky, safe-area aware header. Pass `insetTop={false}` under a native header.
export function ScreenHeader({
  title,
  back = true,
  right,
  testID = "screen-header",
  onBack,
  insetTop = true,
}: {
  title: string;
  back?: boolean;
  right?: React.ReactNode;
  testID?: string;
  onBack?: () => void;
  insetTop?: boolean;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View testID={testID} style={[styles.wrap, { paddingTop: (insetTop ? insets.top : 0) + space.xs, backgroundColor: colors.surface, borderBottomColor: colors.divider }]}>
      <View style={styles.side}>
        {back ? (
          <Pressable
            testID="header-back-button"
            accessibilityRole="button"
            accessibilityLabel="Regresar"
            hitSlop={8}
            onPress={() => (onBack ? onBack() : router.canGoBack() ? router.back() : router.replace("/"))}
            style={[styles.iconBtn, { backgroundColor: colors.surfaceTertiary }]}
          >
            <Ionicons name="arrow-back" size={26} color={colors.onSurface} />
          </Pressable>
        ) : null}
      </View>
      <AppText variant="title" style={styles.title} numberOfLines={1} accessibilityRole="header">
        {title}
      </AppText>
      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

export function HeaderIcon({
  icon,
  onPress,
  testID,
  label,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  onPress: () => void;
  testID: string;
  label: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={[styles.iconBtn, { backgroundColor: colors.surfaceTertiary }]}>
      <Ionicons name={icon} size={24} color={colors.onSurface} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.md, paddingBottom: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  side: { width: 52 },
  right: { alignItems: "flex-end" },
  title: { flex: 1, textAlign: "center" },
  iconBtn: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
});
