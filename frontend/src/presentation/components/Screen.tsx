import React from "react";
import { Platform, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { space, useTheme } from "@/src/theme";

// Screen shell: optional header, keyboard-aware scroll body and a sticky footer.
export function Screen({
  header,
  footer,
  children,
  onRefresh,
  refreshing = false,
  testID,
  scroll = true,
  tabBar = false,
}: {
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  testID: string;
  scroll?: boolean;
  tabBar?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = tabBar ? space.md : insets.bottom + space.md;
  const refresh = onRefresh ? (
    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandPrimary} colors={[colors.brandPrimary]} />
  ) : undefined;
  const contentStyle = [styles.content, { paddingBottom: footer ? space.lg : bottomPad + space.lg }];
  const Scroller = Platform.OS === "web" ? ScrollView : KeyboardAwareScrollView;

  return (
    <View testID={testID} style={[styles.root, { backgroundColor: colors.surface }]}>
      {header}
      {scroll ? (
        <Scroller
          style={styles.flex}
          contentContainerStyle={contentStyle}
          keyboardShouldPersistTaps="handled"
          refreshControl={refresh}
          bottomOffset={space.lg}
        >
          {children}
        </Scroller>
      ) : (
        <View style={[styles.flex, contentStyle]}>{children}</View>
      )}
      {footer ? (
        <View style={[styles.footer, { paddingBottom: bottomPad, backgroundColor: colors.surface, borderTopColor: colors.divider }]}>{footer}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.lg },
  footer: { paddingHorizontal: space.lg, paddingTop: space.md, gap: space.sm, borderTopWidth: StyleSheet.hairlineWidth },
});
