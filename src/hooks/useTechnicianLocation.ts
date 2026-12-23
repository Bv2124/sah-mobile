import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { isApiError } from "@/api/errors";
import { getLocation } from "@/api/location";
import { newerPoint } from "@/components/track/trackText";
import { useIsLive, useOnConnected, useServiceRoom, useSocketEvent } from "@/realtime/hooks";
import type { LocationPoint } from "@/types/api";
import { useFocusPolling } from "./useFocusPolling";

/** While the live connection is up, new positions arrive on their own, so this is only a safety net. Otherwise: every 30 s. */
const POLL_LIVE_MS = 60_000;
const POLL_OFFLINE_MS = 30_000;

/**
 * The technician's latest shared position for one service, for the client (while the API lists `track` for them).
 * The first value comes from the API; after that each `location:changed` push replaces it – only if it is newer – and
 * without the live connection the screen asks every 30 seconds. `data` is null until the technician has shared a position.
 */
export function useTechnicianLocation(serviceId: string, enabled: boolean) {
  const queryClient = useQueryClient();
  const live = useIsLive();
  const active = enabled && serviceId.length > 0;
  const refetchRef = useRef<() => unknown>(() => undefined);
  const focused = useFocusPolling(() => refetchRef.current());
  const queryKey = ["location", serviceId] as const;

  // The room carries the technician's position to this phone; it is left again when the screen closes.
  useServiceRoom(active ? serviceId : "");

  const query = useQuery({
    queryKey,
    enabled: active,
    queryFn: async (): Promise<LocationPoint | null> => {
      try {
        return await getLocation(serviceId);
      } catch (error) {
        if (isApiError(error) && error.code === "NOT_FOUND") return null; // window open, nothing shared yet
        throw error;
      }
    },
    // A refusal from the API (window closed, not allowed) won't change by asking again straight away.
    retry: (count, error) => count < 1 && !(isApiError(error) && error.status !== undefined && error.status < 500),
    refetchInterval: focused ? (live ? POLL_LIVE_MS : POLL_OFFLINE_MS) : false, // not while another screen covers this one
  });

  useSocketEvent("location:changed", ({ serviceId: id, ...point }) => {
    if (id !== serviceId) return;
    queryClient.setQueryData<LocationPoint | null>(queryKey, (current) => newerPoint(current, point));
  });

  // After being away, pushes were missed: ask for the latest.
  const { refetch } = query;
  useEffect(() => {
    refetchRef.current = refetch;
  }, [refetch]);
  useOnConnected(() => {
    if (active) void refetch();
  });

  return query;
}
