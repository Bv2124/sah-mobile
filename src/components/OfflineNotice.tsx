import { StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { colors, radius, spacing } from "@/constants/theme";
import { formatDateTime } from "@/utils/time";

/**
 * "Offline – showing data saved at Tue 9 Dec, 14:05." Shown while a screen has a saved copy on display instead of fresh data.
 * Nothing when `savedAt` is null (the data is fresh).
 */
export function OfflineNotice({ savedAt }: { savedAt: string | null }) {
  if (savedAt === null) return null;
  const text = `Offline – showing data saved at ${formatDateTime(savedAt)}`;
  return (
    <View style={styles.box} accessible accessibilityRole="alert" accessibilityLabel={text} accessibilityLiveRegion="polite">
      <Text variant="label" style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.beige, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  text: { color: colors.ink },
});
