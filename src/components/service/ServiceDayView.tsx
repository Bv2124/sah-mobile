import { useState } from "react";
import { Linking, RefreshControl, View } from "react-native";
import { errorMessage } from "@/api/errors";
import { ChatButton } from "@/components/chat/ChatButton";
import { OfflineNotice } from "@/components/OfflineNotice";
import { ActionBar } from "@/components/service/ActionBar";
import { PendingRequests } from "@/components/service/PendingRequests";
import { PeopleCard } from "@/components/service/PeopleCard";
import { WorkBadges } from "@/components/service/ServiceCard";
import { StepTracker } from "@/components/service/StepTracker";
import { LocationSharingCard } from "@/components/track/LocationSharingCard";
import { SyncStatusCard } from "@/components/service/SyncStatusCard";
import { canOfferMap, isHiddenText } from "@/components/service/closedService";
import { isNotFound, ratingText } from "@/components/service/viewHelpers";
import { Button, Card, EmptyState, ErrorState, Loading, Screen, StatusChip, Text, useToast } from "@/components/ui";
import { colors } from "@/constants/theme";
import { useMeta } from "@/hooks/useMeta";
import { useService, useServiceOffline } from "@/hooks/useServices";
import { osmUrl } from "@/utils/links";
import { labelOf } from "@/utils/meta";
import { formatRange } from "@/utils/time";

/** What a service screen shows when it can't show the service: "not found" in plain words, or the API's message with Retry. */
export function ServiceLoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Screen edges={["left", "right"]} contentStyle={{ justifyContent: "center" }}>
      {isNotFound(error) ? (
        <EmptyState art="house" title="We couldn't find that service" message="It may have been removed, or it's no longer shared with you." />
      ) : (
        <ErrorState message={errorMessage(error)} onRetry={onRetry} />
      )}
    </Screen>
  );
}

interface Props {
  serviceId: string;
  /** Where this role's service screens live; the action buttons open the checks under it. */
  basePath: "/technician" | "/trainee";
}

/**
 * One service as the technician (or trainee) sees it: care notes first, then where, who is there, the six steps of
 * the day and the buttons for the next step. Refreshes by itself every 20 seconds and when pulled down.
 */
export function ServiceDayView({ serviceId, basePath }: Props) {
  const toast = useToast();
  const service = useService(serviceId);
  const { savedAt } = useServiceOffline(serviceId);
  const { data: meta } = useMeta();
  const [pulling, setPulling] = useState(false);

  if (service.isPending) return <Loading label="Loading the service…" />;

  // A refresh that fails keeps showing what we last knew, so a weak signal never takes the screen away in the middle of
  // a visit. Only "not found" (removed, or not theirs) or a first load that failed replaces it.
  const s = service.data;
  if (s === undefined || isNotFound(service.error)) {
    return <ServiceLoadError error={service.error} onRetry={() => void service.refetch()} />;
  }

  // The spinner belongs to the person's own pull-down, not to the automatic refresh every 20 seconds.
  const refresh = () => {
    setPulling(true);
    void service.refetch().finally(() => setPulling(false));
  };

  const openMap = () => {
    Linking.openURL(osmUrl(s.lat, s.lng)).catch(() => {
      toast.show("error", "Couldn't open the map. Please try again, or look the address up in your maps app.");
    });
  };

  const cancelReason = labelOf(meta?.cancelReasons, s.cancelReason).replace(" (note required)", "");

  return (
    <Screen
      edges={["left", "right", "bottom"]}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={colors.teal} colors={[colors.teal]} />}
    >
      <OfflineNotice savedAt={savedAt} />

      {service.isError ? (
        <Card accessibilityLiveRegion="polite">
          <Text variant="error">{errorMessage(service.error)}</Text>
          <Text variant="small">{"You're seeing the last information we have."}</Text>
          <Button label="Try again" variant="secondary" onPress={() => void service.refetch()} loading={service.isFetching} />
        </Card>
      ) : null}

      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text variant="heading">{s.code}</Text>
          <StatusChip status={s.status} />
        </View>
        <Text variant="title">{labelOf(meta?.serviceTypes, s.type)}</Text>
        <Text variant="body">{formatRange(s.startAt, s.endAt)}</Text>
        <WorkBadges service={s} priorities={meta?.priorities} />
      </Card>

      <SyncStatusCard serviceId={s.id} />

      {s.myRole === "PRIMARY" ? <LocationSharingCard service={s} /> : null}

      <Card>
        <Text variant="title" accessibilityRole="header">
          Care notes
        </Text>
        <Text variant={isHiddenText(s.careNotes) ? "small" : "body"}>{s.careNotes}</Text>
      </Card>

      <PendingRequests service={s} />

      <Card>
        <Text variant="title" accessibilityRole="header">
          Where
        </Text>
        <Text variant="body">{s.address}</Text>
        <Text variant="small">Region: {s.region.name}</Text>
        {canOfferMap(s.status) ? (
          <Button label="Open map" variant="secondary" accessibilityLabel="Open map for this address" onPress={openMap} />
        ) : null}
      </Card>

      <PeopleCard service={s} />

      <ChatButton service={s} basePath={basePath} />

      {s.myRole === "CO_TECH" ? (
        <Card>
          <Text variant="title" accessibilityRole="header">
            {"You're a co-technician"}
          </Text>
          <Text variant="body">You can see this service, but only the technician leading it can make changes.</Text>
        </Card>
      ) : null}

      {s.status === "CANCELLED" ? (
        <Card>
          <Text variant="title" accessibilityRole="header">
            This service was cancelled
          </Text>
          {cancelReason ? <Text variant="body">Reason: {cancelReason}</Text> : null}
          {s.cancelNote ? <Text variant="body">Note: {s.cancelNote}</Text> : null}
        </Card>
      ) : s.status === "COMPLETED" ? (
        <Card>
          <Text variant="title" accessibilityRole="header">
            This service is complete
          </Text>
          {s.review ? (
            <>
              <Text variant="body" accessibilityLabel={`Review: ${s.review.rating} out of 5`}>
                {ratingText(s.review.rating)}
              </Text>
              {s.review.comment ? <Text variant="body">{s.review.comment}</Text> : null}
            </>
          ) : (
            <Text variant="small">No review yet.</Text>
          )}
        </Card>
      ) : (
        <>
          {s.status === "ON_HOLD" ? (
            <Card>
              <Text variant="title" accessibilityRole="header">
                Service is on hold
              </Text>
              <Text variant="body">
                {s.hold?.byStaff
                  ? "Staff have put this service on hold. They'll take it off hold when it can go ahead."
                  : s.allowedActions.includes("resume")
                    ? "Tap Resume service when you're ready to continue."
                    : "The technician leading this service will resume it when ready."}
              </Text>
            </Card>
          ) : null}

          <Card>
            <Text variant="title" accessibilityRole="header">
              Service day
            </Text>
            <StepTracker service={s} />
          </Card>

          {s.myRole === "PRIMARY" ? <ActionBar service={s} basePath={basePath} /> : null}
        </>
      )}
    </Screen>
  );
}
