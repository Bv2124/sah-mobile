import { useEffect } from "react";
import { AccessibilityInfo, Platform, Text as RNText, type TextProps as RNTextProps } from "react-native";
import { colors, fontSize, fonts } from "@/constants/theme";

export type TextVariant = "display" | "heading" | "title" | "body" | "label" | "small" | "error";

const variants: Record<TextVariant, object> = {
  display: { fontSize: fontSize.display, fontFamily: fonts.serifBold, color: colors.ink },
  heading: { fontSize: fontSize.heading, fontFamily: fonts.serifBold, color: colors.ink },
  title: { fontSize: fontSize.title, fontFamily: fonts.serifSemiBold, color: colors.ink },
  body: { fontSize: fontSize.body, color: colors.text },
  label: { fontSize: fontSize.small, fontWeight: "600", color: colors.ink },
  small: { fontSize: fontSize.small, color: colors.textMuted },
  error: { fontSize: fontSize.small, color: colors.errorText },
};

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
}

export function Text({ variant = "body", style, ...props }: TextProps) {
  // Error text is announced when it appears: Android through the live region, iOS (no live regions) out loud.
  const spoken = variant === "error" && typeof props.children === "string" ? props.children : "";
  useEffect(() => {
    if (Platform.OS === "ios" && spoken) AccessibilityInfo.announceForAccessibilityWithOptions(spoken, { queue: true });
  }, [spoken]);
  return (
    <RNText
      accessibilityRole={variant === "display" || variant === "heading" ? "header" : variant === "error" ? "alert" : undefined}
      accessibilityLiveRegion={variant === "error" ? "polite" : undefined}
      style={[variants[variant], style]}
      {...props}
    />
  );
}
