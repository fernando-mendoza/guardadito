import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, Switch, View } from "react-native";

import { createVault } from "@/src/application/usecases/createVault";
import { shortAddress } from "@/src/domain/address";
import { formatSol, parseAmount } from "@/src/domain/money";
import { isValidName } from "@/src/domain/pairing";
import { DEFAULT_RULES, DEMO_RULES, MAX_NAME_BYTES } from "@/src/domain/rules";
import { PROTEGIDO_FUNDING_LAMPORTS } from "@/src/infrastructure/config";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card } from "@/src/presentation/components/Card";
import { Chips } from "@/src/presentation/components/Chips";
import { Field } from "@/src/presentation/components/Field";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useToast } from "@/src/presentation/components/Toast";
import { durationLabel, FREEZE_OPTIONS, HOLD_OPTIONS } from "@/src/presentation/format";
import { useGuardianDeps, useSol } from "@/src/presentation/hooks/queries";
import { useSession } from "@/src/presentation/hooks/session";
import { useAction } from "@/src/presentation/hooks/useAction";
import { space, useTheme } from "@/src/theme";

const MIN_GUARDIAN_SOL = PROTEGIDO_FUNDING_LAMPORTS + 10_000_000n; // funding + rent + fee

// H6-CA2/CA3: prefilled form + "Modo demo"; one signature creates the vault and sends 0.05 SOL.
export default function CreateVault() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { p, m, n } = useLocalSearchParams<{ p: string; m: string; n: string }>();
  const address = useSession((s) => s.guardianAddress);
  const update = useSession((s) => s.update);
  const solQ = useSol(address);
  const deps = useGuardianDeps();
  const { busy, run } = useAction("guardian");
  const [name, setName] = useState(n ?? "Mamá");
  const [cap, setCap] = useState(DEFAULT_RULES.dailyCapUsd);
  const [hold, setHold] = useState(Number(DEFAULT_RULES.holdSecs));
  const [freezeSecs, setFreezeSecs] = useState(Number(DEFAULT_RULES.freezeSecs));
  const [demo, setDemo] = useState(false);

  const capParsed = parseAmount(cap);
  const capOk = capParsed.ok && capParsed.value > 0n;
  const holdSecs = demo ? DEMO_RULES.holdSecs : BigInt(hold);
  const freezeFinal = demo ? DEMO_RULES.freezeSecs : BigInt(freezeSecs);
  const lowSol = solQ.data !== undefined && solQ.data < MIN_GUARDIAN_SOL;

  const create = async () => {
    if (!capParsed.ok) return;
    const r = await run(() =>
      createVault(deps, {
        pairing: { protegido: p, monedero: m, name },
        name,
        dailyCap: capParsed.value,
        holdSecs,
        freezeSecs: freezeFinal,
        fundingLamports: PROTEGIDO_FUNDING_LAMPORTS,
      }),
    );
    if (!r) return;
    await update({ guardianVault: r.vault.address });
    toast.show(r.existed ? "Esa bóveda ya existía; la abrimos." : `¡Listo! Creaste la bóveda de ${r.vault.name}.`, "success");
    router.dismissTo("/guardian");
  };

  return (
    <Screen
      testID="create-vault-screen"
      header={<ScreenHeader title="Crear bóveda" />}
      footer={
        <BigButton testID="create-vault-button" label="Crear bóveda" icon="shield-checkmark" loading={busy} disabled={!capOk || !isValidName(name) || lowSol} onPress={create} />
      }
    >
      <Card testID="pairing-summary">
        <AppText variant="label" color={colors.muted}>
          Llave de {n}: {shortAddress(p ?? "")}
        </AppText>
        <AppText variant="label" color={colors.muted}>
          Su monedero: {shortAddress(m ?? "")}
        </AppText>
      </Card>

      <Field testID="vault-name-input" label="Nombre" value={name} onChangeText={setName} maxLength={MAX_NAME_BYTES} error={isValidName(name) ? null : "De 1 a 24 letras."} />
      <Field
        testID="daily-cap-input"
        label="Tope diario (USDC)"
        value={cap}
        onChangeText={setCap}
        keyboardType="decimal-pad"
        hint="Lo máximo que puede sacar o pagar por día (hora de CDMX)."
        error={capOk ? null : "Escribe un monto mayor a 0."}
      />

      <View style={styles.section}>
        <AppText variant="bodyStrong">Espera de contactos nuevos</AppText>
        <Chips testID="hold-chips" disabled={demo} options={HOLD_OPTIONS.map((s) => ({ label: durationLabel(s), value: Number(s) }))} value={hold} onChange={setHold} />
      </View>
      <View style={styles.section}>
        <AppText variant="bodyStrong">Duración del congelamiento</AppText>
        <Chips testID="freeze-chips" disabled={demo} options={FREEZE_OPTIONS.map((s) => ({ label: durationLabel(s), value: Number(s) }))} value={freezeSecs} onChange={setFreezeSecs} />
      </View>

      <Card testID="demo-mode-card">
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">Modo demo</AppText>
            <AppText variant="caption" color={colors.muted}>
              Espera de 2 min y congelamiento de 5 min.
            </AppText>
          </View>
          <Switch
            testID="demo-mode-switch"
            accessibilityLabel="Modo demo"
            value={demo}
            onValueChange={setDemo}
            trackColor={{ true: colors.brandPrimary, false: colors.borderStrong }}
            thumbColor={colors.surfaceSecondary}
          />
        </View>
      </Card>

      <Banner kind="info" small testID="one-signature-banner" text={`Una sola firma: crea la bóveda y le manda ${formatSol(PROTEGIDO_FUNDING_LAMPORTS)} a ${name || "tu mamá"} para sus comisiones.`} />
      {lowSol ? <Banner kind="warning" testID="create-low-sol-banner" text={`Necesitas al menos ${formatSol(MIN_GUARDIAN_SOL)} de devnet en tu wallet.`} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  switchRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  flex: { flex: 1 },
});
