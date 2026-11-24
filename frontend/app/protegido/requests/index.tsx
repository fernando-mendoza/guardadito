import { useRouter } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

import type { RequestState } from "@/src/application/ports";
import { cancelRequest } from "@/src/application/usecases/cancelRequest";
import { formatUsd } from "@/src/domain/money";
import { relativeTime } from "@/src/domain/history";
import { requestStatusLabel } from "@/src/domain/request";
import { AppText } from "@/src/presentation/components/AppText";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card, EmptyState, Loading } from "@/src/presentation/components/Card";
import { ConfirmSheet } from "@/src/presentation/components/ConfirmSheet";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useContacts, useNow, useProtegidoDeps, useRequests } from "@/src/presentation/hooks/queries";
import { useProtegidoVault } from "@/src/presentation/hooks/roles";
import { useAction } from "@/src/presentation/hooks/useAction";
import { radius, space, useTheme } from "@/src/theme";

// H11-CA2/CA3: her requests with status; pending ones can be cancelled.
export default function MyRequests() {
  const { colors } = useTheme();
  const router = useRouter();
  const { vault, offline } = useProtegidoVault();
  const requestsQ = useRequests(vault?.address);
  const contacts = useContacts(vault?.address).data ?? [];
  const now = useNow(30_000);
  const deps = useProtegidoDeps();
  const { busy, run } = useAction("protegido");
  const [toCancel, setToCancel] = useState<RequestState | null>(null);

  if (!vault || requestsQ.isLoading) return <Loading testID="requests-loading" />;
  const requests = [...(requestsQ.data ?? [])].sort((a, b) => Number(b.id - a.id));
  const destLabel = (d: string) => (d === vault.monedero ? "Tu monedero" : contacts.find((c) => c.address === d)?.label ?? "Un contacto");
  const statusColor = (s: RequestState["status"]) =>
    s === "approved" ? { bg: colors.brandTertiary, fg: colors.onBrandTertiary } : s === "pending" ? { bg: colors.warningSoft, fg: colors.onWarningSoft } : { bg: colors.surfaceTertiary, fg: colors.onSurfaceTertiary };

  return (
    <Screen
      testID="my-requests-screen"
      header={<ScreenHeader title="Mis solicitudes" />}
      onRefresh={() => requestsQ.refetch()}
      refreshing={requestsQ.isRefetching}
      footer={<BigButton testID="new-request-button" label="Pedir más" icon="hand-left" disabled={offline} onPress={() => router.push("/protegido/requests/new")} />}
    >
      {requests.length === 0 ? (
        <EmptyState testID="requests-empty" icon="hand-left-outline" title="No has pedido nada" text="Si necesitas más de lo que puedes sacar hoy, pídeselo a tu hijo/a." />
      ) : (
        requests.map((r, i) => {
          const c = statusColor(r.status);
          return (
            <Card key={r.pda} testID={`request-item-${i}`}>
              <View style={styles.row}>
                <AppText variant="amount">{formatUsd(r.amount)}</AppText>
                <View style={[styles.badge, { backgroundColor: c.bg }]}>
                  <AppText testID={`request-status-${i}`} variant="label" color={c.fg}>
                    {requestStatusLabel(r.status, "protegido")}
                  </AppText>
                </View>
              </View>
              <AppText variant="body">Para: {destLabel(r.destination)}</AppText>
              <AppText variant="caption" color={colors.muted}>
                {relativeTime(r.createdAt, now)}
              </AppText>
              {r.status === "pending" ? (
                <BigButton testID={`cancel-request-button-${i}`} label="Cancelar solicitud" variant="outline" size="md" disabled={offline} onPress={() => setToCancel(r)} />
              ) : null}
            </Card>
          );
        })
      )}
      <ConfirmSheet
        testID="cancel-request-sheet"
        visible={!!toCancel}
        title="¿Cancelar esta solicitud?"
        message={toCancel ? `Ya no le pedirás ${formatUsd(toCancel.amount)} a tu hijo/a.` : undefined}
        confirmLabel="Sí, cancelar"
        cancelLabel="No"
        danger
        busy={busy}
        onCancel={() => setToCancel(null)}
        onConfirm={async () => {
          if (!toCancel) return;
          await run(() => cancelRequest(deps, { vault, request: toCancel }), "Cancelaste tu solicitud.");
          setToCancel(null);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  badge: { paddingHorizontal: space.sm, paddingVertical: 6, borderRadius: radius.pill },
});
