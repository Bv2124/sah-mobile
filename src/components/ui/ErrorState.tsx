import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { colors, spacing } from "@/constants/theme";
import { Button } from "./Button";
import { Text } from "./Text";

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <Ionicons name="alert-circle-outline" size={40} color={colors.heart} accessibilityElementsHidden importantForAccessibility="no" />
      <Text variant="title" accessibilityRole="header" style={styles.center}>
        {"We couldn't load this"}
      </Text>
      <Text variant="small" style={styles.center}>
        {message}
      </Text>
      {onRetry ? <Button label="Try again" onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: spacing.md, padding: spacing.xl },
  center: { textAlign: "center" },
});
