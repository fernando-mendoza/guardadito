import { useRouter } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

import type { ContactState } from "@/src/application/ports";
import { cancelContact } from "@/src/application/usecases/cancelContact";
import { shortAddress } from "@/src/domain/address";
import { contactState, formatDuration } from "@/src/domain/contact";
import { AppText } from "@/src/presentation/components/AppText";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card, EmptyState, Loading } from "@/src/presentation/components/Card";
import { ConfirmSheet } from "@/src/presentation/components/ConfirmSheet";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useContacts, useGuardianDeps, useNow } from "@/src/presentation/hooks/queries";
import { useGuardianVault } from "@/src/presentation/hooks/roles";
import { useAction } from "@/src/presentation/hooks/useAction";
import { radius, space, useTheme } from "@/src/theme";

// H16: every contact of the vault + add a trusted one.
export default function GuardianContacts() {
  const { colors } = useTheme();
  const router = useRouter();
  const { vault, offline } = useGuardianVault();
  const contactsQ = useContacts(vault?.address);
  const now = useNow();
  const deps = useGuardianDeps();
  const { busy, run } = useAction("guardian");
  const [toCancel, setToCancel] = useState<ContactState | null>(null);

  if (!vault) {
    return (
      <Screen testID="guardian-contacts-screen" tabBar header={<ScreenHeader title="Contactos" back={false} />}>
        <EmptyState testID="contacts-no-vault" icon="qr-code-outline" title="Aún no hay bóveda" />
      </Screen>
    );
  }
  if (contactsQ.isLoading) return <Loading testID="contacts-loading" />;
  const contacts = contactsQ.data ?? [];

  return (
    <Screen
      testID="guardian-contacts-screen"
      tabBar
      header={<ScreenHeader title="Contactos" back={false} />}
      onRefresh={() => contactsQ.refetch()}
      refreshing={contactsQ.isRefetching}
      footer={<BigButton testID="add-trusted-contact-button" label="Agregar de confianza" icon="shield-checkmark" disabled={offline} onPress={() => router.push("/guardian/new-contact")} />}
    >
      {contacts.length === 0 ? (
        <EmptyState testID="guardian-contacts-empty" icon="people-outline" title={`${vault.name} aún no tiene contactos`} text="Un contacto de confianza (el doctor, la renta) queda activo al instante." />
      ) : (
        contacts.map((c, i) => {
          const st = contactState(c.activeAt, now);
          return (
            <Card key={c.pda} testID={`guardian-contact-${i}`}>
              <View style={styles.row}>
                <AppText variant="subtitle" style={styles.flex}>
                  {c.label}
                </AppText>
                <View style={[styles.badge, { backgroundColor: st.active ? colors.brandTertiary : colors.warningSoft }]}>
                  <AppText variant="small" color={st.active ? colors.onBrandTertiary : colors.onWarningSoft}>
                    {st.active ? (c.addedBy === "guardian" ? "De confianza" : "Activo") : `Esperando (${formatDuration(st.remainingSecs)})`}
                  </AppText>
                </View>
              </View>
              <AppText variant="caption" color={colors.muted}>
                {shortAddress(c.address)} · {c.addedBy === "guardian" ? "Lo agregaste tú" : `Lo agregó ${vault.name}`}
              </AppText>
              <BigButton testID={`remove-contact-button-${i}`} label="Quitar" icon="trash-outline" variant="ghost" size="md" disabled={busy || offline} onPress={() => setToCancel(c)} />
            </Card>
          );
        })
      )}
      <ConfirmSheet
        testID="remove-contact-sheet"
        visible={!!toCancel}
        title={`¿Quitar a ${toCancel?.label ?? ""}?`}
        message="Ya no podrá recibir pagos de la bóveda."
        confirmLabel="Quitar"
        danger
        busy={busy}
        onCancel={() => setToCancel(null)}
        onConfirm={async () => {
          if (toCancel) await run(() => cancelContact(deps, { vault, contact: toCancel }), "Contacto quitado.");
          setToCancel(null);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  flex: { flex: 1 },
  badge: { paddingHorizontal: space.sm, paddingVertical: 4, borderRadius: radius.pill },
});
