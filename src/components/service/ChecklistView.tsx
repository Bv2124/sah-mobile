import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { OfflineNotice } from "@/components/OfflineNotice";
import { ChecklistForm } from "@/components/service/ChecklistForm";
import { ServiceLoadError } from "@/components/service/ServiceDayView";
import { SyncStatusCard } from "@/components/service/SyncStatusCard";
import { isNotFound } from "@/components/service/viewHelpers";
import { Button, Card, Loading, Screen, Text } from "@/components/ui";
import { colors, spacing } from "@/constants/theme";
import { useMeta } from "@/hooks/useMeta";
import { useService, useServiceOffline } from "@/hooks/useServices";
import type { ChecklistEntry, ChecklistPhase } from "@/types/api";
import { formatDateTime } from "@/utils/time";

const TITLES: Record<ChecklistPhase, string> = { PRE: "Pre-work check", POST: "Post-work check" };

/** A check that has already been saved, shown as words: each item done or not done, with its note. */
function SavedCheck({ entry }: { entry: ChecklistEntry }) {
  const { data: meta } = useMeta();
  return (
    <Card>
      <Text variant="title" accessibilityRole="header">
        This check is saved
      </Text>
      <Text variant="small">
        Saved {formatDateTime(entry.recordedAt)} by {entry.recordedByName}.
      </Text>
      <View style={styles.list} accessibilityRole="list">
        {entry.items.map((item) => {
          const label = meta?.checklistTemplate.find((t) => t.key === item.key)?.label ?? item.key.replace(/_/g, " ");
          const state = item.checked ? "Done" : "Not done";
          return (
            <View
              key={item.key}
              style={styles.row}
              accessible
              accessibilityLabel={`${label}: ${state}${item.note ? `. Note: ${item.note}` : ""}`}
            >
              <Text variant="label" style={[styles.mark, { color: item.checked ? colors.teal : colors.textMuted }]}>
                {item.checked ? "✓" : "○"}
              </Text>
              <View style={styles.text}>
                <Text variant="body">{label}</Text>
                <Text variant="small">{state}</Text>
                {item.note ? <Text variant="small">Note: {item.note}</Text> : null}
              </View>
            </View>
          );
        })}
      </View>
      {entry.homeConditionNote ? (
        <View accessible accessibilityLabel={`Home condition: ${entry.homeConditionNote}`} style={styles.block}>
          <Text variant="label">Home condition</Text>
          <Text variant="body">{entry.homeConditionNote}</Text>
        </View>
      ) : null}
    </Card>
  );
}

/**
 * The pre-work or post-work check screen: the form to fill in, or – once that check has been saved – what was saved.
 * Going back after saving lands on the service, which already shows the next step.
 */
export function ChecklistView({ serviceId, phase }: { serviceId: string; phase: ChecklistPhase }) {
  const router = useRouter();
  const service = useService(serviceId);
  const { savedAt } = useServiceOffline(serviceId);

  if (service.isPending) return <Loading label="Loading the service…" />;

  // A refresh that fails must not throw away what has been typed, so the form stays while we still have the service.
  const s = service.data;
  if (s === undefined || isNotFound(service.error)) {
    return <ServiceLoadError error={service.error} onRetry={() => void service.refetch()} />;
  }

  const saved = s.checklists.find((c) => c.phase === phase);

  return (
    <Screen edges={["left", "right", "bottom"]}>
      <OfflineNotice savedAt={savedAt} />
      <Card>
        <Text variant="heading">{TITLES[phase]}</Text>
        <Text variant="label">{s.code}</Text>
      </Card>
      <SyncStatusCard serviceId={s.id} />
      {saved ? (
        <>
          <SavedCheck entry={saved} />
          <Button label="Back to the service" variant="secondary" onPress={() => router.back()} />
        </>
      ) : (
        <ChecklistForm serviceId={serviceId} phase={phase} onSaved={() => router.back()} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md, marginTop: spacing.xs },
  row: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  mark: { width: 24 },
  text: { flex: 1, gap: 2 },
  block: { gap: 2 },
});
