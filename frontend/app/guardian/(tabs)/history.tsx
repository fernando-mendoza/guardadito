import React from "react";

import { Card, EmptyState, Loading } from "@/src/presentation/components/Card";
import { HistoryRow } from "@/src/presentation/components/HistoryRow";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useContacts, useHistory, useNow, useRequests } from "@/src/presentation/hooks/queries";
import { historyContext, useGuardianVault } from "@/src/presentation/hooks/roles";

// H19: same as H12 with guardian texts ("Mamá sacó $20").
export default function GuardianHistory() {
  const { vault } = useGuardianVault();
  const historyQ = useHistory(vault?.address);
  const contacts = useContacts(vault?.address).data ?? [];
  const requests = useRequests(vault?.address).data ?? [];
  const now = useNow(30_000);

  const header = <ScreenHeader title="Historial" back={false} />;
  if (!vault) {
    return (
      <Screen testID="guardian-history-screen" tabBar header={header}>
        <EmptyState testID="history-no-vault" icon="qr-code-outline" title="Aún no hay bóveda" />
      </Screen>
    );
  }
  if (historyQ.isLoading) return <Loading testID="history-loading" />;
  const events = historyQ.data ?? [];
  const ctx = historyContext(vault, contacts, requests, vault.name);

  return (
    <Screen testID="guardian-history-screen" tabBar header={header} onRefresh={() => historyQ.refetch()} refreshing={historyQ.isRefetching}>
      {events.length === 0 ? (
        <EmptyState testID="history-empty" icon="time-outline" title="Todavía no hay movimientos" />
      ) : (
        <Card testID="history-list">
          {events.map((ev, i) => (
            <HistoryRow key={`${ev.signature}-${i}`} ev={ev} role="guardian" ctx={ctx} now={now} index={i} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
