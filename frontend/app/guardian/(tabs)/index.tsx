import Ionicons from "@react-native-vector-icons/ionicons";
import * as Clipboard from "expo-clipboard";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";

import type { VaultState } from "@/src/application/ports";
import { freeze } from "@/src/application/usecases/freeze";
import { topUpProtegidoSol } from "@/src/application/usecases/topUpProtegidoSol";
import { unfreeze } from "@/src/application/usecases/unfreeze";
import { shortAddress } from "@/src/domain/address";
import { remainingToday } from "@/src/domain/dailyBudget";
import { isFrozen } from "@/src/domain/freeze";
import { formatSol, formatUsdc } from "@/src/domain/money";
import { GUARDIAN_LOW_SOL, SOL_FAUCET_URL, TOPUP_LAMPORTS } from "@/src/infrastructure/config";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card, EmptyState, Loading } from "@/src/presentation/components/Card";
import { Chips } from "@/src/presentation/components/Chips";
import { ConfirmSheet } from "@/src/presentation/components/ConfirmSheet";
import { Screen } from "@/src/presentation/components/Screen";
import { HeaderIcon, ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useToast } from "@/src/presentation/components/Toast";
import { durationLabel, formatDateTime } from "@/src/presentation/format";
import { showVaultChange, useGuardianDeps, useNow, useSol, useToken } from "@/src/presentation/hooks/queries";
import { useGuardianVault } from "@/src/presentation/hooks/roles";
import { useSession } from "@/src/presentation/hooks/session";
import { useAction } from "@/src/presentation/hooks/useAction";
import { radius, space, useTheme } from "@/src/theme";

// Vault summary: balance, what's left today for her, her SOL, Freeze (red), Deposit.
export default function GuardianHome() {
  const router = useRouter();
  const { address, vaultsQ, vaults, vault, offline } = useGuardianVault();
  const mode = useSession((s) => s.guardianMode);
  const update = useSession((s) => s.update);
  const solQ = useSol(address);
  const usdcQ = useToken(address);
  const deps = useGuardianDeps();
  const { busy, run } = useAction("guardian");
  const [sheet, setSheet] = useState(false);
  const now = useNow(10_000);
  const qc = useQueryClient();

  // The signature is confirmed: show the result now, without waiting for the next read (docs/rpc.md).
  const setFrozen = async (target: VaultState, on: boolean) => {
    const sig = await run(() => (on ? freeze(deps, { vault: target }) : unfreeze(deps, { vault: target })), on ? "Bóveda congelada." : "La bóveda ya no está congelada.");
    if (sig) showVaultChange(qc, target.address, { frozenUntil: on ? deps.clock.now() + target.freezeSecs : 0n });
  };

  if (vaultsQ.isLoading) return <Loading testID="guardian-loading" />;
  const frozen = vault ? isFrozen(now, vault.frozenUntil) : false;

  const header = (
    <ScreenHeader
      title="Inicio"
      back={false}
      right={<HeaderIcon testID="guardian-settings-button" icon="settings-outline" label="Ajustes" onPress={() => router.push("/guardian/settings")} />}
    />
  );

  return (
    <Screen
      testID="guardian-home-screen"
      tabBar
      header={header}
      refreshing={vaultsQ.isRefetching}
      onRefresh={() => {
        vaultsQ.refetch();
        solQ.refetch();
        usdcQ.refetch();
      }}
      footer={
        vault ? (
          frozen ? (
            <BigButton testID="unfreeze-button" label="Descongelar" icon="play-circle" variant="secondary" loading={busy} disabled={offline} onPress={() => setFrozen(vault, false)} />
          ) : (
            <BigButton testID="freeze-button" label="Congelar ahora" icon="snow" variant="danger" disabled={offline} onPress={() => setSheet(true)} />
          )
        ) : undefined
      }
    >
      {offline || vaultsQ.isError ? <Banner kind="error" testID="offline-banner" text="Sin conexión. Reintentando…" /> : null}
      <WalletCard address={address ?? ""} mode={mode} sol={solQ.data} usdc={usdcQ.data} />

      {!vault ? (
        <>
          <EmptyState testID="no-vault-empty" icon="qr-code-outline" title="Aún no hay bóveda" text="Escanea el código que aparece en el teléfono de tu mamá o papá." />
          <BigButton testID="scan-code-button" label="Escanear código" icon="qr-code" onPress={() => router.push("/guardian/scan")} />
        </>
      ) : (
        <>
          {vaults.length > 1 ? (
            <Chips
              testID="vault-selector"
              options={vaults.map((v) => ({ label: v.name, value: v.address }))}
              value={vault.address}
              onChange={(a) => update({ guardianVault: a })}
            />
          ) : null}
          <VaultCard vault={vault} now={now} frozen={frozen} onTopUp={() => run(() => topUpProtegidoSol(deps, { vault, lamports: TOPUP_LAMPORTS }), "Recargaste 0.05 SOL.")} busy={busy} offline={offline} />
          <View style={styles.row}>
            <BigButton testID="deposit-button" label="Depositar" icon="add-circle" style={styles.flex} disabled={offline} onPress={() => router.push("/guardian/deposit")} />
            <BigButton testID="rules-button" label="Reglas" icon="options" variant="outline" style={styles.flex} onPress={() => router.push("/guardian/rules")} />
          </View>
          <BigButton testID="add-vault-button" label="Agregar otra bóveda" icon="qr-code-outline" variant="ghost" size="md" onPress={() => router.push("/guardian/scan")} />
          <ConfirmSheet
            testID="freeze-sheet"
            visible={sheet}
            title="¿Congelar la bóveda?"
            message={`Nada saldrá de la bóveda por ${durationLabel(vault.freezeSecs)} o hasta que la descongeles.`}
            confirmLabel="Congelar ahora"
            danger
            busy={busy}
            onCancel={() => setSheet(false)}
            onConfirm={async () => {
              await setFrozen(vault, true);
              setSheet(false);
            }}
          />
        </>
      )}
    </Screen>
  );
}

