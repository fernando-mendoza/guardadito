import Ionicons from "@react-native-vector-icons/ionicons";
import { CameraView, useCameraPermissions } from "expo-camera";
import React, { useRef } from "react";
import { Linking, Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { radius, space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";
import { BigButton } from "./BigButton";

// Full-screen QR scanner with the permission contract: explain → ask → settings.
export function QRScanner({
  visible,
  onClose,
  onScanned,
  purpose,
}: {
  visible: boolean;
  onClose: () => void;
  onScanned: (data: string) => void;
  purpose: string;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const done = useRef(false);

  const handle = (data: string) => {
    if (done.current) return;
    done.current = true;
    onScanned(data);
    setTimeout(() => (done.current = false), 1500);
  };

  const granted = permission?.granted;
  const blocked = permission && !permission.granted && !permission.canAskAgain;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { backgroundColor: colors.surfaceInverse }]} testID="qr-scanner">
        {granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={({ data }) => handle(data)}
          />
        ) : (
          <View style={[styles.permission, { backgroundColor: colors.surface, paddingTop: insets.top + space.xxl }]}>
            <View style={[styles.iconCircle, { backgroundColor: colors.brandTertiary }]}>
              <Ionicons name="camera" size={44} color={colors.brandSecondary} />
            </View>
            <AppText variant="title" style={styles.center}>
              Usaremos la cámara
            </AppText>
            <AppText variant="body" color={colors.muted} style={styles.center}>
              {purpose}
            </AppText>
            {blocked ? (
              <>
                <AppText variant="caption" color={colors.muted} style={styles.center}>
                  El permiso de cámara está bloqueado. Actívalo en los ajustes del teléfono.
                </AppText>
                <BigButton testID="qr-open-settings-button" label="Abrir Ajustes" icon="settings" onPress={() => Linking.openSettings()} />
              </>
            ) : (
              <BigButton testID="qr-allow-camera-button" label="Permitir cámara" icon="camera" onPress={() => requestPermission()} />
            )}
          </View>
        )}
        {granted ? (
          <View pointerEvents="none" style={styles.frameWrap}>
            <View style={[styles.frame, { borderColor: colors.onBrandPrimary }]} />
            <AppText variant="bodyStrong" color={colors.onSurfaceInverse} style={styles.hint}>
              Apunta al código QR
            </AppText>
          </View>
        ) : null}
        <Pressable
          testID="qr-close-button"
          accessibilityRole="button"
          accessibilityLabel="Cerrar escáner"
          onPress={onClose}
          style={[styles.close, { top: insets.top + space.md, backgroundColor: colors.surfaceSecondary }]}
        >
          <Ionicons name="close" size={28} color={colors.onSurface} />
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  permission: { flex: 1, padding: space.lg, gap: space.lg, alignItems: "stretch" },
  iconCircle: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  center: { textAlign: "center" },
  frameWrap: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", gap: space.lg },
  frame: { width: 260, height: 260, borderWidth: 4, borderRadius: radius.lg },
  hint: { textAlign: "center" },
  close: { position: "absolute", right: space.md, width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
});
