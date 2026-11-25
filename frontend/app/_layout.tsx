import "@/src/polyfills";

import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState, LogBox, Platform, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorBoundary } from "@/src/components/error-boundary";
import { ToastProvider } from "@/src/presentation/components/Toast";
import { useSession } from "@/src/presentation/hooks/session";
import { queryClient } from "@/src/query-client";
import { colors, fonts } from "@/src/theme";

// The RPC websocket drops often on the public endpoint and @solana/web3.js reports each drop with
// console.error. Polling covers it (docs/rpc.md), so keep the red box off the screen in development.
// The line still reaches the dev server console.
LogBox.ignoreLogs(["ws error"]);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [fonts.regular]: require("../assets/fonts/PlusJakartaSans-Regular.ttf"),
    [fonts.medium]: require("../assets/fonts/PlusJakartaSans-Medium.ttf"),
    [fonts.semibold]: require("../assets/fonts/PlusJakartaSans-SemiBold.ttf"),
    [fonts.bold]: require("../assets/fonts/PlusJakartaSans-Bold.ttf"),
    [fonts.extrabold]: require("../assets/fonts/PlusJakartaSans-ExtraBold.ttf"),
  });
  const hydrated = useSession((s) => s.hydrated);

  useEffect(() => {
    useSession.getState().hydrate();
  }, []);

  // TDD §6.10: polling pauses while the app is in the background.
  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = AppState.addEventListener("change", (s) => focusManager.setFocused(s === "active"));
    return () => sub.remove();
  }, []);

  const ready = (fontsLoaded || !!fontError) && hydrated;

  // One app level ErrorBoundary; a render crash shows a reload screen
  // instead of a blank app. GestureHandlerRootView must wrap the whole tree
  // or any gesture/swipe/drawer screen crashes in Expo Go.
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ErrorBoundary>
          <QueryClientProvider client={queryClient}>
            <KeyboardProvider>
              <ToastProvider>
                <StatusBar style="dark" />
                {ready ? (
                  <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }} />
                ) : (
                  <View style={[styles.root, { backgroundColor: colors.surface }]} />
                )}
              </ToastProvider>
            </KeyboardProvider>
          </QueryClientProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
