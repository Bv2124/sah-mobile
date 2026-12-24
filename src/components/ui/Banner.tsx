import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps, ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { colors, radius, spacing, tones } from "@/constants/theme";
import { Text } from "./Text";

export type BannerTone = keyof typeof tones;

const ICONS: Record<BannerTone, ComponentProps<typeof Ionicons>["name"]> = {
  success: "checkmark-circle",
  info: "information-circle",
  warning: "warning",
  error: "alert-circle",
};

/** The word a screen reader hears before the message, so the tone is never colour alone. */
const SPOKEN: Record<BannerTone, string> = { success: "Done", info: "Note", warning: "Warning", error: "Problem" };

interface BannerProps {
  tone: BannerTone;
  children: ReactNode;
  /** A button-like line under the message (for example "Try again"). */
  action?: ReactNode;
}

/** A short message in a soft tone, with an icon. Errors and warnings are announced as soon as they appear. */
export function Banner({ tone, children, action }: BannerProps) {
  const t = tones[tone];
  const alert = tone === "error" || tone === "warning";
  return (
    <View
      accessible={typeof children === "string" && !action}
      accessibilityRole={alert ? "alert" : undefined}
      accessibilityLabel={typeof children === "string" ? `${SPOKEN[tone]}: ${children}` : undefined}
      accessibilityLiveRegion={alert ? "assertive" : "polite"}
      style={[styles.box, { backgroundColor: t.bg, borderColor: t.border }]}
    >
      <Ionicons name={ICONS[tone]} size={22} color={t.icon} style={styles.icon} accessibilityElementsHidden importantForAccessibility="no" />
      <View style={styles.body}>
        {typeof children === "string" ? <Text variant="body" style={styles.text}>{children}</Text> : children}
        {action}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: "flex-start",
  },
  icon: { marginTop: 1 },
  body: { flex: 1, gap: spacing.sm },
  text: { color: colors.ink },
});
