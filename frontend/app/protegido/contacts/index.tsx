import { useRouter } from "expo-router";
import React from "react";

import { contactState, formatDuration } from "@/src/domain/contact";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card, EmptyState, ListRow, Loading } from "@/src/presentation/components/Card";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useContacts, useNow } from "@/src/presentation/hooks/queries";
import { useProtegidoVault } from "@/src/presentation/hooks/roles";
import { useTheme } from "@/src/theme";

// H10: her contacts, with a countdown for the ones still waiting.
export default function ProtegidoContacts() {
  const { colors } = useTheme();
  const router = useRouter();
  const { vault, offline } = useProtegidoVault();
  const contactsQ = useContacts(vault?.address);
  const now = useNow();

  if (!vault || contactsQ.isLoading) return <Loading testID="contacts-loading" />;
  const contacts = contactsQ.data ?? [];

  return (
    <Screen
      testID="protegido-contacts-screen"
      header={<ScreenHeader title="Contactos" />}
      onRefresh={() => contactsQ.refetch()}
      refreshing={contactsQ.isRefetching}
      footer={<BigButton testID="add-contact-button" label="Agregar contacto" icon="person-add" disabled={offline} onPress={() => router.push("/protegido/contacts/new")} />}
    >
      {contacts.length === 0 ? (
        <EmptyState testID="contacts-empty" icon="people-outline" title="Aún no tienes contactos" text="Agrega a quien le pagas seguido, como la farmacia o la renta." />
      ) : (
        <Card testID="contacts-list">
          {contacts.map((c, i) => {
            const st = contactState(c.activeAt, now);
            return (
              <ListRow
                key={c.pda}
                testID={`contact-item-${i}`}
                icon={st.active ? (c.addedBy === "guardian" ? "shield-checkmark" : "person") : "hourglass-outline"}
                iconBg={st.active ? undefined : colors.warningSoft}
                iconColor={st.active ? undefined : colors.onWarningSoft}
                title={c.label}
                subtitle={
                  st.active
                    ? c.addedBy === "guardian"
                      ? "De confianza · Disponible"
                      : "Disponible"
                    : `En espera · disponible en ${formatDuration(st.remainingSecs)}`
                }
              />
            );
          })}
        </Card>
      )}
    </Screen>
  );
}
