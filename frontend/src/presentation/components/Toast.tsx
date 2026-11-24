import Ionicons from "@react-native-vector-icons/ionicons";
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { radius, space, useTheme } from "@/src/theme";

import { AppText } from "./AppText";

type Kind = "success" | "error" | "info";
type ToastApi = { show: (message: string, kind?: Kind) => void };

const Ctx = createContext<ToastApi>({ show: () => {} });

export function useToast() {
  return useContext(Ctx);
}

// Mounted once at the root so it floats above tabs, sheets and stacks.
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ id: number; message: string; kind: Kind } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((message: string, kind: Kind = "info") => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), message, kind });
    timer.current = setTimeout(() => setToast(null), 4_500);
  }, []);
  const api = useMemo(() => ({ show }), [show]);

  const bg = toast?.kind === "error" ? colors.error : toast?.kind === "success" ? colors.brandSecondary : colors.surfaceInverse;
  const fg = toast?.kind === "error" ? colors.onError : toast?.kind === "success" ? colors.onBrandSecondary : colors.onSurfaceInverse;
  const icon = toast?.kind === "error" ? "alert-circle" : toast?.kind === "success" ? "checkmark-circle" : "information-circle";

  return (
    <Ctx.Provider value={api}>
      {children}
      {toast ? (
        <Animated.View
          key={toast.id}
          entering={FadeInUp.duration(220)}
          exiting={FadeOutUp.duration(180)}
          pointerEvents="none"
          style={[styles.wrap, { top: insets.top + space.xs }]}
        >
          <View testID={`toast-${toast.kind}`} style={[styles.toast, { backgroundColor: bg }]}>
            <Ionicons name={icon} size={24} color={fg} />
            <AppText variant="bodyStrong" color={fg} style={styles.text} testID="toast-message">
              {toast.message}
            </AppText>
          </View>
        </Animated.View>
      ) : null}
    </Ctx.Provider>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: space.md, right: space.md, zIndex: 1000, elevation: 20 },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  text: { flex: 1 },
});
