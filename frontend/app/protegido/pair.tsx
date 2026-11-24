import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import QRCode from "react-native-qrcode-svg";

import { isValidName, serializePairing } from "@/src/domain/pairing";
import { MAX_NAME_BYTES } from "@/src/domain/rules";
import { useMonedero } from "@/src/infrastructure/pollar/monedero";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card } from "@/src/presentation/components/Card";
import { Field } from "@/src/presentation/components/Field";
import { Screen } from "@/src/presentation/components/Screen";
import { HeaderIcon, ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useToast } from "@/src/presentation/components/Toast";
import { useProtegidoAddress, useVaultByProtegido } from "@/src/presentation/hooks/queries";
import { useSession } from "@/src/presentation/hooks/session";
import { radius, space, useTheme } from "@/src/theme";

// QR codes need pure black on white to scan reliably in any theme.
const QR_DARK = "#000000";
const QR_LIGHT = "#FFFFFF";

// H4: big QR for the guardian; detects the vault by itself (polls every 5 s).
export default function Pair() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const monedero = useMonedero();
  const key = useProtegidoAddress();
  const storedName = useSession((s) => s.protegidoName);
  const update = useSession((s) => s.update);
  const [name, setName] = useState(storedName);
  const [slow, setSlow] = useState(false);
  const vaultQ = useVaultByProtegido(key.data, 5_000);

  const monederoAddress = monedero.mode === "pollar" ? monedero.solanaAddress : key.data ?? null;

  useEffect(() => {
    if (vaultQ.data) router.replace("/protegido");
  }, [vaultQ.data, router]);

  useEffect(() => {
    if (monederoAddress) return;
    const t = setTimeout(() => setSlow(true), 20_000);
    return () => clearTimeout(t);
  }, [monederoAddress]);

  useEffect(() => {
    if (monederoAddress) update({ monederoAddress, monederoMode: monedero.mode });
  }, [monederoAddress, monedero.mode, update]);

  const nameOk = isValidName(name);
  const payload = key.data && monederoAddress && nameOk ? serializePairing({ protegido: key.data, monedero: monederoAddress, name }) : null;

  return (
    <Screen
      testID="pair-screen"
      header={
        <ScreenHeader
          title="Conecta con tu hijo/a"
          back={false}
          right={<HeaderIcon testID="pair-settings-button" icon="settings-outline" label="Ajustes" onPress={() => router.push("/protegido/settings")} />}
        />
      }
    >
      <AppText variant="title" style={styles.center}>
        Pídele a tu hijo o hija que escanee este código
      </AppText>

      <View testID="pair-qr" style={[styles.qrBox, { backgroundColor: QR_LIGHT, borderColor: colors.border }]}>
        {payload ? (
          <QRCode value={payload} size={260} color={QR_DARK} backgroundColor={QR_LIGHT} quietZone={12} />
        ) : (
          <View style={styles.qrPlaceholder}>
            <ActivityIndicator color={colors.brandPrimary} size="large" />
            <AppText variant="caption" color={colors.muted} style={styles.center}>
              {!nameOk ? "Escribe tu nombre para ver el código." : "Preparando tu monedero…"}
            </AppText>
          </View>
        )}
      </View>

      {slow && !monederoAddress ? (
        <>
          <Banner kind="error" testID="monedero-error-banner" text="No pudimos crear tu monedero. Intenta de nuevo." />
          <BigButton testID="monedero-retry-button" label="Intentar de nuevo" icon="refresh" variant="outline" onPress={() => monedero.login().catch(() => {})} />
        </>
      ) : null}

      <Card testID="waiting-card" style={styles.waiting}>
        <ActivityIndicator color={colors.brandPrimary} />
        <AppText variant="bodyStrong" style={styles.flex}>
          Esperando a que tu hijo/a cree tu guardadito…
        </AppText>
      </Card>

      <Field
        testID="pair-name-input"
        label="¿Cómo te dirá en la app?"
        value={name}
        onChangeText={setName}
        onEndEditing={() => nameOk && update({ protegidoName: name.trim() })}
        maxLength={MAX_NAME_BYTES}
        autoCapitalize="words"
        error={nameOk ? null : "Escribe un nombre de 1 a 24 letras."}
      />

      {payload ? (
        <BigButton
          testID="copy-pair-code-button"
          label="Copiar código"
          icon="copy-outline"
          variant="ghost"
          size="md"
          onPress={async () => {
            await Clipboard.setStringAsync(payload);
            update({ protegidoName: name.trim() });
            toast.show("Código copiado. Puedes mandárselo a tu hijo/a.", "success");
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: "center" },
  qrBox: { alignSelf: "center", padding: space.md, borderRadius: radius.lg, borderWidth: 1, minWidth: 300, minHeight: 300, alignItems: "center", justifyContent: "center" },
  qrPlaceholder: { alignItems: "center", gap: space.md, padding: space.lg, maxWidth: 240 },
  waiting: { flexDirection: "row", alignItems: "center", gap: space.md },
  flex: { flex: 1 },
});
