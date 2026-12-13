import { ActivityIndicator, StyleSheet, View } from "react-native";
import { colors, spacing } from "@/constants/theme";
import { Text } from "./Text";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <View style={styles.wrap} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator size="large" color={colors.teal} />
      <Text variant="small">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, padding: spacing.xl, backgroundColor: colors.paper },
});
