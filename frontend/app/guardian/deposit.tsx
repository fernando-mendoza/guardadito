import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Linking } from "react-native";

import { deposit } from "@/src/application/usecases/deposit";
import { formatUsdc, parseAmount, toInputString } from "@/src/domain/money";
import { USDC_FAUCET_URL } from "@/src/infrastructure/config";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Loading } from "@/src/presentation/components/Card";
import { Field } from "@/src/presentation/components/Field";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useGuardianDeps, useToken } from "@/src/presentation/hooks/queries";
import { useGuardianVault } from "@/src/presentation/hooks/roles";
import { useAction } from "@/src/presentation/hooks/useAction";
import { useTheme } from "@/src/theme";

// H13: amount in USDC + "Todo"; one signature.
export default function Deposit() {
  const { colors } = useTheme();
  const router = useRouter();
  const { address, vault, offline } = useGuardianVault();
  const usdcQ = useToken(address);
  const deps = useGuardianDeps();
  const { busy, run } = useAction("guardian");
  const [value, setValue] = useState("");

  if (!vault || usdcQ.isLoading) return <Loading testID="deposit-loading" />;
  const balance = usdcQ.data ?? 0n;
  const parsed = parseAmount(value);
  const amount = parsed.ok ? parsed.value : 0n;
  const tooMuch = amount > balance;

  const send = async () => {
    const sig = await run(() => deposit(deps, { vault, amount }), `Depositaste ${formatUsdc(amount)}.`);
    if (sig) router.back();
  };

  return (
    <Screen
      testID="deposit-screen"
      header={<ScreenHeader title={`Depositar a ${vault.name}`} />}
      footer={<BigButton testID="deposit-confirm-button" label={`Depositar ${formatUsdc(amount)}`} icon="add-circle" loading={busy} disabled={amount <= 0n || tooMuch || offline} onPress={send} />}
    >
      <AppText testID="guardian-usdc-balance" variant="body" color={colors.muted}>
        Tienes {formatUsdc(balance)} en tu wallet.
      </AppText>
      <Field
        testID="deposit-amount-input"
        label="Monto (USDC)"
        placeholder="0.00"
        value={value}
        onChangeText={setValue}
        keyboardType="decimal-pad"
        error={!parsed.ok && value ? "Monto inválido." : tooMuch ? "No tienes suficientes USDC." : null}
      />
      <BigButton testID="deposit-all-button" label="Todo" variant="outline" size="md" disabled={balance === 0n} onPress={() => setValue(toInputString(balance))} />
      {balance === 0n ? (
        <>
          <Banner kind="warning" testID="no-usdc-banner" text="No tienes USDC de devnet. Pide gratis en el faucet de Circle (elige Solana Devnet)." />
          <BigButton
            testID="open-usdc-faucet-button"
            label="Copiar dirección y abrir faucet"
            icon="water-outline"
            variant="outline"
            size="md"
            onPress={async () => {
              if (address) await Clipboard.setStringAsync(address);
              Linking.openURL(USDC_FAUCET_URL);
            }}
          />
        </>
      ) : null}
    </Screen>
  );
}
