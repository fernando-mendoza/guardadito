import Ionicons from "@react-native-vector-icons/ionicons";
import React, { useSyncExternalStore } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

import { stageLabel, txProgress } from "@/src/application/txProgress";
import { fonts, radius, space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "outline";

export function BigButton({
  label,
  onPress,
  variant = "primary",
  icon,
  disabled,
  loading,
  size = "lg",
  testID,
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: React.ComponentProps<typeof Ionicons>["name"];
  disabled?: boolean;
  loading?: boolean;
  size?: "lg" | "md";
  testID: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const palette: Record<Variant, { bg: string; fg: string; border: string }> = {
    primary: { bg: colors.brandPrimary, fg: colors.onBrandPrimary, border: colors.brandPrimary },
    secondary: { bg: colors.brandTertiary, fg: colors.onBrandTertiary, border: colors.brandTertiary },
    danger: { bg: colors.error, fg: colors.onError, border: colors.error },
    ghost: { bg: "transparent", fg: colors.brandSecondary, border: "transparent" },
    outline: { bg: colors.surfaceSecondary, fg: colors.onSurface, border: colors.borderStrong },
  };
  const p = palette[variant];
  const isDisabled = disabled || loading;
  // While a signature is in progress the loading button says which step it is on.
  const stage = useSyncExternalStore(txProgress.subscribe, txProgress.get, txProgress.get);

  return (
    <Animated.View style={[anim, style]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
        disabled={isDisabled}
        onPress={onPress}
        onPressIn={() => (scale.value = withSpring(0.97, { damping: 20, stiffness: 300 }))}
        onPressOut={() => (scale.value = withSpring(1, { damping: 20, stiffness: 300 }))}
        style={[
          styles.base,
          size === "lg" ? styles.lg : styles.md,
          { backgroundColor: p.bg, borderColor: p.border, opacity: isDisabled ? 0.45 : 1 },
        ]}
      >
        {loading ? (
          <View style={styles.row}>
            <ActivityIndicator color={p.fg} />
            {stage ? (
              <AppText testID={`${testID}-stage`} variant="label" color={p.fg} style={styles.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                {stageLabel(stage)}
              </AppText>
            ) : null}
          </View>
        ) : (
          <View style={styles.row}>
            {icon ? <Ionicons name={icon} size={size === "lg" ? 26 : 20} color={p.fg} /> : null}
            <AppText
              variant={size === "lg" ? "subtitle" : "label"}
              color={p.fg}
              style={[styles.label, size === "lg" && { fontFamily: fonts.bold }]}
              // A one-word label never wraps: Android would split it mid-word ("Deposi/tar").
              numberOfLines={label.includes(" ") ? 2 : 1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {label}
            </AppText>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.pill, borderWidth: 1.5, alignItems: "center", justifyContent: "center", paddingHorizontal: space.lg },
  lg: { minHeight: 68, paddingVertical: space.sm },
  md: { minHeight: 52, paddingVertical: space.xs },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, flexShrink: 1 },
  label: { textAlign: "center", flexShrink: 1 },
});
