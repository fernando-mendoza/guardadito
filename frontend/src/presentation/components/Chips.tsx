import React from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { radius, space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";

export function Chips<T extends string | number>({
  options,
  value,
  onChange,
  testID,
  disabled,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
  testID: string;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} testID={testID}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            testID={`${testID}-${o.value}`}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            accessibilityLabel={o.label}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            style={[
              styles.chip,
              {
                backgroundColor: selected ? colors.brandPrimary : colors.surfaceSecondary,
                borderColor: selected ? colors.brandPrimary : colors.borderStrong,
                opacity: disabled ? 0.5 : 1,
              },
            ]}
          >
            <AppText variant="label" color={selected ? colors.onBrandPrimary : colors.onSurface}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  chip: { minHeight: 48, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
