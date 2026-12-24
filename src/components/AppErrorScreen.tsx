import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { colors, spacing } from "@/constants/theme";
import { reportError } from "@/utils/reportError";

interface Props {
  error: Error;
  /** Draws the screen again. */
  retry: () => unknown;
}

/**
 * The last-resort screen, shown instead of a white screen when something unexpected breaks while drawing. It sits above
 * the app's providers, so it uses only plain building blocks (no sign-in, query or safe-area context) and shows no
 * technical details – those go to `reportError`.
 */
export function AppErrorScreen({ error, retry }: Props) {
  useEffect(() => {
    reportError(error, { where: "error-boundary" });
  }, [error]);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View accessibilityLiveRegion="polite" style={styles.group}>
        <Ionicons name="alert-circle-outline" size={48} color={colors.heart} accessibilityElementsHidden importantForAccessibility="no" />
        <Text variant="heading" accessibilityRole="header" style={styles.center}>
          Something went wrong
        </Text>
        <Text variant="body" style={[styles.center, { color: colors.errorText }]}>
          Status: this screen stopped working.
        </Text>
        <Text variant="small" style={styles.center}>
          Tap Try again. If it keeps happening, close the app and open it again.
        </Text>
      </View>
      <Button label="Try again" onPress={() => void retry()} style={styles.button} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  content: { flexGrow: 1, justifyContent: "center", padding: spacing.xl, gap: spacing.xl, paddingTop: 72 },
  group: { alignItems: "center", gap: spacing.md },
  center: { textAlign: "center" },
  button: { alignSelf: "stretch" },
});
