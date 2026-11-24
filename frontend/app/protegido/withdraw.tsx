import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { withdrawDaily } from "@/src/application/usecases/withdrawDaily";
import { remainingToday } from "@/src/domain/dailyBudget";
import { isFrozen } from "@/src/domain/freeze";
import { formatUsd, parseAmount, toInputString } from "@/src/domain/money";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Loading } from "@/src/presentation/components/Card";
import { AmountDisplay, NumPad } from "@/src/presentation/components/NumPad";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useNow, useProtegidoDeps } from "@/src/presentation/hooks/queries";
import { useProtegidoVault } from "@/src/presentation/hooks/roles";
import { useAction } from "@/src/presentation/hooks/useAction";
import { space, useTheme } from "@/src/theme";

// H8: proposes the maximum available; a big keypad lets her lower it.
export default function Withdraw() {
  const { colors } = useTheme();
  const router = useRouter();
  const { vault, offline } = useProtegidoVault();
  const now = useNow();
  const deps = useProtegidoDeps();
  const { busy, run } = useAction("protegido");
  const [value, setValue] = useState<string | null>(null);

  const remaining = vault ? remainingToday(vault, now) : 0n;
  useEffect(() => {
    if (value === null && vault) setValue(toInputString(remainingToday(vault, now)));
  }, [vault, value, now]);

  if (!vault || value === null) return <Loading testID="withdraw-loading" />;

  const frozen = isFrozen(now, vault.frozenUntil);
  const parsed = parseAmount(value);
  const amount = parsed.ok ? parsed.value : 0n;
  const tooMuch = amount > remaining;

  const confirm = async () => {
    const sig = await run(() => withdrawDaily(deps, { vault, amount }));
    if (sig) router.replace({ pathname: "/protegido/success", params: { kind: "withdraw", amount: amount.toString(), to: "tu monedero" } });
  };

  return (
    <Screen
      testID="withdraw-screen"
      header={<ScreenHeader title="Sacar lo del día" />}
      footer={
        <BigButton
          testID="withdraw-confirm-button"
          label={`Sacar ${formatUsd(amount)} a mi monedero`}
          icon="finger-print"
          loading={busy}
          disabled={amount <= 0n || tooMuch || frozen || offline}
          onPress={confirm}
        />
      }
    >
      {frozen ? <Banner kind="danger" testID="frozen-banner" text="Tu guardadito está en pausa. Por ahora no puedes sacar." /> : null}
      <AmountDisplay testID="withdraw-amount-text" value={value} caption={`Hoy puedes sacar hasta ${formatUsd(remaining)}`} />
      {tooMuch ? (
        <AppText testID="withdraw-too-much-text" variant="bodyStrong" color={colors.error} style={styles.center}>
          Eso pasa de lo que puedes sacar hoy. Pide más a tu hijo/a.
        </AppText>
      ) : null}
      <View style={styles.quick}>
        <BigButton testID="withdraw-all-button" label="Todo lo de hoy" size="md" variant="outline" onPress={() => setValue(toInputString(remaining))} />
      </View>
      <NumPad value={value} onChange={setValue} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: "center" },
  quick: { alignItems: "center", gap: space.sm },
});
