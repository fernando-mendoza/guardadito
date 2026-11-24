import Ionicons from "@react-native-vector-icons/ionicons";
import { useRouter } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppText } from "@/src/presentation/components/AppText";
import { Screen } from "@/src/presentation/components/Screen";
import { ScreenHeader } from "@/src/presentation/components/ScreenHeader";
import { radius, space, useTheme } from "@/src/theme";

// H9-CA1: two ways to pay.
export default function PayChoice() {
  const router = useRouter();
  return (
    <Screen testID="pay-choice-screen" header={<ScreenHeader title="Pagar" />}>
      <AppText variant="title">¿Cómo quieres pagar?</AppText>
      <Option
        testID="pay-option-contact"
        icon="people"
        title="A un contacto"
        text="Sale de tu guardadito y cuenta para lo de hoy."
        onPress={() => router.push("/protegido/pay/contact")}
      />
      <Option
        testID="pay-option-monedero"
        icon="wallet"
        title="Desde mi monedero"
        text="Sale de lo que ya tienes en tu monedero."
        onPress={() => router.push("/protegido/pay/monedero")}
      />
    </Screen>
  );
}

function Option({ icon, title, text, onPress, testID }: { icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; text: string; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.card, { backgroundColor: pressed ? colors.brandTertiary : colors.surfaceSecondary, borderColor: colors.border }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.brandTertiary }]}>
        <Ionicons name={icon} size={34} color={colors.brandSecondary} />
      </View>
      <View style={styles.text}>
        <AppText variant="title">{title}</AppText>
        <AppText variant="body" color={colors.muted}>
          {text}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={26} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, minHeight: 120 },
  icon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, gap: 4 },
});
