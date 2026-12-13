import { useState, type ComponentProps, type ComponentRef } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { MIN_TOUCH, colors, fontSize, radius, spacing } from "@/constants/theme";
import { Text } from "./Text";

/** The instance type of a TextInput, for refs that focus the next field. */
export type InputRef = ComponentRef<typeof TextInput>;

// React 19 passes `ref` as a normal prop, so it flows through to the TextInput (used to focus the next field).
type TextFieldProps = ComponentProps<typeof TextInput> & {
  label: string;
  hint?: string;
  error?: string;
  /** For passwords: hides the text and adds a Show / Hide button. */
  secure?: boolean;
};

export function TextField({ label, hint, error, secure = false, style, ...props }: TextFieldProps) {
  const [revealed, setRevealed] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text variant="label" accessibilityElementsHidden importantForAccessibility="no">{label}</Text>
      <View style={[styles.inputRow, error ? styles.inputError : null]}>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={secure && !revealed}
          style={[styles.input, style]}
          {...props}
        />
        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? "Hide password" : "Show password"}
            onPress={() => setRevealed((v) => !v)}
            hitSlop={8}
            style={styles.toggle}
          >
            <Text variant="label" style={{ color: colors.teal }}>
              {revealed ? "Hide" : "Show"}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text variant="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="small">{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.teal,
    borderRadius: radius.md,
    minHeight: MIN_TOUCH,
  },
  inputError: { borderColor: colors.heart, borderWidth: 2 },
  input: { flex: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: fontSize.body, color: colors.text },
  toggle: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.sm },
});
