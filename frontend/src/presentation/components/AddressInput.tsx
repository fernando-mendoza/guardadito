import * as Clipboard from "expo-clipboard";
import React, { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";

import { extractAddress } from "@/src/domain/address";
import { fonts, radius, space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";
import { BigButton } from "./BigButton";
import { QRScanner } from "./QRScanner";

// Address field with "Pegar" and "Escanear" (H10-CA1, H9-CA3).
export function AddressInput({
  value,
  onChange,
  label,
  testID,
  big = true,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  testID: string;
  big?: boolean;
}) {
  const { colors } = useTheme();
  const [scanning, setScanning] = useState(false);
  return (
    <View style={styles.wrap}>
      <AppText variant={big ? "bodyStrong" : "label"}>{label}</AppText>
      <TextInput
        testID={`${testID}-field`}
        value={value}
        onChangeText={(t) => onChange(t.trim())}
        placeholder="Dirección"
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        multiline
        accessibilityLabel={label}
        style={[
          styles.input,
          { fontSize: big ? 18 : 15, color: colors.onSurface, backgroundColor: colors.surfaceSecondary, borderColor: colors.borderStrong },
        ]}
      />
      <View style={styles.row}>
        <BigButton
          testID={`${testID}-paste-button`}
          label="Pegar"
          icon="clipboard-outline"
          variant="outline"
          size="md"
          style={styles.flex}
          onPress={async () => onChange(extractAddress(await Clipboard.getStringAsync()))}
        />
        <BigButton
          testID={`${testID}-scan-button`}
          label="Escanear"
          icon="qr-code-outline"
          variant="outline"
          size="md"
          style={styles.flex}
          onPress={() => setScanning(true)}
        />
      </View>
      <QRScanner
        visible={scanning}
        purpose="Para leer el código QR de la persona a la que le quieres pagar."
        onClose={() => setScanning(false)}
        onScanned={(data) => {
          onChange(extractAddress(data));
          setScanning(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  input: { minHeight: 64, borderWidth: 1.5, borderRadius: radius.md, padding: space.md, fontFamily: fonts.medium, textAlignVertical: "top" },
  row: { flexDirection: "row", gap: space.sm },
  flex: { flex: 1 },
});
