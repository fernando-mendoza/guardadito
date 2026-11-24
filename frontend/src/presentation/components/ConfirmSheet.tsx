import React from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { radius, space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";
import { BigButton } from "./BigButton";

// Bottom sheet confirmation (never Alert). Rendered in a Modal so nothing overlaps it.
export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancelar",
  danger,
  busy,
  onConfirm,
  onCancel,
  testID,
  children,
}: {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  testID: string;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} onPress={busy ? undefined : onCancel} accessibilityLabel="Cerrar" />
        <View testID={testID} style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + space.lg }]}>
          <View style={[styles.grabber, { backgroundColor: colors.borderStrong }]} />
          <AppText variant="title">{title}</AppText>
          {message ? (
            <AppText variant="body" color={colors.onSurfaceTertiary}>
              {message}
            </AppText>
          ) : null}
          {children}
          <BigButton testID={`${testID}-confirm-button`} label={confirmLabel} variant={danger ? "danger" : "primary"} loading={busy} onPress={onConfirm} />
          <BigButton testID={`${testID}-cancel-button`} label={cancelLabel} variant="ghost" disabled={busy} onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space.lg, gap: space.md },
  grabber: { width: 48, height: 5, borderRadius: 3, alignSelf: "center", marginBottom: space.xs },
});
