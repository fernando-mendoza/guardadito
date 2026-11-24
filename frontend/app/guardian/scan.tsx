import Ionicons from "@react-native-vector-icons/ionicons";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

import { parsePairing } from "@/src/domain/pairing";
import { AppText } from "@/src/presentation/components/AppText";
import { BigButton } from "@/src/presentation/components/BigButton";
import { QRScanner } from "@/src/presentation/components/QRScanner";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useToast } from "@/src/presentation/components/Toast";
import { space, useTheme } from "@/src/theme";

// H6-CA1: reads the H4 code; an invalid one says so.
export default function Scan() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const [scanning, setScanning] = useState(false);

  const handle = (text: string) => {
    const r = parsePairing(text);
    if (!r.ok) {
      toast.show("Este código no es de Guardadito.", "error");
      return;
    }
    setScanning(false);
    router.push({ pathname: "/guardian/create", params: { p: r.value.protegido, m: r.value.monedero, n: r.value.name } });
  };

  return (
    <Screen
      testID="guardian-scan-screen"
      header={<ScreenHeader title="Escanear código" />}
      footer={
        <>
          <BigButton testID="open-scanner-button" label="Abrir cámara" icon="camera" onPress={() => setScanning(true)} />
          <BigButton testID="paste-pair-code-button" label="Pegar código" icon="clipboard-outline" variant="outline" onPress={async () => handle(await Clipboard.getStringAsync())} />
        </>
      }
    >
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: colors.brandTertiary }]}>
          <Ionicons name="qr-code" size={56} color={colors.brandSecondary} />
        </View>
        <AppText variant="title" style={styles.center}>
          Escanea el código de tu mamá o papá
        </AppText>
        <AppText variant="body" color={colors.onSurfaceTertiary} style={styles.center}>
          Lo ve en su teléfono al abrir Guardadito. Si te lo mandó por mensaje, cópialo y toca «Pegar código».
        </AppText>
      </View>
      <QRScanner visible={scanning} purpose="Para leer el código de emparejamiento del teléfono de tu mamá o papá." onClose={() => setScanning(false)} onScanned={handle} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: "center", gap: space.md, paddingTop: space.xl },
  icon: { width: 112, height: 112, borderRadius: 56, alignItems: "center", justifyContent: "center" },
  center: { textAlign: "center" },
});
