import Ionicons from "@react-native-vector-icons/ionicons";
import { Redirect, Tabs } from "expo-router";
import React from "react";
import type { ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePendingCounts, useGuardianVault } from "@/src/presentation/hooks/roles";
import { fonts, useTheme } from "@/src/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

// Guardián: Inicio · Pendientes · Contactos · Historial (TDD §6.5).
export default function GuardianTabs() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { address, vault } = useGuardianVault();
  const { total } = usePendingCounts(vault);

  if (!address) return <Redirect href="/guardian/connect" />;

  const icon = (name: IconName, focused: IconName) =>
    function TabIcon({ color, focused: isFocused }: { color: ColorValue; focused: boolean }) {
      return <Ionicons name={isFocused ? focused : name} size={26} color={color as string} />;
    };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandSecondary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surfaceSecondary, borderTopColor: colors.border, height: 64 + insets.bottom, paddingTop: 6 },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 13 },
        tabBarBadgeStyle: { backgroundColor: colors.error, color: colors.onError, fontFamily: fonts.bold },
        sceneStyle: { backgroundColor: colors.surface },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Inicio", tabBarButtonTestID: "tab-home", tabBarIcon: icon("home-outline", "home") }} />
      <Tabs.Screen
        name="pending"
        options={{ title: "Pendientes", tabBarButtonTestID: "tab-pending", tabBarBadge: total > 0 ? total : undefined, tabBarIcon: icon("notifications-outline", "notifications") }}
      />
      <Tabs.Screen name="contacts" options={{ title: "Contactos", tabBarButtonTestID: "tab-contacts", tabBarIcon: icon("people-outline", "people") }} />
      <Tabs.Screen name="history" options={{ title: "Historial", tabBarButtonTestID: "tab-history", tabBarIcon: icon("time-outline", "time") }} />
    </Tabs>
  );
}
