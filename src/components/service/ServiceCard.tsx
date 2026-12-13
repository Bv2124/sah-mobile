import { Pressable, StyleSheet, View } from "react-native";
import { Badge, Card, StatusChip, Text } from "@/components/ui";
import { STATUS_LABELS } from "@/constants/labels";
import { useMeta } from "@/hooks/useMeta";
import { useServiceSync } from "@/hooks/useOffline";
import type { ServiceListItem } from "@/types/api";
import { formatRupees } from "@/utils/money";
import { labelOf } from "@/utils/meta";
import { formatRange } from "@/utils/time";

/**
 * The small badges on a technician's service: the priority in words, then Overnight, Sample and Co-technician when
 * they apply. Shared by the list cards and the header of the service screen.
 */
export function WorkBadges({ service }: { service: Pick<ServiceListItem, "overnight" | "isSample" | "priority" | "myRole"> }) {
  const { data: meta } = useMeta();
  return (
    <View style={styles.badges}>
      <Badge label={`${labelOf(meta?.priorities, service.priority)} priority`} tone={service.priority === "HIGH" ? "warning" : "neutral"} />
      {service.overnight ? <Badge label="Overnight" tone="info" /> : null}
      {service.isSample ? <Badge label="Sample" tone="neutral" /> : null}
      {service.myRole === "CO_TECH" ? <Badge label="Co-technician" tone="neutral" /> : null}
    </View>
  );
}

interface ServiceCardProps {
  service: ServiceListItem;
  onPress: () => void;
  /** "client" (default) shows the price. "work" is for technicians: address and priority, and no price. */
  variant?: "client" | "work";
}

/** One row of a services list: code, type, when and status, then the price (clients) or address and priority (technicians). */
export function ServiceCard({ service, onPress, variant = "client" }: ServiceCardProps) {
  const { data: meta } = useMeta();
  const typeLabel = labelOf(meta?.serviceTypes, service.type);
  const when = formatRange(service.startAt, service.endAt);
  const work = variant === "work";
  // Changes made on this phone that S@H doesn't have yet (technicians and trainees only; for others this is always empty).
  const { waiting, failed } = useServiceSync(service.id);
  const syncLabel = failed.length > 0 ? "Couldn't sync" : waiting.length > 0 ? "Waiting to sync" : null;

  // The whole card is one button, so its spoken label has to carry everything the card shows.
  const spoken = [service.code, typeLabel, when, STATUS_LABELS[service.status]];
  if (syncLabel) spoken.push(syncLabel);
  if (work) {
    spoken.push(service.address, `${labelOf(meta?.priorities, service.priority)} priority`);
    if (service.overnight) spoken.push("Overnight");
    if (service.isSample) spoken.push("Sample");
    if (service.myRole === "CO_TECH") spoken.push("Co-technician");
  } else {
    spoken.push(formatRupees(service.amountPaise));
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken.join(", ")}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
    >
      <Card>
        <View style={styles.top}>
          <Text variant="label">{service.code}</Text>
          <StatusChip status={service.status} />
        </View>
        <Text variant="title">{typeLabel || "Service"}</Text>
        <Text variant="body">{when}</Text>
        {syncLabel ? <Badge label={syncLabel} tone="warning" /> : null}
        {work ? (
          <>
            <Text variant="body" numberOfLines={2}>
              {service.address}
            </Text>
            <WorkBadges service={service} />
          </>
        ) : (
          <View style={styles.bottom}>
            <View style={styles.badges}>
              {service.overnight ? <Badge label="Overnight" tone="info" /> : null}
              {service.isSample ? <Badge label="Sample" tone="neutral" /> : null}
            </View>
            <Text variant="label">{formatRupees(service.amountPaise)}</Text>
          </View>
        )}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  bottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 },
  badges: { flexDirection: "row", gap: 8, flexShrink: 1, flexWrap: "wrap" },
});
