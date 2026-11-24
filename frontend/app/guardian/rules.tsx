import { useRouter } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

import { updateRules } from "@/src/application/usecases/updateRules";
import { parseAmount, toInputString } from "@/src/domain/money";
import { DEMO_RULES, validateRules } from "@/src/domain/rules";
import { AppText } from "@/src/presentation/components/AppText";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Loading } from "@/src/presentation/components/Card";
import { Chips } from "@/src/presentation/components/Chips";
import { Field } from "@/src/presentation/components/Field";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { durationLabel, FREEZE_OPTIONS, HOLD_OPTIONS } from "@/src/presentation/format";
import { useGuardianDeps } from "@/src/presentation/hooks/queries";
import { useGuardianVault } from "@/src/presentation/hooks/roles";
import { useAction } from "@/src/presentation/hooks/useAction";
import { space } from "@/src/theme";

const options = (base: bigint[], demo: bigint, current: bigint) =>
  [...new Set([demo, ...base, current])].sort((a, b) => Number(a - b)).map((s) => ({ label: durationLabel(s), value: Number(s) }));

// H17: validated against TDD §4.3 limits; one signature.
export default function Rules() {
  const { vault } = useGuardianVault();
  if (!vault) return <Loading testID="rules-loading" />;
  return <RulesForm key={vault.address} vault={vault} />;
}

function RulesForm({ vault }: { vault: NonNullable<ReturnType<typeof useGuardianVault>["vault"]> }) {
  const router = useRouter();
  const { offline } = useGuardianVault();
  const deps = useGuardianDeps();
  const { busy, run } = useAction("guardian");
  const [cap, setCap] = useState(toInputString(vault.dailyCap));
  const [hold, setHold] = useState(Number(vault.holdSecs));
  const [freezeSecs, setFreezeSecs] = useState(Number(vault.freezeSecs));

  const parsed = parseAmount(cap);
  const dailyCap = parsed.ok ? parsed.value : 0n;
  const error = validateRules(dailyCap, BigInt(hold), BigInt(freezeSecs));

  const save = async () => {
    const sig = await run(() => updateRules(deps, { vault, dailyCap, holdSecs: BigInt(hold), freezeSecs: BigInt(freezeSecs) }), "Reglas actualizadas.");
    if (sig) router.back();
  };

  return (
    <Screen
      testID="rules-screen"
      header={<ScreenHeader title="Reglas" />}
      footer={<BigButton testID="save-rules-button" label="Guardar reglas" icon="checkmark" loading={busy} disabled={!!error || offline} onPress={save} />}
    >
      <Field testID="rules-cap-input" label="Tope diario (USDC)" value={cap} onChangeText={setCap} keyboardType="decimal-pad" error={error && error.includes("tope") ? error : null} />
      <View style={styles.section}>
        <AppText variant="bodyStrong">Espera de contactos nuevos</AppText>
        <Chips testID="rules-hold-chips" options={options(HOLD_OPTIONS, DEMO_RULES.holdSecs, vault.holdSecs)} value={hold} onChange={setHold} />
      </View>
      <View style={styles.section}>
        <AppText variant="bodyStrong">Duración del congelamiento</AppText>
        <Chips testID="rules-freeze-chips" options={options(FREEZE_OPTIONS, DEMO_RULES.freezeSecs, vault.freezeSecs)} value={freezeSecs} onChange={setFreezeSecs} />
      </View>
      <AppText variant="caption">El monedero y la llave de {vault.name} no se pueden cambiar.</AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
});
