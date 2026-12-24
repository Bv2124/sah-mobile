import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { MIN_TOUCH, colors, spacing } from "@/constants/theme";
import { RATING_STARS, ratingWords, starLabel } from "./ratingStars";

interface Props {
  /** 0 when nothing is chosen yet, otherwise 1–5. */
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

/**
 * Five large stars to tap. Each star is its own button ("1 star" … "5 stars") and the choice is also written in words
 * underneath, so nothing depends on colour or on seeing the stars.
 */
export function RatingInput({ value, onChange, disabled = false }: Props) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Rating" style={styles.wrap}>
      <View style={styles.row}>
        {RATING_STARS.map((stars) => {
          const filled = stars <= value;
          return (
            <Pressable
              key={stars}
              accessibilityRole="radio"
              accessibilityLabel={starLabel(stars)}
              accessibilityState={{ checked: value === stars, selected: value === stars, disabled }}
              disabled={disabled}
              onPress={() => onChange(stars)}
              style={({ pressed }) => [styles.star, { opacity: disabled ? 0.55 : pressed ? 0.8 : 1 }]}
            >
              <Ionicons name={filled ? "star" : "star-outline"} size={40} color={filled ? colors.teal : colors.sage} />
            </Pressable>
          );
        })}
      </View>
      <Text variant="label" accessibilityLiveRegion="polite">
        {ratingWords(value)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  row: { flexDirection: "row", justifyContent: "space-between" },
  star: { minWidth: MIN_TOUCH + 8, minHeight: MIN_TOUCH + 8, alignItems: "center", justifyContent: "center" },
});
