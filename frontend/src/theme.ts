// Design tokens for Guardadito. Light theme only.
//
// Brand colors come from the PRD.
// A plain key is a background, and its `on` partner is the text/icon color on top of it.
// Build sheets with makeStyles so colors follow the active scheme.

import { useMemo } from "react";
import { Appearance, StyleSheet, useColorScheme } from "react-native";

export type ColorScheme = "light" | "dark";

const light = {
  surface: "#FFF8EC",
  onSurface: "#1A1918",
  surfaceSecondary: "#FFFFFF",
  onSurfaceSecondary: "#1A1918",
  surfaceTertiary: "#F2EAE0",
  onSurfaceTertiary: "#2E2C2A",
  surfaceInverse: "#1A1918",
  onSurfaceInverse: "#FFF8EC",
  muted: "#66615B",

  brand: "#1F8A5B",
  onBrand: "#FFFFFF",
  brandPrimary: "#1F8A5B",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#156642",
  onBrandSecondary: "#FFFFFF",
  brandTertiary: "#D9EFE3",
  onBrandTertiary: "#156642",

  success: "#1F8A5B",
  onSuccess: "#FFFFFF",
  warning: "#E09F3E",
  onWarning: "#1A1918",
  warningSoft: "#FBEBD1",
  onWarningSoft: "#5C3B06",
  error: "#C8372D",
  onError: "#FFFFFF",
  errorSoft: "#F8DEDB",
  onErrorSoft: "#7A1C15",
  info: "#1A1918",
  onInfo: "#FFFFFF",

  border: "#E6DFD3",
  borderStrong: "#CCC1AF",
  divider: "#E6DFD3",
  scrim: "rgba(26,25,24,0.55)",
};

export type ThemeColors = typeof light;

export const defaultScheme = "light" satisfies ColorScheme;

export const themes: { light: ThemeColors; dark?: ThemeColors } = { light };

export function setColorScheme(scheme: ColorScheme | null) {
  Appearance.setColorScheme?.(scheme ?? "unspecified");
}

setColorScheme?.(themes.dark ? null : defaultScheme);

export const colors = light;

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const scheme: ColorScheme = (system === "light" || system === "dark") && themes[system] ? system : defaultScheme;
  return { scheme, colors: themes[scheme] ?? themes.light };
}

type AnyStyles = Parameters<typeof StyleSheet.create>[0];

export function makeStyles<T extends AnyStyles>(factory: (colors: ThemeColors) => T): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)) as T, [colors]);
  };
}

// Typography, spacing and radius.
export const fonts = {
  regular: "PlusJakartaSans-Regular",
  medium: "PlusJakartaSans-Medium",
  semibold: "PlusJakartaSans-SemiBold",
  bold: "PlusJakartaSans-Bold",
  extrabold: "PlusJakartaSans-ExtraBold",
};

export const typeScale = { sm: 16, base: 20, lg: 24, xl: 32, xxl: 40 };
export const space = { xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48, xxxl: 64 };
export const radius = { sm: 8, md: 16, lg: 24, pill: 999 };
