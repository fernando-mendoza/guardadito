import { useRouter } from "expo-router";
import React, { useState } from "react";

import { addContact } from "@/src/application/usecases/addContact";
import { validateNewContact } from "@/src/application/usecases/validateContact";
import { MAX_LABEL_BYTES } from "@/src/domain/contact";
import { translateError } from "@/src/domain/errors";
import { AddressInput } from "@/src/presentation/components/AddressInput";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { BigButton } from "@/src/presentation/components/BigButton";
import { Loading } from "@/src/presentation/components/Card";
import { Field } from "@/src/presentation/components/Field";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { durationLabel } from "@/src/presentation/format";
import { useContacts, useProtegidoDeps } from "@/src/presentation/hooks/queries";
import { useProtegidoVault } from "@/src/presentation/hooks/roles";
import { useAction } from "@/src/presentation/hooks/useAction";
import { useTheme } from "@/src/theme";

// H10: name + address; it stays "En espera" for hold_secs.
export default function NewContact() {
  const { colors } = useTheme();
  const router = useRouter();
  const { vault, offline } = useProtegidoVault();
  const contactsQ = useContacts(vault?.address);
  const deps = useProtegidoDeps();
  const { busy, run } = useAction("protegido");
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!vault) return <Loading testID="new-contact-loading" />;

  const save = async () => {
    try {
      validateNewContact(vault, label, address, contactsQ.data ?? [], "protegido");
    } catch (e) {
      return setError(translateError(e, "protegido"));
    }
    setError(null);
    const sig = await run(() => addContact(deps, { vault, label: label.trim(), address }), `${label.trim()} queda en espera. Tu hijo/a ya lo puede ver.`);
    if (sig) router.back();
  };

  return (
    <Screen
      testID="new-contact-screen"
      header={<ScreenHeader title="Nuevo contacto" />}
      footer={<BigButton testID="save-contact-button" label="Guardar contacto" icon="finger-print" loading={busy} disabled={!label.trim() || !address || offline} onPress={save} />}
    >
      <Field testID="contact-name-input" label="Nombre" placeholder="Ej. Farmacia" value={label} onChangeText={(t) => { setLabel(t); setError(null); }} maxLength={MAX_LABEL_BYTES} autoCapitalize="words" />
      <AddressInput testID="contact-address" label="Dirección" value={address} onChange={(v) => { setAddress(v); setError(null); }} />
      {error ? (
        <AppText testID="new-contact-error" variant="bodyStrong" color={colors.error}>
          {error}
        </AppText>
      ) : null}
      <Banner kind="info" small testID="hold-info-banner" text={`Por tu seguridad, podrás pagarle en ${durationLabel(vault.holdSecs)}, o antes si tu hijo/a lo activa.`} />
    </Screen>
  );
}
