import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { MIN_TOUCH, colors, radius, spacing } from "@/constants/theme";
import { Button } from "./Button";
import { Text } from "./Text";

interface DateTimeFieldProps {
  label: string;
  mode: "date" | "time";
  /** The picked moment in the phone's own clock (we only read its date or time numbers). */
  value: Date;
  /** What to show in the field, e.g. "Tue 9 Dec 2026" or "10:00". */
  display: string;
  onChange: (value: Date) => void;
  minimumDate?: Date;
  error?: string;
}

/** A tappable field that opens the phone's date or time picker. */
export function DateTimeField({ label, mode, value, display, onChange, minimumDate, error }: DateTimeFieldProps) {
  const [iosOpen, setIosOpen] = useState(false);

  const open = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value,
        mode,
        is24Hour: true,
        minimumDate,
        onValueChange: (_event, date) => onChange(date),
      });
    } else {
      setIosOpen((v) => !v);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text variant="label">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${display}`}
        accessibilityHint={error ?? "Opens the picker so you can change it."}
        accessibilityState={Platform.OS === "ios" ? { expanded: iosOpen } : undefined}
        onPress={open}
        style={[styles.field, error ? styles.fieldError : null]}
      >
        <Text variant="body">{display}</Text>
      </Pressable>
      {Platform.OS === "ios" && iosOpen ? (
        <View>
          <DateTimePicker
            value={value}
            mode={mode}
            display="spinner"
            minimumDate={minimumDate}
            onValueChange={(_event, date) => onChange(date)}
          />
          <Button label="Done" variant="ghost" onPress={() => setIosOpen(false)} />
        </View>
      ) : null}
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
  field: {
    minHeight: MIN_TOUCH,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.teal,
    borderRadius: radius.md,
  },
  fieldError: { borderColor: colors.heart, borderWidth: 2 },
});
