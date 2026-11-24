import { useRouter } from "expo-router";
import React, { useState } from "react";
import { StyleSheet } from "react-native";

import { payFromMonedero } from "@/src/application/usecases/payFromMonedero";
import { isValidAddress, shortAddress } from "@/src/domain/address";
import { formatUsd, parseAmount } from "@/src/domain/money";
import { AddressInput } from "@/src/presentation/components/AddressInput";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Loading } from "@/src/presentation/components/Card";
import { AmountDisplay, NumPad } from "@/src/presentation/components/NumPad";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useProtegidoDeps, useToken } from "@/src/presentation/hooks/queries";
import { useProtegidoVault } from "@/src/presentation/hooks/roles";
import { useAction } from "@/src/presentation/hooks/useAction";
import { SCAM_WARNING } from "@/src/presentation/format";
import { useTheme } from "@/src/theme";

// H9-CA3: pay from the monedero (Pollar, or the device key in plan B).
export default function PayFromMonedero() {
  const { colors } = useTheme();
  const router = useRouter();
  const { vault, offline } = useProtegidoVault();
  const balanceQ = useToken(vault?.monedero);
  const deps = useProtegidoDeps();
  const { busy, run } = useAction("protegido");
  const [step, setStep] = useState<"address" | "amount">("address");
  const [dest, setDest] = useState("");
  const [value, setValue] = useState("");
  const [addrError, setAddrError] = useState<string | null>(null);

  if (!vault) return <Loading testID="pay-monedero-loading" />;
  const balance = balanceQ.data ?? 0n;

  if (step === "address") {
    const next = () => {
      if (!isValidAddress(dest)) return setAddrError("Esa dirección no es válida. Revísala.");
      if (dest === vault.monedero) return setAddrError("Esa es la dirección de tu propio monedero.");
      setAddrError(null);
      setStep("amount");
    };
    return (
      <Screen
        testID="pay-monedero-screen"
        header={<ScreenHeader title="Desde mi monedero" />}
        footer={<BigButton testID="pay-monedero-next-button" label="Siguiente" icon="arrow-forward" disabled={!dest} onPress={next} />}
      >
        <AppText variant="body" color={colors.muted}>
          En tu monedero tienes {formatUsd(balance)}.
        </AppText>
        <AddressInput testID="pay-monedero-address" label="¿A quién le pagas?" value={dest} onChange={(v) => { setDest(v); setAddrError(null); }} />
        {addrError ? (
          <AppText testID="pay-monedero-address-error" variant="bodyStrong" color={colors.error}>
            {addrError}
          </AppText>
        ) : null}
      </Screen>
    );
  }

  const parsed = parseAmount(value);
  const amount = parsed.ok ? parsed.value : 0n;
  const tooMuch = amount > balance;

  const pay = async () => {
    const r = await run(() => payFromMonedero(deps, { vault, destination: dest, amount }));
    if (r) router.replace({ pathname: "/protegido/success", params: { kind: "pay", amount: amount.toString(), to: shortAddress(dest) } });
  };

  return (
    <Screen
      testID="pay-monedero-amount-screen"
      header={<ScreenHeader title={`Pagar a ${shortAddress(dest)}`} onBack={() => setStep("address")} />}
      footer={
        <>
          <Banner kind="warning" small testID="scam-warning-banner" text={SCAM_WARNING} />
          <BigButton
            testID="pay-monedero-confirm-button"
            label={`Pagar ${formatUsd(amount)}`}
            icon="paper-plane"
            loading={busy}
            disabled={amount <= 0n || tooMuch || offline}
            onPress={pay}
          />
        </>
      }
    >
      <AmountDisplay testID="pay-monedero-amount-text" value={value} caption={`En tu monedero: ${formatUsd(balance)}`} />
      {tooMuch ? (
        <AppText testID="pay-monedero-too-much-text" variant="bodyStrong" color={colors.error} style={styles.center}>
          No tienes suficiente en tu monedero.
        </AppText>
      ) : null}
      <NumPad value={value} onChange={setValue} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: "center" },
});
