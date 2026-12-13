import { Pressable, StyleSheet, View } from "react-native";
import { MIN_TOUCH, colors, fontSize, radius, spacing } from "@/constants/theme";
import { Text } from "./Text";

interface CheckboxProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Words for what the box says right now, e.g. "Done" / "Not done". The tick and the colour are never the only sign. */
  statusText?: string;
  disabled?: boolean;
}

/** A large tick box with its label. The whole row is the touch target. */
export function Checkbox({ label, checked, onChange, statusText, disabled = false }: CheckboxProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={({ pressed }) => [styles.row, { opacity: disabled ? 0.55 : pressed ? 0.85 : 1 }]}
    >
      <View style={[styles.box, checked ? styles.boxChecked : null]}>
        {checked ? <Text style={styles.tick}>✓</Text> : null}
      </View>
      <View style={styles.text}>
        <Text variant="body" style={styles.label}>
          {label}
        </Text>
        {statusText ? <Text variant="small">{statusText}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: MIN_TOUCH, paddingVertical: spacing.xs },
  box: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.teal,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  boxChecked: { backgroundColor: colors.teal },
  tick: { color: colors.white, fontSize: fontSize.body, fontWeight: "700", textAlign: "center", includeFontPadding: false },
  text: { flex: 1 },
  label: { fontWeight: "600" },
});
