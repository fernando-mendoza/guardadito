import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

import type { ContactState, RequestState } from "@/src/application/ports";
import { activateContact } from "@/src/application/usecases/activateContact";
import { approveRequest } from "@/src/application/usecases/approveRequest";
import { cancelContact } from "@/src/application/usecases/cancelContact";
import { rejectRequest } from "@/src/application/usecases/rejectRequest";
import { shortAddress } from "@/src/domain/address";
import { contactState, formatDuration } from "@/src/domain/contact";
import { isFrozen } from "@/src/domain/freeze";
import { relativeTime } from "@/src/domain/history";
import { formatUsdc } from "@/src/domain/money";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card, EmptyState, Loading } from "@/src/presentation/components/Card";
import { ConfirmSheet } from "@/src/presentation/components/ConfirmSheet";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useContacts, useGuardianDeps, useNow, useRequests } from "@/src/presentation/hooks/queries";
import { useGuardianVault, usePendingCounts } from "@/src/presentation/hooks/roles";
import { useAction } from "@/src/presentation/hooks/useAction";
import { space, useTheme } from "@/src/theme";

type Danger = { kind: "reject"; request: RequestState } | { kind: "cancel"; contact: ContactState } | null;

// H14: requests and waiting contacts; each action is one signature.
export default function Pending() {
  const { colors } = useTheme();
  const { vault, offline } = useGuardianVault();
  const requestsQ = useRequests(vault?.address);
  const contacts = useContacts(vault?.address).data ?? [];
  const { pendingRequests, pendingContacts } = usePendingCounts(vault);
  const now = useNow();
  const deps = useGuardianDeps();
  const { busy, run } = useAction("guardian");
  const [acting, setActing] = useState<string | null>(null);
  const [danger, setDanger] = useState<Danger>(null);

  if (!vault) {
    return (
      <Screen testID="pending-screen" tabBar header={<ScreenHeader title="Pendientes" back={false} />}>
        <EmptyState testID="pending-no-vault" icon="qr-code-outline" title="Aún no hay bóveda" />
      </Screen>
    );
  }
  if (requestsQ.isLoading) return <Loading testID="pending-loading" />;

  const frozen = isFrozen(now, vault.frozenUntil);
  const destLabel = (d: string) => (d === vault.monedero ? "su monedero" : contacts.find((c) => c.address === d)?.label ?? shortAddress(d));
  const act = async (id: string, fn: () => Promise<string>, msg: string) => {
    setActing(id);
    await run(fn, msg);
    setActing(null);
  };

  const empty = pendingRequests.length === 0 && pendingContacts.length === 0;

  return (
    <Screen testID="pending-screen" tabBar header={<ScreenHeader title="Pendientes" back={false} />} onRefresh={() => requestsQ.refetch()} refreshing={requestsQ.isRefetching}>
      {offline ? <Banner kind="error" testID="offline-banner" text="Sin conexión. Reintentando…" /> : null}
      {empty ? <EmptyState testID="pending-empty" icon="checkmark-done-circle-outline" title="Todo al día" text={`No hay nada esperando tu firma en la bóveda de ${vault.name}.`} /> : null}

      {pendingRequests.length > 0 ? <AppText variant="subtitle">Solicitudes</AppText> : null}
      {pendingRequests.map((r, i) => (
        <Card key={r.pda} testID={`pending-request-${i}`}>
          <AppText variant="amount">{formatUsdc(r.amount)}</AppText>
          <AppText variant="body">
            {vault.name} lo pide para {destLabel(r.destination)}
          </AppText>
          <AppText variant="caption" color={colors.muted}>
            {relativeTime(r.createdAt, now)}
          </AppText>
          <View style={styles.row}>
            <BigButton
              testID={`approve-request-button-${i}`}
              label="Aprobar"
              icon="checkmark"
              size="md"
              style={styles.flex}
              loading={busy && acting === `a-${r.pda}`}
              disabled={busy || frozen || offline}
              onPress={() => act(`a-${r.pda}`, () => approveRequest(deps, { vault, request: r }), "Aprobaste la solicitud.")}
            />
            <BigButton testID={`reject-request-button-${i}`} label="Rechazar" size="md" variant="outline" style={styles.flex} disabled={busy || offline} onPress={() => setDanger({ kind: "reject", request: r })} />
          </View>
          {frozen ? (
            <AppText testID={`approve-frozen-hint-${i}`} variant="caption" color={colors.error}>
              Descongela primero
            </AppText>
          ) : null}
        </Card>
      ))}

      {pendingContacts.length > 0 ? <AppText variant="subtitle">Contactos nuevos</AppText> : null}
      {pendingContacts.map((c, i) => (
        <Card key={c.pda} testID={`pending-contact-${i}`}>
          <AppText variant="title">{c.label}</AppText>
          <AppText variant="caption" color={colors.muted}>
            {shortAddress(c.address)} · Esperando ({formatDuration(contactState(c.activeAt, now).remainingSecs)})
          </AppText>
          <View style={styles.row}>
            <BigButton
              testID={`activate-contact-button-${i}`}
              label="Activar ya"
              icon="flash"
              size="md"
              style={styles.flex}
              loading={busy && acting === `c-${c.pda}`}
              disabled={busy || offline}
              onPress={() => act(`c-${c.pda}`, () => activateContact(deps, { vault, contact: c }), `${c.label} ya está activo.`)}
            />
            <BigButton testID={`cancel-contact-button-${i}`} label="Cancelar" size="md" variant="outline" style={styles.flex} disabled={busy || offline} onPress={() => setDanger({ kind: "cancel", contact: c })} />
          </View>
        </Card>
      ))}

      <ConfirmSheet
        testID="pending-danger-sheet"
        visible={!!danger}
        title={danger?.kind === "reject" ? "¿Rechazar la solicitud?" : `¿Cancelar a ${danger?.kind === "cancel" ? danger.contact.label : ""}?`}
        message={danger?.kind === "reject" ? `${vault.name} verá que no la aprobaste.` : "Se quita de sus contactos y no podrá recibir pagos."}
        confirmLabel={danger?.kind === "reject" ? "Rechazar" : "Cancelar contacto"}
        cancelLabel="Volver"
        danger
        busy={busy}
        onCancel={() => setDanger(null)}
        onConfirm={async () => {
          if (danger?.kind === "reject") await run(() => rejectRequest(deps, { vault, request: danger.request }), "Rechazaste la solicitud.");
          if (danger?.kind === "cancel") await run(() => cancelContact(deps, { vault, contact: danger.contact }), "Cancelaste el contacto.");
          setDanger(null);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.sm, marginTop: space.xs },
  flex: { flex: 1 },
});
