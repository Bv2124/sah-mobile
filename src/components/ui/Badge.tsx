import { StyleSheet, View } from "react-native";
import { colors, radius, spacing } from "@/constants/theme";
import { Text } from "./Text";

export type BadgeTone = "neutral" | "info" | "success" | "warning" | "danger";

// Background / text pairs that keep at least 4.5:1 contrast. The label always says what it means.
const tones: Record<BadgeTone, { bg: string; fg: string }> = {
  neutral: { bg: colors.lightSage, fg: colors.ink },
  info: { bg: colors.beige, fg: colors.ink },
  success: { bg: "#D5E5DA", fg: "#1F4A33" },
  warning: { bg: "#F4DFB5", fg: "#5A3D00" },
  danger: { bg: "#F6D3D6", fg: "#7A1620" },
};

export function Badge({ label, tone = "neutral" }: { label: string; tone?: BadgeTone }) {
  const t = tones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      <Text variant="label" style={{ color: t.fg }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: "flex-start", borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
});
