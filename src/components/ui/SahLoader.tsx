import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Modal, StyleSheet, View } from "react-native";
import { colors, radius, spacing } from "@/constants/theme";
import { Text } from "./Text";

/**
 * The S@H loading animation – the one loader for the whole app, and the same two as the web portal:
 *  - "login": the little house drawing itself, shown only while someone signs in.
 *  - "work": the house with a ring running round it, shown for everything else – a screen or list loading, a booking
 *    being saved, any change sent to the API.
 * With "reduce motion" turned on in the phone's settings, a still picture of the same house is shown instead.
 * Decoration only: `label` is what a screen reader hears.
 */
export type LoaderVariant = "login" | "work";

const FILES = {
  login: {
    moving: require("../../../assets/loaders/sah-loader-login.webp") as number,
    still: require("../../../assets/loaders/sah-loader-login-still.png") as number,
  },
  work: {
    moving: require("../../../assets/loaders/sah-loader-work.webp") as number,
    still: require("../../../assets/loaders/sah-loader-work-still.png") as number,
  },
} as const;

function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => alive && setReduce(value));
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);
  return reduce;
}

/** Just the picture (for inside a button or a small space). Hidden from screen readers. */
export function SahLoaderImage({ variant = "work", size = 96 }: { variant?: LoaderVariant; size?: number }) {
  const reduce = useReduceMotion();
  const files = FILES[variant];
  return (
    <Image
      source={reduce ? files.still : files.moving}
      style={{ width: size, height: size }}
      contentFit="contain"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

/** The loader with its words, centred in the space it is given. */
export function SahLoader({
  variant = "work",
  size = 112,
  label = "Loading…",
  showLabel = true,
}: {
  variant?: LoaderVariant;
  size?: number;
  label?: string;
  showLabel?: boolean;
}) {
  return (
    <View style={styles.wrap} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <SahLoaderImage variant={variant} size={size} />
      {showLabel ? (
        <Text variant="small" style={styles.label}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

/** Covers the whole screen (and blocks taps, so nothing is sent twice) while something is being saved or checked. */
export function LoaderOverlay({ visible, variant = "work", label = "Working on it…" }: { visible: boolean; variant?: LoaderVariant; label?: string }) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => undefined}>
      <View style={styles.veil}>
        <View style={styles.card} accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite">
          <SahLoaderImage variant={variant} size={120} />
          <Text variant="small" style={styles.label}>
            {label}
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm, padding: spacing.xl, backgroundColor: colors.paper },
  label: { textAlign: "center" },
  veil: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(243,239,227,0.82)" },
  card: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.xxl,
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.lightSage,
  },
});
