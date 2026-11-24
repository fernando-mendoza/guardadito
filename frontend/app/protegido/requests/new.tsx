import { useRouter } from "expo-router";
import React, { useState } from "react";
import { StyleSheet } from "react-native";

import type { ContactState } from "@/src/application/ports";
import { createRequest } from "@/src/application/usecases/createRequest";
import { contactState } from "@/src/domain/contact";
import { formatUsd, parseAmount } from "@/src/domain/money";
import { AppText } from "@/src/presentation/components/AppText";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Card, ListRow, Loading } from "@/src/presentation/components/Card";
import { AmountDisplay, NumPad } from "@/src/presentation/components/NumPad";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { useContacts, useNow, useProtegidoDeps } from "@/src/presentation/hooks/queries";
import { useProtegidoVault } from "@/src/presentation/hooks/roles";
import { useAction } from "@/src/presentation/hooks/useAction";
import { useTheme } from "@/src/theme";

// H11: amount, then destination (her monedero or an active contact).
export default function NewRequest() {
  const { colors } = useTheme();
  const router = useRouter();
  const { vault, offline } = useProtegidoVault();
  const contacts = useContacts(vault?.address).data ?? [];
  const now = useNow();
  const deps = useProtegidoDeps();
  const { busy, run } = useAction("protegido");
  const [step, setStep] = useState<"amount" | "destination">("amount");
  const [value, setValue] = useState("");
  const [dest, setDest] = useState<ContactState | "monedero">("monedero");

  if (!vault) return <Loading testID="new-request-loading" />;
  const parsed = parseAmount(value);
  const amount = parsed.ok ? parsed.value : 0n;

  if (step === "amount") {
    return (
      <Screen
        testID="new-request-screen"
        header={<ScreenHeader title="Pedir más" />}
        footer={<BigButton testID="request-next-button" label="Siguiente" icon="arrow-forward" disabled={amount <= 0n} onPress={() => setStep("destination")} />}
      >
        <AppText variant="title" style={styles.center}>
          ¿Cuánto necesitas?
        </AppText>
        <AmountDisplay testID="request-amount-text" value={value} caption="Tu hijo/a tiene que aprobarlo." />
        <NumPad value={value} onChange={setValue} />
      </Screen>
    );
  }

  const active = contacts.filter((c) => contactState(c.activeAt, now).active);
  const destLabel = dest === "monedero" ? "tu monedero" : dest.label;

  const send = async () => {
    const sig = await run(() => createRequest(deps, { vault, amount, contact: dest === "monedero" ? null : dest }));
    if (sig) router.replace({ pathname: "/protegido/success", params: { kind: "request", amount: amount.toString(), to: destLabel } });
  };

  return (
    <Screen
      testID="new-request-destination-screen"
      header={<ScreenHeader title={`Pedir ${formatUsd(amount)}`} onBack={() => setStep("amount")} />}
      footer={<BigButton testID="send-request-button" label="Enviar solicitud" icon="finger-print" loading={busy} disabled={offline} onPress={send} />}
    >
      <AppText variant="title">¿A dónde va el dinero?</AppText>
      <Card testID="request-destinations">
        <ListRow
          testID="request-dest-monedero"
          icon={dest === "monedero" ? "radio-button-on" : "radio-button-off"}
          title="A mi monedero"
          subtitle="Para que lo uses tú"
          onPress={() => setDest("monedero")}
        />
        {active.map((c, i) => (
          <ListRow
            key={c.pda}
            testID={`request-dest-contact-${i}`}
            icon={dest !== "monedero" && dest.pda === c.pda ? "radio-button-on" : "radio-button-off"}
            title={c.label}
            subtitle="Contacto"
            onPress={() => setDest(c)}
          />
        ))}
      </Card>
      {active.length === 0 ? (
        <AppText variant="caption" color={colors.muted}>
          Solo aparecen los contactos que ya están disponibles.
        </AppText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: "center" },
});
