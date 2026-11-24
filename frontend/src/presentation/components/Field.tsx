import React from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";

import { fonts, radius, space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";

export function Field({
  label,
  hint,
  error,
  testID,
  big = true,
  ...input
}: TextInputProps & { label: string; hint?: string; error?: string | null; testID: string; big?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <AppText variant={big ? "bodyStrong" : "label"}>{label}</AppText>
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...input}
        style={[
          styles.input,
          {
            fontSize: big ? 20 : 17,
            color: colors.onSurface,
            backgroundColor: colors.surfaceSecondary,
            borderColor: error ? colors.error : colors.borderStrong,
          },
        ]}
      />
      {error ? (
        <AppText variant="caption" color={colors.error} testID={`${testID}-error`}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" color={colors.muted}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  input: { minHeight: 56, borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm, fontFamily: fonts.medium },
});
