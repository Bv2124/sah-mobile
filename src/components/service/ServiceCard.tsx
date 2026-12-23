import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Badge, Card, StatusChip, Text } from "@/components/ui";
import { STATUS_LABELS } from "@/constants/labels";
import type { Meta, Option, ServiceListItem } from "@/types/api";
import { formatRupees } from "@/utils/money";
import { labelOf } from "@/utils/meta";
import { formatRange } from "@/utils/time";

/**
 * The small badges on a technician's service: the priority in words, then Overnight, Sample and Co-technician when
 * they apply. Shared by the list cards and the header of the service screen.
 */
export function WorkBadges({
  service,
  priorities,
}: {
  service: Pick<ServiceListItem, "overnight" | "isSample" | "priority" | "myRole">;
  /** The priority labels from /meta (undefined while they load). Passed in so rows don't each subscribe to /meta. */
  priorities: Option[] | undefined;
}) {
  return (
    <View style={styles.badges}>
      <Badge label={`${labelOf(priorities, service.priority)} priority`} tone={service.priority === "HIGH" ? "warning" : "neutral"} />
      {service.overnight ? <Badge label="Overnight" tone="info" /> : null}
      {service.isSample ? <Badge label="Sample" tone="neutral" /> : null}
      {service.myRole === "CO_TECH" ? <Badge label="Co-technician" tone="neutral" /> : null}
    </View>
  );
}

/** The labels a card needs from /meta. The list loads /meta once and hands this to every card. */
export type CardMeta = Pick<Meta, "serviceTypes" | "priorities">;

interface ServiceCardProps {
  service: ServiceListItem;
  /** Called with the service's id. Pass one stable function for the whole list so unchanged cards are not redrawn. */
  onOpen: (serviceId: string) => void;
  /** From the list's single useMeta (undefined while it loads). */
  meta: CardMeta | undefined;
  /** "Waiting to sync" / "Couldn't sync" for changes on this phone that S@H doesn't have yet, or null. See syncLabelFor. */
  syncLabel?: string | null;
  /** "client" (default) shows the price. "work" is for technicians: address and priority, and no price (the API sends none). */
  variant?: "client" | "work";
}

/** One row of a services list: code, type, when and status, then the price (clients) or address and priority (technicians). */
function ServiceCardView({ service, onOpen, meta, syncLabel = null, variant = "client" }: ServiceCardProps) {
  const typeLabel = labelOf(meta?.serviceTypes, service.type);
  const when = formatRange(service.startAt, service.endAt);
  const work = variant === "work";

  // The whole card is one button, so its spoken label has to carry everything the card shows.
  const spoken = [service.code, typeLabel, when, STATUS_LABELS[service.status]];
  if (syncLabel) spoken.push(syncLabel);
  if (work) {
    spoken.push(service.address, `${labelOf(meta?.priorities, service.priority)} priority`);
    if (service.overnight) spoken.push("Overnight");
    if (service.isSample) spoken.push("Sample");
    if (service.myRole === "CO_TECH") spoken.push("Co-technician");
  } else if (service.amountPaise !== null) {
    spoken.push(formatRupees(service.amountPaise));
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken.join(", ")}
      onPress={() => onOpen(service.id)}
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
            <WorkBadges service={service} priorities={meta?.priorities} />
          </>
        ) : (
          <View style={styles.bottom}>
            <View style={styles.badges}>
              {service.overnight ? <Badge label="Overnight" tone="info" /> : null}
              {service.isSample ? <Badge label="Sample" tone="neutral" /> : null}
            </View>
            {service.amountPaise !== null ? <Text variant="label">{formatRupees(service.amountPaise)}</Text> : null}
          </View>
        )}
      </Card>
    </Pressable>
  );
}

/** Redrawn only when its own service, labels or sync state change, not whenever anything else in the list does. */
export const ServiceCard = memo(ServiceCardView);

const styles = StyleSheet.create({
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  bottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 },
  badges: { flexDirection: "row", gap: 8, flexShrink: 1, flexWrap: "wrap" },
});
