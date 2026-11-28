import Ionicons from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

import { translateError } from "@/src/domain/errors";
import { isMwaAvailable } from "@/src/infrastructure/signers/mwa";
import { createGuardianSigner, type GuardianMode } from "@/src/infrastructure/signers/mwaGuardianSigner";
import { importTestWallet } from "@/src/infrastructure/signers/testWallet";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card } from "@/src/presentation/components/Card";
import { Field } from "@/src/presentation/components/Field";
import { Screen } from "@/src/presentation/components/Screen";
import { useToast } from "@/src/presentation/components/Toast";
import { useSession } from "@/src/presentation/hooks/session";
import { space, useTheme } from "@/src/theme";
import { isDev } from "@/src/utils/devLog";

// H5: MWA (Phantom/Solflare) in the installed APK; a devnet test wallet in the preview.
export default function Connect() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const update = useSession((s) => s.update);
  const resetRole = useSession((s) => s.resetRole);
  const [busy, setBusy] = useState<GuardianMode | "import" | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [secret, setSecret] = useState("");
  const mwa = isMwaAvailable();
  // The in-app devnet key exists for the preview (web / Expo Go), where no wallet app can be opened.
  // An installed release build only offers the real wallet.
  const showTestWallet = !mwa || isDev();

  const done = async (mode: GuardianMode, address: string) => {
    await update({ guardianMode: mode, guardianAddress: address });
    router.replace("/guardian");
  };

  const connect = async (mode: GuardianMode) => {
    setBusy(mode);
    try {
      await done(mode, await createGuardianSigner(mode, null).connect());
    } catch (e) {
      toast.show(translateError(e, "guardian"), "error");
    } finally {
      setBusy(null);
    }
  };

  const importKey = async () => {
    setBusy("import");
    try {
      const kp = await importTestWallet(secret);
      setSecret("");
      await done("test", kp.publicKey.toBase58());
    } catch (e) {
      toast.show(translateError(e, "guardian"), "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen testID="guardian-connect-screen">
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: colors.brandTertiary }]}>
          <Ionicons name="wallet" size={52} color={colors.brandSecondary} />
        </View>
        <AppText variant="title" style={styles.center}>
          Conecta tu wallet
        </AppText>
        <AppText variant="body" color={colors.onSurfaceTertiary} style={styles.center}>
          Con ella creas la bóveda, depositas y apruebas lo que te pidan. Todo en devnet.
        </AppText>
      </View>

      {mwa ? (
        <BigButton testID="connect-mwa-button" label="Conectar mi wallet" icon="link" loading={busy === "mwa"} disabled={!!busy} onPress={() => connect("mwa")} />
      ) : (
        <Banner kind="info" small testID="mwa-unavailable-banner" text="Phantom y Solflare funcionan en la app instalada (APK). Aquí usa una wallet de prueba." />
      )}

      {showTestWallet ? (
        <>
        <BigButton
          testID="connect-test-wallet-button"
          label="Usar wallet de prueba"
          icon="flask"
          variant={mwa ? "outline" : "primary"}
          loading={busy === "test"}
          disabled={!!busy}
          onPress={() => connect("test")}
        />

        <Card testID="import-wallet-card">
          <BigButton
            testID="toggle-import-button"
            label={showImport ? "Ocultar" : "Usar mi propia llave de prueba"}
            icon={showImport ? "chevron-up" : "key-outline"}
            variant="ghost"
            size="md"
            onPress={() => setShowImport((v) => !v)}
          />
          {showImport ? (
            <>
              <Field
                testID="import-secret-input"
                label="Llave secreta (solo devnet)"
                hint="Base58 o el arreglo de id.json. Se guarda cifrada en este teléfono."
                value={secret}
                onChangeText={setSecret}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                big={false}
              />
              <BigButton testID="import-wallet-button" label="Importar" size="md" loading={busy === "import"} disabled={!secret || !!busy} onPress={importKey} />
            </>
          ) : null}
        </Card>
        </>
      ) : null}

      <BigButton
        testID="connect-change-role-button"
        label="No soy yo, cambiar de rol"
        variant="ghost"
        size="md"
        onPress={async () => {
          await resetRole();
          router.replace("/");
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: "center", gap: space.md, paddingTop: space.xxl },
  icon: { width: 104, height: 104, borderRadius: 52, alignItems: "center", justifyContent: "center" },
  center: { textAlign: "center" },
});
