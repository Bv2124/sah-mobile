import { Pressable, StyleSheet, View } from "react-native";
import { MIN_TOUCH, colors, radius, spacing } from "@/constants/theme";
import type { Option } from "@/types/api";
import { Text } from "./Text";

interface OptionPickerProps {
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

/** Choose one option from a short list. The chosen one is filled and ticked, so it never relies on colour alone. */
export function OptionPicker({ label, options, value, onChange, error }: OptionPickerProps) {
  return (
    <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text variant="label">{label}</Text>
      <View style={styles.row}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected, selected }}
              onPress={() => onChange(option.value)}
              style={[styles.option, selected ? styles.selected : null]}
            >
              <Text variant="label" style={{ color: selected ? colors.white : colors.ink }}>
                {selected ? "✓ " : ""}
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <Text variant="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  option: {
    minHeight: MIN_TOUCH,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.teal,
    backgroundColor: colors.white,
  },
  selected: { backgroundColor: colors.teal, borderColor: colors.teal },
});
