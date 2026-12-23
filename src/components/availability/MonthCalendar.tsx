import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Button, Card, Text } from "@/components/ui";
import { MIN_TOUCH, colors, radius, spacing } from "@/constants/theme";
import { LEGEND, dayInfo, monthGrid, monthTitle, shiftMonth, type CalendarContext, type DayKind } from "@/utils/calendar";
import { formatYmd } from "@/utils/time";

const HEADINGS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

// Each day says what it is in a letter as well as a colour (mobile/CLAUDE.md: never colour alone).
const TONES: Record<DayKind, { background: string; border: string }> = {
  past: { background: colors.paper, border: colors.paper },
  holiday: { background: colors.beige, border: colors.heart },
  timeOff: { background: colors.beige, border: colors.sage },
  partTimeOff: { background: colors.white, border: colors.sage },
  off: { background: colors.paper, border: colors.lightSage },
  working: { background: colors.white, border: colors.teal },
  open: { background: colors.white, border: colors.lightSage },
};

/**
 * The person's month at a glance: working days, days off, time off and company holidays. Tap a day to read what it means
 * and, if it hasn't passed, to start a time off for it.
 */
export function MonthCalendar({
  context,
  unsaved = false,
  onAddTimeOff,
}: {
  context: CalendarContext;
  /** The working days shown are changes not saved yet. */
  unsaved?: boolean;
  onAddTimeOff: (ymd: string) => void;
}) {
  const [shown, setShown] = useState(() => {
    const [y, m] = context.today.split("-").map(Number) as [number, number];
    return { year: y, month: m - 1 };
  });
  const [selected, setSelected] = useState<string | null>(null);
  const weeks = monthGrid(shown.year, shown.month);
  const info = selected ? dayInfo(selected, context) : null;

  const move = (by: number) => {
    setSelected(null);
    setShown((current) => shiftMonth(current.year, current.month, by));
  };

  return (
    <Card style={{ gap: spacing.md }}>
      <Text variant="title" accessibilityRole="header">
        My calendar
      </Text>
      {unsaved ? (
        <Text variant="label" accessibilityLiveRegion="polite">
          Showing your changes to the week. They are not saved yet.
        </Text>
      ) : null}
      <View style={styles.nav}>
        <Button label="Earlier" variant="secondary" onPress={() => move(-1)} accessibilityLabel="Show the month before" />
        <Text variant="label" accessibilityLiveRegion="polite" style={styles.monthTitle}>
          {monthTitle(shown.year, shown.month)}
        </Text>
        <Button label="Later" variant="secondary" onPress={() => move(1)} accessibilityLabel="Show the month after" />
      </View>

      <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {HEADINGS.map((heading) => (
          <Text key={heading} variant="small" style={styles.heading}>
            {heading}
          </Text>
        ))}
      </View>
      {weeks.map((week, index) => (
        <View key={index} style={styles.row}>
          {week.map((ymd, cell) => {
            if (!ymd) return <View key={cell} style={styles.cell} />;
            const day = dayInfo(ymd, context);
            const tone = TONES[day.kind];
            const isSelected = ymd === selected;
            return (
              <Pressable
                key={ymd}
                accessibilityRole="button"
                accessibilityLabel={`${formatYmd(ymd)}. ${day.text}`}
                accessibilityState={{ selected: isSelected }}
                onPress={() => setSelected(isSelected ? null : ymd)}
                style={[
                  styles.cell,
                  styles.day,
                  { backgroundColor: tone.background, borderColor: isSelected ? colors.ink : tone.border, borderWidth: isSelected ? 3 : 1 },
                ]}
              >
                <Text variant="label" style={day.kind === "past" ? styles.pastNumber : undefined}>
                  {Number(ymd.slice(8))}
                </Text>
                <Text variant="small" style={styles.mark}>
                  {day.mark}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}

      <View style={styles.legend}>
        {LEGEND.map((item) => (
          <Text key={item.mark} variant="small">
            {item.mark} = {item.text}
          </Text>
        ))}
      </View>

      {selected && info ? (
        <View style={{ gap: spacing.sm }} accessibilityLiveRegion="polite">
          <Text variant="body">
            {formatYmd(selected)}: {info.text}
          </Text>
          {info.kind !== "past" ? <Button label="Add time off for this day" variant="secondary" onPress={() => onAddTimeOff(selected)} /> : null}
        </View>
      ) : (
        <Text variant="small">Tap a day to see what it means.</Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  monthTitle: { flex: 1, textAlign: "center" },
  row: { flexDirection: "row", gap: 4 },
  heading: { flex: 1, textAlign: "center" },
  cell: { flex: 1, minHeight: MIN_TOUCH },
  day: { alignItems: "center", justifyContent: "center", borderRadius: radius.sm },
  mark: { fontWeight: "700", minHeight: 18 },
  pastNumber: { color: colors.textMuted },
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.md, rowGap: spacing.xs },
});
