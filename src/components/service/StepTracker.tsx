import { StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { colors, radius, spacing } from "@/constants/theme";
import type { ServiceDetail } from "@/types/api";
import { STEP_MARKS, STEP_STATE_WORDS, stepAccessibilityLabel, stepsFor, type StepState } from "./steps";

const MARK_COLORS: Record<StepState, string> = { done: colors.teal, current: colors.ink, upcoming: colors.textMuted };

/**
 * The six steps of the service day. Each row has a mark, its name, whether it is done, the current step or not yet
 * (in words), and a short note. The current step is also outlined, but the words and the mark say it too.
 */
export function StepTracker({ service }: { service: ServiceDetail }) {
  const steps = stepsFor(service);
  return (
    <View style={styles.list} accessibilityRole="list">
      {steps.map((step) => {
        const current = step.state === "current";
        return (
          <View
            key={step.number}
            style={[styles.row, current ? styles.rowCurrent : null]}
            accessible
            accessibilityLabel={stepAccessibilityLabel(step)}
          >
            <Text style={[styles.mark, { color: MARK_COLORS[step.state] }]}>{STEP_MARKS[step.state]}</Text>
            <View style={styles.text}>
              <View style={styles.head}>
                <Text variant="body" style={[styles.label, current ? styles.labelCurrent : null]}>
                  {step.label}
                </Text>
                <Text variant="small" style={current ? styles.stateCurrent : null}>
                  {STEP_STATE_WORDS[step.state]}
                </Text>
              </View>
              {step.note ? <Text variant="small">{step.note}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
  // The outline is always there (transparent) so the rows don't move when the current step changes.
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  rowCurrent: { borderColor: colors.teal, backgroundColor: colors.paper },
  mark: { width: 24, fontSize: 18, fontWeight: "700", textAlign: "center" },
  text: { flex: 1, gap: 2 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: spacing.sm },
  label: { flexShrink: 1, fontWeight: "600" },
  labelCurrent: { fontWeight: "700" },
  stateCurrent: { color: colors.ink, fontWeight: "700" },
});
