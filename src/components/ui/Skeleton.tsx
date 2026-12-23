import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, StyleSheet, useAnimatedValue, View, type DimensionValue } from "react-native";
import { colors, radius } from "@/constants/theme";
import { SahLoader } from "./SahLoader";

/** One soft beige block that gently pulses (still, if the phone is set to reduce motion). */
export function SkeletonBlock({ width = "100%", height = 14, round = false }: { width?: DimensionValue; height?: number; round?: boolean }) {
  const pulse = useAnimatedValue(0.55);
  const [still, setStill] = useState(false);

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => alive && setStill(reduce));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (still) {
      pulse.setValue(0.8);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 800, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, still]);

  return <Animated.View style={{ width, height, borderRadius: round ? height / 2 : radius.sm, backgroundColor: colors.beige, opacity: pulse }} />;
}

/**
 * What a list shows while it loads: the S@H loader (the same one every other screen uses). The name is kept from when
 * this drew card-shaped blocks; `count` is no longer used.
 */
export function SkeletonList({ label = "Loading…" }: { label?: string; count?: number }) {
  return (
    <View style={styles.list}>
      <SahLoader label={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { minHeight: 260, justifyContent: "center" },
});
