import { useRouter } from "expo-router";
import React, { useState } from "react";

import { addTrustedContact } from "@/src/application/usecases/addTrustedContact";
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
import { useContacts, useGuardianDeps } from "@/src/presentation/hooks/queries";
import { useGuardianVault } from "@/src/presentation/hooks/roles";
import { useAction } from "@/src/presentation/hooks/useAction";
import { useTheme } from "@/src/theme";

// H16: same form as H10; active immediately.
export default function NewTrustedContact() {
  const { colors } = useTheme();
  const router = useRouter();
  const { vault, offline } = useGuardianVault();
  const contactsQ = useContacts(vault?.address);
  const deps = useGuardianDeps();
  const { busy, run } = useAction("guardian");
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!vault) return <Loading testID="new-trusted-loading" />;

  const save = async () => {
    try {
      validateNewContact(vault, label, address, contactsQ.data ?? [], "guardian");
    } catch (e) {
      return setError(translateError(e, "guardian"));
    }
    setError(null);
    const sig = await run(() => addTrustedContact(deps, { vault, label: label.trim(), address }), `${label.trim()} ya está activo.`);
    if (sig) router.back();
  };

  return (
    <Screen
      testID="new-trusted-contact-screen"
      header={<ScreenHeader title="Contacto de confianza" />}
      footer={<BigButton testID="save-trusted-contact-button" label="Guardar" icon="shield-checkmark" loading={busy} disabled={!label.trim() || !address || offline} onPress={save} />}
    >
      <Field testID="trusted-name-input" label="Nombre" placeholder="Ej. Doctor" value={label} onChangeText={(t) => { setLabel(t); setError(null); }} maxLength={MAX_LABEL_BYTES} big={false} />
      <AddressInput testID="trusted-address" label="Dirección Solana" big={false} value={address} onChange={(v) => { setAddress(v); setError(null); }} />
      {error ? (
        <AppText testID="new-trusted-error" variant="label" color={colors.error}>
          {error}
        </AppText>
      ) : null}
      <Banner kind="success" small testID="trusted-info-banner" text={`Queda activo al instante. Solo ${vault.name} puede pagarle.`} />
    </Screen>
  );
}
