import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Illustration, type ArtName } from "@/components/brand/Illustrations";
import { MIN_TOUCH, colors, spacing } from "@/constants/theme";
import { Button } from "./Button";
import { Screen } from "./Screen";
import { Text } from "./Text";

interface Action {
  label: string;
  onPress: () => void;
  loading?: boolean;
}

export interface StatusViewProps {
  art: ArtName;
  title: string;
  message?: string;
  /** The main button (filled). */
  primary?: Action;
  /** A second, outlined button. */
  secondary?: Action;
  /** A quiet text link under the buttons ("Report a problem"). */
  link?: Action;
  /** Smaller illustration for use inside a list or a card. */
  compact?: boolean;
  children?: ReactNode;
}

/**
 * An illustration, a short friendly headline, one line of explanation and up to two buttons. The look every
 * "nothing to show" moment shares: offline, something went wrong, not found, signed out, no access, empty, maintenance.
 */
export function StatusView({ art, title, message, primary, secondary, link, compact = false, children }: StatusViewProps) {
  return (
    <View style={[styles.wrap, compact && styles.compact]} accessibilityLiveRegion="polite">
      <Illustration name={art} size={compact ? 150 : 220} />
      <View style={styles.text}>
        <Text variant="heading" accessibilityRole="header" style={styles.center}>
          {title}
        </Text>
        {message ? (
          <Text variant="body" style={[styles.center, styles.message]}>
            {message}
          </Text>
        ) : null}
        {children}
      </View>
      {primary || secondary || link ? (
        <View style={styles.actions}>
          {primary ? <Button label={primary.label} onPress={primary.onPress} loading={primary.loading} /> : null}
          {secondary ? <Button label={secondary.label} variant="secondary" onPress={secondary.onPress} loading={secondary.loading} /> : null}
          {link ? (
            <Pressable accessibilityRole="link" accessibilityLabel={link.label} onPress={link.onPress} style={styles.link} hitSlop={6}>
              <Text variant="label" style={styles.linkText}>
                {link.label}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** A whole screen of {@link StatusView}, centred, on the paper background. */
export function StatusScreen(props: StatusViewProps) {
  return (
    <Screen contentStyle={{ justifyContent: "center" }}>
      <StatusView {...props} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: spacing.xl, paddingVertical: spacing.xl, paddingHorizontal: spacing.sm },
  compact: { gap: spacing.lg, paddingVertical: spacing.lg },
  text: { alignItems: "center", gap: spacing.sm, alignSelf: "stretch" },
  center: { textAlign: "center" },
  message: { color: colors.textMuted, lineHeight: 24 },
  actions: { alignSelf: "stretch", gap: spacing.md },
  link: { minHeight: MIN_TOUCH, alignItems: "center", justifyContent: "center" },
  linkText: { color: colors.teal, fontSize: 16, textDecorationLine: "underline" },
});
