import { Stack } from "expo-router";
import React from "react";

import { MonederoProvider } from "@/src/infrastructure/pollar/monedero";
import { colors } from "@/src/theme";

// Pollar wraps ONLY the protegido tree (TDD §5.1). Simple stack, no tabs.
export default function ProtegidoLayout() {
  return (
    <MonederoProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }} />
    </MonederoProvider>
  );
}
