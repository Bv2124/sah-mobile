import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from "react-native";
import { MIN_TOUCH, colors, fontSize, radius, spacing } from "@/constants/theme";
import { Text } from "./Text";

type Variant = "primary" | "secondary" | "danger" | "ghost";

interface ButtonProps extends Omit<PressableProps, "children"> {
  label: string;
  variant?: Variant;
  loading?: boolean;
}

const palette: Record<Variant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.teal, fg: colors.white, border: colors.teal },
  secondary: { bg: colors.white, fg: colors.ink, border: colors.teal },
  danger: { bg: colors.heart, fg: colors.white, border: colors.heart },
  ghost: { bg: "transparent", fg: colors.teal, border: "transparent" },
};

export function Button({ label, variant = "primary", loading = false, disabled, style, ...props }: ButtonProps) {
  const inactive = disabled || loading;
  // Disabled buttons use solid, readable colours instead of fading (ink on light sage is 4.97:1).
  const off = !!disabled && !loading;
  const p = off
    ? variant === "ghost"
      ? { ...palette.ghost, fg: colors.textMuted }
      : { bg: colors.lightSage, fg: colors.ink, border: colors.lightSage }
    : palette[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: loading }}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: p.bg, borderColor: p.border, opacity: loading ? 0.55 : pressed ? 0.85 : 1 },
        typeof style === "function" ? undefined : style,
      ]}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={p.fg} accessibilityLabel="Please wait" />
      ) : (
        <Text style={{ color: p.fg, fontSize: fontSize.body, fontWeight: "600" }}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
