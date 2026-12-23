import { StyleSheet, Text as RNText, View } from "react-native";
import { colors, fonts } from "@/constants/theme";

const SIZES = {
  sm: { mark: 26, tag: 14 },
  md: { mark: 40, tag: 15 },
  lg: { mark: 56, tag: 18 },
} as const;

/**
 * The S@H wordmark with its tagline. The "@" is the brand's heart red (large text, so the paler red is fine here).
 * Read out as one phrase: "S at H, Service at Home".
 */
export function Logo({ size = "md", tagline = true }: { size?: keyof typeof SIZES; tagline?: boolean }) {
  const s = SIZES[size];
  return (
    <View style={styles.wrap} accessible accessibilityRole="image" accessibilityLabel="S at H, Service at Home">
      <RNText style={[styles.mark, { fontSize: s.mark, lineHeight: s.mark * 1.15 }]} accessibilityElementsHidden importantForAccessibility="no">
        S<RNText style={{ color: colors.heart }}>@</RNText>H
      </RNText>
      {tagline ? (
        <RNText style={[styles.tag, { fontSize: s.tag }]} accessibilityElementsHidden importantForAccessibility="no">
          Service at Home
        </RNText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center" },
  mark: { fontFamily: fonts.serifBold, color: colors.ink, letterSpacing: 1 },
  tag: { color: colors.teal, fontWeight: "500", letterSpacing: 0.3 },
});
