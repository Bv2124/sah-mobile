import { Pressable, StyleSheet, View, type PressableProps } from "react-native";
import { MIN_TOUCH, colors, fontSize, radius, shadow, spacing } from "@/constants/theme";
import { SahLoaderImage } from "./SahLoader";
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
        { backgroundColor: p.bg, borderColor: p.border, opacity: pressed ? 0.85 : 1 },
        variant === "primary" && !inactive ? shadow : null,
        typeof style === "function" ? undefined : style,
      ]}
      {...props}
    >
      {loading ? (
        // The S@H loader on a small white disc, so it reads on every button colour.
        <View style={styles.loader} accessibilityLabel="Please wait">
          <SahLoaderImage size={30} />
        </View>
      ) : (
        <Text style={{ color: p.fg, fontSize: fontSize.body, fontWeight: "600" }}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loader: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  base: {
    minHeight: MIN_TOUCH + 4,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
