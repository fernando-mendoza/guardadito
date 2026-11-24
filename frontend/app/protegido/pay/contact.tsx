import { useRouter } from "expo-router";
import React, { useState } from "react";
import { StyleSheet } from "react-native";

import type { ContactState } from "@/src/application/ports";
import { payContact } from "@/src/application/usecases/payContact";
import { contactState, formatDuration } from "@/src/domain/contact";
import { remainingToday } from "@/src/domain/dailyBudget";
import { isFrozen } from "@/src/domain/freeze";
import { formatUsd, parseAmount } from "@/src/domain/money";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card, EmptyState, ListRow, Loading } from "@/src/presentation/components/Card";
import { AmountDisplay, NumPad } from "@/src/presentation/components/NumPad";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { SCAM_WARNING } from "@/src/presentation/format";
import { useContacts, useNow, useProtegidoDeps } from "@/src/presentation/hooks/queries";
import { useProtegidoVault } from "@/src/presentation/hooks/roles";
import { useAction } from "@/src/presentation/hooks/useAction";
import { useTheme } from "@/src/theme";

// H9-CA2: only active contacts can be paid; pending ones are greyed out.
export default function PayContact() {
  const { colors } = useTheme();
  const router = useRouter();
  const { vault, offline } = useProtegidoVault();
  const contactsQ = useContacts(vault?.address);
  const now = useNow();
  const deps = useProtegidoDeps();
  const { busy, run } = useAction("protegido");
  const [contact, setContact] = useState<ContactState | null>(null);
  const [value, setValue] = useState("");

  if (!vault || contactsQ.isLoading) return <Loading testID="pay-contact-loading" />;
  const contacts = contactsQ.data ?? [];
  const remaining = remainingToday(vault, now);
  const frozen = isFrozen(now, vault.frozenUntil);

  if (!contact) {
    return (
      <Screen testID="pay-contact-screen" header={<ScreenHeader title="A un contacto" />} onRefresh={() => contactsQ.refetch()} refreshing={contactsQ.isRefetching}>
        {frozen ? <Banner kind="danger" testID="frozen-banner" text="Tu guardadito está en pausa. Por ahora no puedes pagar desde aquí." /> : null}
        <AppText variant="title">¿A quién le pagas?</AppText>
        {contacts.length === 0 ? (
          <>
            <EmptyState testID="pay-contacts-empty" icon="people-outline" title="Aún no tienes contactos" text="Agrega a quien le pagas seguido, como la farmacia o la renta." />
            <BigButton testID="pay-add-contact-button" label="Agregar contacto" icon="person-add" variant="outline" onPress={() => router.push("/protegido/contacts/new")} />
          </>
        ) : (
          <Card testID="pay-contacts-list">
            {contacts.map((c, i) => {
              const st = contactState(c.activeAt, now);
              return (
                <ListRow
                  key={c.pda}
                  testID={`pay-contact-item-${i}`}
                  icon={st.active ? "person" : "hourglass-outline"}
                  iconBg={st.active ? undefined : colors.surfaceTertiary}
                  iconColor={st.active ? undefined : colors.muted}
                  title={c.label}
                  subtitle={st.active ? "Disponible" : `Disponible en ${formatDuration(st.remainingSecs)}`}
                  disabled={!st.active || frozen}
                  onPress={() => setContact(c)}
                />
              );
            })}
          </Card>
        )}
      </Screen>
    );
  }

  const parsed = parseAmount(value);
  const amount = parsed.ok ? parsed.value : 0n;
  const tooMuch = amount > remaining;
  const tooMuchVault = amount > vault.balance;

  const pay = async () => {
    const sig = await run(() => payContact(deps, { vault, contact, amount }));
    if (sig) router.replace({ pathname: "/protegido/success", params: { kind: "pay", amount: amount.toString(), to: contact.label } });
  };

  return (
    <Screen
      testID="pay-contact-amount-screen"
      header={<ScreenHeader title={`Pagar a ${contact.label}`} onBack={() => setContact(null)} />}
      footer={
        <>
          <Banner kind="warning" small testID="scam-warning-banner" text={SCAM_WARNING} />
          <BigButton
            testID="pay-contact-confirm-button"
            label={`Pagar ${formatUsd(amount)}`}
            icon="finger-print"
            loading={busy}
            disabled={amount <= 0n || tooMuch || tooMuchVault || frozen || offline}
            onPress={pay}
          />
        </>
      }
    >
      <AmountDisplay testID="pay-contact-amount-text" value={value} caption={`Hoy puedes pagar hasta ${formatUsd(remaining)}`} />
      {tooMuch || tooMuchVault ? (
        <AppText testID="pay-contact-too-much-text" variant="bodyStrong" color={colors.error} style={styles.center}>
          {tooMuchVault ? "No hay suficiente guardado." : "Eso pasa de lo que puedes pagar hoy. Pide más a tu hijo/a."}
        </AppText>
      ) : null}
      <NumPad value={value} onChange={setValue} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: "center" },
});
