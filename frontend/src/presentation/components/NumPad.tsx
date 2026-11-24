import Ionicons from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import React from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";

import { fonts, radius, space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"] as const;

// Big numeric keypad for amounts (max 2 decimals for dollars).
export function NumPad({ value, onChange, testID = "numpad" }: { value: string; onChange: (v: string) => void; testID?: string }) {
  const { colors } = useTheme();
  const press = (k: (typeof KEYS)[number]) => {
    if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
    if (k === "del") return onChange(value.slice(0, -1));
    if (k === "." && (value.includes(".") || value === "")) return onChange(value.includes(".") ? value : "0.");
    const [, dec] = value.split(".");
    if (dec !== undefined && dec.length >= 2) return;
    if (value.replace(".", "").length >= 9) return;
    onChange(value === "0" && k !== "." ? k : value + k);
  };
  return (
    <View testID={testID} style={styles.grid}>
      {KEYS.map((k) => (
        <Pressable
          key={k}
          testID={`numpad-key-${k === "." ? "dot" : k}`}
          accessibilityRole="button"
          accessibilityLabel={k === "del" ? "Borrar" : k === "." ? "Punto decimal" : k}
          onPress={() => press(k)}
          style={({ pressed }) => [styles.key, { backgroundColor: pressed ? colors.brandTertiary : colors.surfaceSecondary, borderColor: colors.border }]}
        >
          {k === "del" ? (
            <Ionicons name="backspace-outline" size={30} color={colors.onSurface} />
          ) : (
            <AppText variant="amount" style={{ fontFamily: fonts.semibold }}>
              {k}
            </AppText>
          )}
        </Pressable>
      ))}
    </View>
  );
}

export function AmountDisplay({ value, testID, caption }: { value: string; testID: string; caption?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.display}>
      <AppText testID={testID} variant="display" style={styles.displayText} adjustsFontSizeToFit numberOfLines={1}>
        ${value || "0"}
      </AppText>
      {caption ? (
        <AppText variant="caption" color={colors.muted} style={styles.center}>
          {caption}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: space.sm },
  key: { width: "31.5%", minHeight: 64, borderRadius: radius.md, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  display: { alignItems: "center", paddingVertical: space.md, gap: space.xs },
  displayText: { fontSize: 52, lineHeight: 62 },
  center: { textAlign: "center" },
});
