import Ionicons from "@react-native-vector-icons/ionicons";
import { Redirect, useRouter } from "expo-router";
import React from "react";
import { StyleSheet, View } from "react-native";

import { PROTEGIDO_LOW_SOL } from "@/src/infrastructure/config";
import { useMonedero } from "@/src/infrastructure/pollar/monedero";
import { remainingToday } from "@/src/domain/dailyBudget";
import { LOW_FEE_MESSAGE } from "@/src/domain/errors";
import { isFrozen } from "@/src/domain/freeze";
import { formatUsd } from "@/src/domain/money";
import { outcomeMessage } from "@/src/domain/request";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card, ListRow, Loading } from "@/src/presentation/components/Card";
import { Notice } from "@/src/presentation/components/Notice";
import { Screen } from "@/src/presentation/components/Screen";
import { HeaderIcon, ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { formatDateTime } from "@/src/presentation/format";
import { useRequestOutcomes } from "@/src/presentation/hooks/outcomes";
import { useContacts, useNow, useSol, useToken } from "@/src/presentation/hooks/queries";
import { useProtegidoVault } from "@/src/presentation/hooks/roles";
import { radius, space, useTheme } from "@/src/theme";

// H7: the protegido's home. Also the gate: login → key → pairing → home.
export default function ProtegidoHome() {
  const { colors } = useTheme();
  const router = useRouter();
  const monedero = useMonedero();
  const { key, vaultQ, vault, offline } = useProtegidoVault();
  const now = useNow(10_000);
  const monederoQ = useToken(vault?.monedero);
  const solQ = useSol(vault?.protegido);
  const contacts = useContacts(vault?.address).data ?? [];
  const { outcomes, dismiss } = useRequestOutcomes(vault?.address);

  if (monedero.mode === "pollar" && !monedero.isAuthenticated) return <Redirect href="/protegido/login" />;
  if (key.isLoading) return <Loading testID="protegido-loading" />;
  if (!key.data) return <Redirect href="/protegido/setup-key" />;
  if (vaultQ.isLoading) return <Loading testID="protegido-loading" />;
  if (!vault && !vaultQ.isError) return <Redirect href="/protegido/pair" />;

  const header = (
    <ScreenHeader
      title="Mi guardadito"
      back={false}
      right={<HeaderIcon testID="protegido-settings-button" icon="settings-outline" label="Ajustes" onPress={() => router.push("/protegido/settings")} />}
    />
  );

  if (!vault) {
    return (
      <Screen testID="protegido-home-screen" header={header}>
        <Banner kind="error" testID="offline-banner" text="Sin conexión. Reintentando…" />
        <BigButton testID="retry-button" label="Reintentar" icon="refresh" onPress={() => vaultQ.refetch()} />
      </Screen>
    );
  }

  const frozen = isFrozen(now, vault.frozenUntil);
  const remaining = remainingToday(vault, now);
  const lowSol = solQ.data !== undefined && solQ.data < PROTEGIDO_LOW_SOL;
  const blocked = offline || lowSol;

  return (
    <Screen
      testID="protegido-home-screen"
      header={header}
      refreshing={vaultQ.isRefetching}
      onRefresh={() => {
        vaultQ.refetch();
        monederoQ.refetch();
        solQ.refetch();
      }}
    >
      {offline ? <Banner kind="error" testID="offline-banner" text="Sin conexión. Reintentando…" /> : null}
      {frozen ? (
        <Banner
          kind="danger"
          testID="frozen-banner"
          text={`Tu guardadito está en pausa hasta ${formatDateTime(vault.frozenUntil)}. Tu hijo/a lo pausó para protegerte.`}
        />
      ) : null}
      {lowSol ? <Banner kind="warning" testID="low-fee-banner" text={LOW_FEE_MESSAGE.protegido} /> : null}
      {outcomes.map((o) => {
        const label = o.destination === vault.monedero ? null : contacts.find((c) => c.address === o.destination)?.label ?? "tu contacto";
        const msg = outcomeMessage(o.status, formatUsd(o.amount), label);
        return (
          <Notice
            key={o.id.toString()}
            testID={`request-outcome-${o.id}`}
            kind={o.status === "approved" ? "success" : "neutral"}
            title={msg.title}
            text={msg.text}
            onAction={() => dismiss(o.id)}
          />
        );
      })}

      <View testID="balance-hero" style={[styles.hero, { backgroundColor: colors.brandPrimary }]}>
        <View style={styles.heroRow}>
          <Ionicons name="shield-checkmark" size={26} color={colors.onBrandPrimary} />
          <AppText variant="subtitle" color={colors.onBrandPrimary}>
            Guardado
          </AppText>
        </View>
        <AppText testID="vault-balance-text" variant="display" color={colors.onBrandPrimary} adjustsFontSizeToFit numberOfLines={1} style={styles.heroAmount}>
          {formatUsd(vault.balance)}
        </AppText>
      </View>

      <View style={styles.stats}>
        <Card style={styles.stat} testID="monedero-card">
          <Ionicons name="wallet-outline" size={26} color={colors.brandSecondary} />
          <AppText variant="label" color={colors.muted}>
            En tu monedero
          </AppText>
          <AppText testID="monedero-balance-text" variant="amount" adjustsFontSizeToFit numberOfLines={1}>
            {monederoQ.data !== undefined ? formatUsd(monederoQ.data) : "…"}
          </AppText>
        </Card>
        <Card style={styles.stat} testID="today-card">
          <Ionicons name="sunny-outline" size={26} color={colors.brandSecondary} />
          <AppText variant="label" color={colors.muted}>
            Hoy puedes sacar
          </AppText>
          <AppText testID="remaining-today-text" variant="amount" adjustsFontSizeToFit numberOfLines={1}>
            {formatUsd(frozen ? 0n : remaining)}
          </AppText>
        </Card>
      </View>

      <View style={styles.actions}>
        <BigButton
          testID="withdraw-button"
          label="Sacar lo del día"
          icon="arrow-down-circle"
          disabled={blocked || frozen || remaining === 0n}
          onPress={() => router.push("/protegido/withdraw")}
        />
        {remaining === 0n && !frozen ? (
          <AppText testID="withdraw-done-text" variant="caption" color={colors.muted} style={styles.center}>
            Ya sacaste todo lo de hoy. Mañana puedes sacar más, o pide más.
          </AppText>
        ) : null}
        <BigButton testID="pay-button" label="Pagar" icon="paper-plane" variant="secondary" disabled={offline} onPress={() => router.push("/protegido/pay")} />
        <BigButton testID="request-more-button" label="Pedir más" icon="hand-left" variant="outline" disabled={blocked} onPress={() => router.push("/protegido/requests/new")} />
      </View>

      <Card testID="protegido-links">
        <ListRow testID="link-contacts" icon="people" title="Contactos" subtitle="A quién le pagas seguido" onPress={() => router.push("/protegido/contacts")} />
        <ListRow testID="link-requests" icon="hand-left-outline" title="Mis solicitudes" subtitle="Lo que le pediste a tu hijo/a" onPress={() => router.push("/protegido/requests")} />
        <ListRow testID="link-history" icon="time-outline" title="Historial" subtitle="Todo lo que ha pasado" onPress={() => router.push("/protegido/history")} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.lg, padding: space.lg, gap: space.xs },
  heroRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  heroAmount: { fontSize: 48, lineHeight: 58 },
  stats: { flexDirection: "row", gap: space.md },
  stat: { flex: 1, padding: space.md, gap: 4 },
  actions: { gap: space.md },
  center: { textAlign: "center" },
});
