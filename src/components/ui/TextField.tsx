import Ionicons from "@expo/vector-icons/Ionicons";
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

export function TextField({ label, hint, error, secure = false, style, onFocus, onBlur, ...props }: TextFieldProps) {
  const [revealed, setRevealed] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text variant="label" accessibilityElementsHidden importantForAccessibility="no">{label}</Text>
      <View style={[styles.inputRow, focused ? styles.inputFocused : null, error ? styles.inputError : null]}>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={secure && !revealed}
          style={[styles.input, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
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
            <Ionicons name={revealed ? "eye-off-outline" : "eye-outline"} size={22} color={colors.teal} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <View style={styles.errorRow}>
          <Ionicons name="alert-circle" size={16} color={colors.errorText} accessibilityElementsHidden importantForAccessibility="no" />
          <Text variant="error" accessibilityLiveRegion="polite" style={{ flexShrink: 1 }}>
            {error}
          </Text>
        </View>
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
    borderRadius: radius.lg,
    minHeight: MIN_TOUCH + 4,
  },
  inputFocused: { borderColor: colors.ink, borderWidth: 2 },
  inputError: { borderColor: colors.heart, borderWidth: 2 },
  errorRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  input: { flex: 1, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, fontSize: fontSize.body, color: colors.text },
  toggle: { minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.sm },
});