function WalletCard({ address, mode, sol, usdc }: { address: string; mode: string | null; sol?: bigint; usdc?: bigint }) {
  const { colors } = useTheme();
  const toast = useToast();
  const low = sol !== undefined && sol < GUARDIAN_LOW_SOL;
  return (
    <Card testID="wallet-card">
      <View style={styles.between}>
        <AppText variant="label" color={colors.muted}>
          {mode === "test" ? "Tu wallet de prueba" : "Tu wallet"}
        </AppText>
        <BigButton
          testID="copy-wallet-address-button"
          label={shortAddress(address)}
          icon="copy-outline"
          variant="ghost"
          size="md"
          onPress={async () => {
            await Clipboard.setStringAsync(address);
            toast.show("Dirección copiada.", "success");
          }}
        />
      </View>
      <View style={styles.between}>
        <AppText testID="wallet-usdc-text" variant="bodyStrong">
          {usdc !== undefined ? formatUsdc(usdc) : "…"}
        </AppText>
        <AppText testID="wallet-sol-text" variant="label" color={colors.muted}>
          {sol !== undefined ? formatSol(sol) : "…"}
        </AppText>
      </View>
      {low ? (
        <>
          <Banner kind="warning" small testID="guardian-low-sol-banner" text="Te falta SOL de devnet para las comisiones." />
          <BigButton
            testID="open-sol-faucet-button"
            label="Copiar dirección y abrir faucet"
            icon="water-outline"
            variant="outline"
            size="md"
            onPress={async () => {
              await Clipboard.setStringAsync(address);
              Linking.openURL(SOL_FAUCET_URL);
            }}
          />
        </>
      ) : null}
    </Card>
  );
}

function VaultCard({ vault, now, frozen, onTopUp, busy, offline }: { vault: VaultState; now: bigint; frozen: boolean; onTopUp: () => void; busy: boolean; offline: boolean }) {
  const { colors } = useTheme();
  const momSol = useSol(vault.protegido);
  const lowMom = momSol.data !== undefined && momSol.data < GUARDIAN_LOW_SOL;
  const remaining = remainingToday(vault, now);
  return (
    <>
      {frozen ? <Banner kind="danger" testID="vault-frozen-banner" text={`Congelada hasta ${formatDateTime(vault.frozenUntil)}.`} /> : null}
      <View testID="vault-card" style={[styles.vault, { backgroundColor: frozen ? colors.surfaceInverse : colors.brandPrimary }]}>
        <View style={styles.between}>
          <AppText variant="subtitle" color={colors.onBrandPrimary}>
            La bóveda de {vault.name}
          </AppText>
          <Ionicons name={frozen ? "snow" : "shield-checkmark"} size={26} color={colors.onBrandPrimary} />
        </View>
        <AppText testID="guardian-vault-balance-text" variant="display" color={colors.onBrandPrimary} adjustsFontSizeToFit numberOfLines={1}>
          {formatUsdc(vault.balance)}
        </AppText>
      </View>
      <Card testID="vault-stats">
        <Stat testID="stat-remaining" label={`A ${vault.name} le queda hoy`} value={formatUsdc(frozen ? 0n : remaining)} />
        <Stat testID="stat-cap" label="Tope diario" value={formatUsdc(vault.dailyCap)} />
        <Stat testID="stat-mom-sol" label={`SOL para comisiones de ${vault.name}`} value={momSol.data !== undefined ? formatSol(momSol.data) : "…"} warn={lowMom} />
      </Card>
      {lowMom ? (
        <>
          <Banner kind="warning" testID="mom-low-sol-banner" text={`A ${vault.name} le queda poco para comisiones.`} />
          <BigButton testID="topup-sol-button" label="Recargar 0.05 SOL" icon="flash" variant="secondary" loading={busy} disabled={offline} onPress={onTopUp} />
        </>
      ) : null}
    </>
  );
}

function Stat({ label, value, warn, testID }: { label: string; value: string; warn?: boolean; testID: string }) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={styles.stat}>
      <AppText variant="label" color={colors.muted} style={styles.flex}>
        {label}
      </AppText>
      <AppText variant="bodyStrong" color={warn ? colors.error : colors.onSurface}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.md },
  flex: { flex: 1 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  vault: { borderRadius: radius.lg, padding: space.lg, gap: space.xs },
  stat: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 40 },
});
