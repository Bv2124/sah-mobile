import { StyleSheet, View, type ViewProps } from "react-native";
import { colors, radius, spacing } from "@/constants/theme";

export function Card({ style, ...props }: ViewProps) {
  return <View style={[styles.card, style]} {...props} />;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lightSage,
    padding: spacing.lg,
    gap: spacing.sm,
  },
});
