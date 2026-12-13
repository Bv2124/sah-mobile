import { RefreshControl } from "react-native";
import { errorMessage } from "@/api/errors";
import { LeafletMap } from "@/components/map/LeafletMap";
import { ServiceLoadError } from "@/components/service/ServiceDayView";
import { isNotFound } from "@/components/service/viewHelpers";
import { Card, ErrorState, Loading, Screen, Text } from "@/components/ui";
import { colors } from "@/constants/theme";
import { useAtTime } from "@/hooks/useAtTime";
import { useNow } from "@/hooks/useNow";
import { useService } from "@/hooks/useServices";
import { useTechnicianLocation } from "@/hooks/useTechnicianLocation";
import { useConnectionStatus } from "@/realtime/hooks";
import type { ServiceDetail } from "@/types/api";
import {
  NO_POINT_TEXT,
  NO_TECHNICIAN_TEXT,
  OFFLINE_TRACK_TEXT,
  STALE_TEXT,
  agoText,
  isStale,
  locationHint,
  mapSummary,
} from "./trackText";

/** What to say when the map isn't on: waiting for the window, no technician yet, or the service is over. */
function closedText(s: ServiceDetail, now: Date): { title: string; text: string } {
  if (s.status === "COMPLETED") return { title: "This service is complete", text: "Live location has ended." };
  if (s.status === "CANCELLED") return { title: "This service was cancelled", text: "Live location has ended." };
  if (s.primary === null) return { title: "No technician yet", text: NO_TECHNICIAN_TEXT };
  const hint = locationHint(s, now);
  return {
    title: "Live location isn't on yet",
    text: hint ?? "Live location isn't available right now.",
  };
}

/**
 * The client's "Track technician" page: a map with the home pin and the technician's marker, which moves as new
 * positions arrive. Whether tracking is on is the API's answer (`track` in allowedActions); when the window is about
 * to open, the page asks again at that moment so it switches on by itself.
 */
export function TrackView({ serviceId }: { serviceId: string }) {
  const service = useService(serviceId);
  const now = useNow(10_000);
  const connection = useConnectionStatus();
  const s = service.data;
  const canTrack = s?.allowedActions.includes("track") ?? false;
  const location = useTechnicianLocation(serviceId, canTrack);
  useAtTime(s && !canTrack ? s.locationWindow.availableFrom : null, () => void service.refetch());

  if (service.isPending) return <Loading label="Loading the service…" />;
  if (s === undefined || isNotFound(service.error)) {
    return <ServiceLoadError error={service.error} onRetry={() => void service.refetch()} />;
  }

  const point = location.data ?? null;
  const name = s.primary?.name ?? null;
  const refreshing = service.isRefetching || location.isRefetching;
  const refresh = () => {
    void service.refetch();
    if (canTrack) void location.refetch();
  };

  const heading = canTrack
    ? location.isPending
      ? `Looking for ${name ?? "your technician"}…`
      : point
        ? `${name ?? "Your technician"} is sharing their location`
        : `Waiting for ${name ?? "your technician"}'s location`
    : closedText(s, now).title;

  return (
    <Screen
      edges={["left", "right", "bottom"]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.teal} colors={[colors.teal]} />}
    >
      <Card>
        <Text variant="title" accessibilityRole="header" accessibilityLiveRegion="polite">
          {heading}
        </Text>
        {canTrack ? (
          point ? (
            <>
              <Text variant="body">{agoText(point.updatedAt, now)}</Text>
              {isStale(point, now) ? <Text variant="small">{STALE_TEXT}</Text> : null}
            </>
          ) : location.isPending ? (
            <Text variant="body">Getting the latest position…</Text>
          ) : (
            <Text variant="body">{NO_POINT_TEXT}</Text>
          )
        ) : (
          <Text variant="body">{closedText(s, now).text}</Text>
        )}
        {canTrack && connection === "offline" ? <Text variant="small">{OFFLINE_TRACK_TEXT}</Text> : null}
      </Card>

      {canTrack ? (
        location.isError && point === null ? (
          <ErrorState message={errorMessage(location.error)} onRetry={() => void location.refetch()} />
        ) : (
          <LeafletMap home={{ lat: s.lat, lng: s.lng }} technician={point} height={360} summary={mapSummary(name, point !== null)} />
        )
      ) : null}

      {canTrack && location.isError && point !== null ? (
        <Text variant="small" accessibilityLiveRegion="polite">
          {"We couldn't refresh the position just now. We'll keep trying."}
        </Text>
      ) : null}

      <Card>
        <Text variant="title" accessibilityRole="header">
          Home
        </Text>
        <Text variant="body">{s.address}</Text>
      </Card>
    </Screen>
  );
}
