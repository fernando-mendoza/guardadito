import Ionicons from "@react-native-vector-icons/ionicons";
import { Redirect, useRouter } from "expo-router";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { config } from "@/src/infrastructure/config";
import { AppText } from "@/src/presentation/components/AppText";
import { Banner } from "@/src/presentation/components/Banner";
import { useSession, type Role } from "@/src/presentation/hooks/session";
import { radius, space, useTheme } from "@/src/theme";

// H1: choose a role; afterwards the app opens straight into it.
export default function RoleSelect() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const role = useSession((s) => s.role);
  const update = useSession((s) => s.update);

  if (role === "protegido") return <Redirect href="/protegido" />;
  if (role === "guardian") return <Redirect href="/guardian" />;

  const choose = async (r: Role) => {
    await update({ role: r });
    router.replace(r === "protegido" ? "/protegido" : "/guardian");
  };

  return (
    <View testID="role-select-screen" style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.lg }]}>
      <View style={styles.brand}>
        <View style={[styles.logo, { backgroundColor: colors.brandPrimary }]}>
          <Ionicons name="wallet" size={44} color={colors.onBrandPrimary} />
          <View style={[styles.shield, { backgroundColor: colors.brandSecondary, borderColor: colors.surface }]}>
            <Ionicons name="shield-checkmark" size={20} color={colors.onBrandSecondary} />
          </View>
        </View>
        <AppText variant="display" accessibilityRole="header">
          Guardadito
        </AppText>
        <AppText variant="body" color={colors.muted} style={styles.center}>
          El dinero de la familia, cuidado entre todos.
        </AppText>
      </View>

      {config.error ? <Banner kind="error" testID="config-error-banner" text={`Configuración incompleta. ${config.error}`} /> : null}

      <AppText variant="subtitle" style={styles.center}>
        ¿Quién eres?
      </AppText>
      <RoleCard
        testID="role-guardian-button"
        icon="paper-plane"
        title="Soy el que manda el dinero"
        text="Hijo o hija: cuidas el guardadito y apruebas lo que se pide."
        onPress={() => choose("guardian")}
      />
      <RoleCard
        testID="role-protegido-button"
        icon="heart"
        title="Soy el que lo recibe"
        text="Mamá o papá: usas tu dinero con tranquilidad."
        onPress={() => choose("protegido")}
      />
    </View>
  );
}

function RoleCard({ icon, title, text, onPress, testID }: { icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; text: string; onPress: () => void; testID: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: pressed ? colors.brandTertiary : colors.surfaceSecondary, borderColor: colors.border, shadowColor: colors.onSurface },
      ]}
    >
      <View style={[styles.cardIcon, { backgroundColor: colors.brandTertiary }]}>
        <Ionicons name={icon} size={34} color={colors.brandSecondary} />
      </View>
      <View style={styles.cardText}>
        <AppText variant="title">{title}</AppText>
        <AppText variant="caption" color={colors.muted}>
          {text}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={26} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: space.lg, gap: space.lg },
  brand: { alignItems: "center", gap: space.sm, marginBottom: space.md },
  logo: { width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center" },
  shield: { position: "absolute", right: -2, bottom: -2, width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", borderWidth: 3 },
  center: { textAlign: "center" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    minHeight: 128,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cardIcon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  cardText: { flex: 1, gap: 4 },
});
