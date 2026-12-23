import { StyleSheet, View } from "react-native";
import { Illustration } from "@/components/brand/Illustrations";
import { Logo } from "@/components/brand/Logo";
import { colors, spacing } from "@/constants/theme";
import { SahLoader } from "./SahLoader";
import { Text } from "./Text";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <View style={styles.wrap}>
      <SahLoader label={label} />
    </View>
  );
}

/** The opening screen: the logo, a gentle spinner and the little house, while the saved sign-in is restored. */
export function BrandLoading({ label = "Opening S@H…" }: { label?: string }) {
  return (
    <View style={styles.brand} accessibilityRole="progressbar" accessibilityLabel={label}>
      <View style={styles.center}>
        <Logo size="lg" />
        <Text variant="body" style={styles.slogan}>
          Care you can count on
        </Text>
        <View style={styles.spinner}>
          <SahLoader label={label} showLabel={false} size={96} />
        </View>
      </View>
      <View style={styles.art}>
        <Illustration name="house" size={190} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
  brand: { flex: 1, backgroundColor: colors.paper, alignItems: "center", justifyContent: "space-between", paddingTop: 140, paddingBottom: spacing.xxl },
  center: { alignItems: "center", gap: spacing.md },
  slogan: { color: colors.textMuted },
  spinner: { marginTop: spacing.lg, height: 96 },
  art: { alignItems: "center" },
});
