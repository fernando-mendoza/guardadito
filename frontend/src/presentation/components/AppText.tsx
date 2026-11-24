import React from "react";
import { Text, type TextProps, type TextStyle } from "react-native";

import { fonts, typeScale, useTheme } from "@/src/theme";

export type TextVariant = "display" | "amount" | "title" | "subtitle" | "body" | "bodyStrong" | "label" | "caption" | "small";

const VARIANTS: Record<TextVariant, TextStyle> = {
  display: { fontFamily: fonts.extrabold, fontSize: typeScale.xxl, lineHeight: 48 },
  amount: { fontFamily: fonts.bold, fontSize: typeScale.xl, lineHeight: 40 },
  title: { fontFamily: fonts.bold, fontSize: typeScale.lg, lineHeight: 32 },
  subtitle: { fontFamily: fonts.semibold, fontSize: typeScale.base, lineHeight: 28 },
  body: { fontFamily: fonts.regular, fontSize: typeScale.base, lineHeight: 28 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: typeScale.base, lineHeight: 28 },
  label: { fontFamily: fonts.semibold, fontSize: typeScale.sm, lineHeight: 22 },
  caption: { fontFamily: fonts.regular, fontSize: typeScale.sm, lineHeight: 22 },
  small: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
};

export function AppText({
  variant = "body",
  color,
  style,
  ...rest
}: TextProps & { variant?: TextVariant; color?: string }) {
  const { colors } = useTheme();
  return <Text {...rest} style={[{ color: color ?? colors.onSurface }, VARIANTS[variant], style]} />;
}
