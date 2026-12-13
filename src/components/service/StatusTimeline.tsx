import { StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { colors, spacing } from "@/constants/theme";
import type { ServiceDetail } from "@/types/api";
import { formatDateTime } from "@/utils/time";

interface Step {
  label: string;
  at: string | null;
  /** Shown instead of a time while the step hasn't happened. */
  waiting: string;
}

function stepsFor(service: ServiceDetail): Step[] {
  const cancelled = service.status === "CANCELLED";
  const steps: Step[] = [
    { label: "Created", at: service.createdAt, waiting: "" },
    { label: "Assigned", at: service.primary?.assignedAt ?? null, waiting: cancelled ? "Not assigned" : "Waiting for a technician" },
    { label: "Started", at: service.startedAt, waiting: cancelled ? "Didn't start" : "Not started yet" },
  ];
  if (service.status === "CANCELLED") {
    steps.push({ label: "Cancelled", at: service.cancelledAt, waiting: "" });
  } else {
    steps.push({ label: "Completed", at: service.completedAt, waiting: "Not completed yet" });
  }
  return steps;
}

/** What has happened so far. Each step says "Done" or what it is waiting for, in words. */
export function StatusTimeline({ service }: { service: ServiceDetail }) {
  const steps = stepsFor(service);
  return (
    <View style={styles.list} accessibilityRole="list">
      {steps.map((step) => {
        const done = step.at !== null;
        const detail = done ? formatDateTime(step.at as string) : step.waiting;
        return (
          <View
            key={step.label}
            style={styles.row}
            accessible
            accessibilityLabel={`${step.label}: ${done ? `done, ${detail}` : detail}`}
          >
            <Text variant="label" style={{ color: done ? colors.teal : colors.textMuted, width: 24 }}>
              {done ? "✓" : "○"}
            </Text>
            <View style={styles.text}>
              <Text variant="label">{step.label}</Text>
              <Text variant="small">{detail}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  row: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  text: { flex: 1 },
});
