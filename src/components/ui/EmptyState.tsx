import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { colors, spacing } from "@/constants/theme";
import { Button } from "./Button";
import { Text } from "./Text";

interface EmptyStateProps {
  title: string;
  message?: string;
  icon?: ComponentProps<typeof Ionicons>["name"];
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ title, message, icon = "leaf-outline", actionLabel, onAction }: EmptyStateProps) {
  return (
    <View style={styles.wrap} accessibilityRole="summary">
      <Ionicons name={icon} size={40} color={colors.teal} accessibilityElementsHidden importantForAccessibility="no" />
      <Text variant="title" accessibilityRole="header" style={styles.center}>
        {title}
      </Text>
      {message ? (
        <Text variant="small" style={styles.center}>
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: spacing.md, padding: spacing.xl },
  center: { textAlign: "center" },
});
