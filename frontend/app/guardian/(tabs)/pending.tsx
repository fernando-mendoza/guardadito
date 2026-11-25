import { useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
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
  const contactsQ = useContacts(vault?.address);
  const contacts = contactsQ.data ?? [];
  const { pendingRequests, pendingContacts } = usePendingCounts(vault);
  const now = useNow();
  const deps = useGuardianDeps();
  const { busy, run } = useAction("guardian");
  const [acting, setActing] = useState<string | null>(null);
  const [danger, setDanger] = useState<Danger>(null);
  const qc = useQueryClient();
  // What the guardian just resolved here. It stays on screen (a toast is gone in seconds) and keeps
  // the card hidden even if a slow RPC answer still lists it as pending.
  const [done, setDone] = useState<{ id: string; text: string }[]>([]);
  useFocusEffect(useCallback(() => () => setDone([]), []));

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
  // Runs the signature; on success shows the result at once instead of waiting for the next read.
  const settle = async (id: string, fn: () => Promise<string>, text: string, patch: () => void) => {
    setActing(id);
    const signature = await run(fn);
    setActing(null);
    if (signature === undefined) return;
    patch();
    setDone((d) => [{ id, text }, ...d.filter((x) => x.id !== id)].slice(0, 3));
  };
  const setRequestStatus = (pda: string, status: RequestState["status"]) =>
    qc.setQueryData<RequestState[]>(["requests", vault.address], (old) => old?.map((r) => (r.pda === pda ? { ...r, status } : r)));
  const patchContacts = (fn: (list: ContactState[]) => ContactState[]) =>
    qc.setQueryData<ContactState[]>(["contacts", vault.address], (old) => (old ? fn(old) : old));

  const resolved = new Set(done.map((d) => d.id));
  const openRequests = pendingRequests.filter((r) => !resolved.has(r.pda));
  const openContacts = pendingContacts.filter((c) => !resolved.has(c.pda));
  const empty = openRequests.length === 0 && openContacts.length === 0;

  return (
    <Screen testID="pending-screen" tabBar header={<ScreenHeader title="Pendientes" back={false} />} 
      onRefresh={() => {
        deps.reader.rescan();
        requestsQ.refetch();
        contactsQ.refetch();
      }}
      refreshing={requestsQ.isRefetching}
    >
      {offline ? <Banner kind="error" testID="offline-banner" text="Sin conexión. Reintentando…" /> : null}
      {done.map((d) => (
        <Banner key={d.id} kind="success" testID={`pending-done-${d.id}`} text={d.text} />
      ))}
      {empty ? <EmptyState testID="pending-empty" icon="checkmark-done-circle-outline" title="Todo al día" text={`No hay nada esperando tu firma en la bóveda de ${vault.name}.`} /> : null}

      {openRequests.length > 0 ? <AppText variant="subtitle">Solicitudes</AppText> : null}
      {openRequests.map((r, i) => (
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
              loading={busy && acting === r.pda}
              disabled={busy || frozen || offline}
              onPress={() =>
                settle(
                  r.pda,
                  () => approveRequest(deps, { vault, request: r }),
                  `Aprobaste ${formatUsdc(r.amount)} para ${destLabel(r.destination)}. El dinero ya salió de la bóveda.`,
                  () => setRequestStatus(r.pda, "approved"),
                )
              }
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

      {openContacts.length > 0 ? <AppText variant="subtitle">Contactos nuevos</AppText> : null}
      {openContacts.map((c, i) => (
        <Card key={c.pda} testID={`pending-contact-${i}`}>
          <AppText variant="title">{c.label}</AppText>
          <AppText variant="caption" color={colors.muted}>
            {shortAddress(c.address)} · Esperando ({formatDuration(contactState(c.activeAt, now).remainingSecs)})
          </AppText>
          <View style={styles.row}>
            <BigButton
              testID={`activate-contact-button-${i}`}
              label="Activar"
              icon="flash"
              size="md"
              style={styles.flex}
              loading={busy && acting === c.pda}
              disabled={busy || offline}
              onPress={() =>
                settle(
                  c.pda,
                  () => activateContact(deps, { vault, contact: c }),
                  `${c.label} ya está activo. ${vault.name} ya puede pagarle.`,
                  () => patchContacts((list) => list.map((x) => (x.pda === c.pda ? { ...x, activeAt: now } : x))),
                )
              }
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
          if (danger?.kind === "reject") {
            const r = danger.request;
            await settle(
              r.pda,
              () => rejectRequest(deps, { vault, request: r }),
              `Rechazaste la solicitud de ${formatUsdc(r.amount)}. No se movió dinero.`,
              () => setRequestStatus(r.pda, "rejected"),
            );
          }
          if (danger?.kind === "cancel") {
            const c = danger.contact;
            await settle(
              c.pda,
              () => cancelContact(deps, { vault, contact: c }),
              `Cancelaste a ${c.label}. No podrá recibir pagos.`,
              () => patchContacts((list) => list.filter((x) => x.pda !== c.pda)),
            );
          }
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
