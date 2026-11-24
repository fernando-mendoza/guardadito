import React from "react";

import { Card, EmptyState, Loading } from "@/src/presentation/components/Card";
import { HistoryRow } from "@/src/presentation/components/HistoryRow";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useContacts, useHistory, useNow, useRequests } from "@/src/presentation/hooks/queries";
import { historyContext, useProtegidoVault } from "@/src/presentation/hooks/roles";
import { useSession } from "@/src/presentation/hooks/session";

// H12: newest first, simple text and relative date.
export default function ProtegidoHistory() {
  const { vault } = useProtegidoVault();
  const historyQ = useHistory(vault?.address);
  const contacts = useContacts(vault?.address).data ?? [];
  const requests = useRequests(vault?.address).data ?? [];
  const name = useSession((s) => s.protegidoName);
  const now = useNow(30_000);

  if (!vault || historyQ.isLoading) return <Loading testID="history-loading" />;
  const events = historyQ.data ?? [];
  const ctx = historyContext(vault, contacts, requests, vault.name || name);

  return (
    <Screen testID="protegido-history-screen" header={<ScreenHeader title="Historial" />} onRefresh={() => historyQ.refetch()} refreshing={historyQ.isRefetching}>
      {events.length === 0 ? (
        <EmptyState testID="history-empty" icon="time-outline" title="Todavía no hay movimientos" />
      ) : (
        <Card testID="history-list">
          {events.map((ev, i) => (
            <HistoryRow key={`${ev.signature}-${i}`} ev={ev} role="protegido" ctx={ctx} now={now} index={i} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
