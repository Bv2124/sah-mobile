import { useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { useCallback, useEffect, useState } from "react";
import { AppState, Linking } from "react-native";
import { sharesLocation, sharingState, toPermissionState, type PermissionState, type SharingState } from "@/components/track/sharingModel";
import { LocationSharer, toSendOutcome, type SendOutcome } from "@/realtime/LocationSharer";
import { useRealtime } from "@/realtime/SocketProvider";
import type { LocationUpdateResult } from "@/realtime/types";
import type { ServiceDetail } from "@/types/api";
import { SHARE_DISTANCE_M, SHARE_EVERY_MS, toFix, type Fix } from "@/utils/geo";
import { useAtTime } from "./useAtTime";

/** True while S@H is on the screen. Sharing happens only then: no background location (it would need a custom build). */
function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === "active");
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setActive(state === "active"));
    return () => subscription.remove();
  }, []);
  return active;
}

export interface LocationSharing {
  state: SharingState;
  /** Ask the phone for permission (after the card has explained why). */
  allow: () => void;
  /** Stop sharing until the person starts again. */
  stop: () => void;
  /** Start again after stopping, or try again when the phone couldn't find its position. */
  start: () => void;
  openSettings: () => void;
}

/**
 * Shares this phone's position with the client for as long as the service screen is open, the live-location window is
 * open and the app is on the screen. Which positions go out, and what to do when the server says no, is
 * LocationSharer; this hook only connects it to the phone's location service, permission and app state.
 *
 * The phone reports a new position every 30 seconds or 50 metres (Android; iOS reports by distance only), so a 30-second
 * timer also reads the position – a technician standing still still shows as "Updated 20 seconds ago".
 */
export function useLocationSharing(service: ServiceDetail): LocationSharing {
  const { connection } = useRealtime();
  const queryClient = useQueryClient();
  const appActive = useAppActive();
  const eligible = sharesLocation(service);
  const serviceId = service.id;

  const [wanted, setWanted] = useState(true);
  const [permission, setPermission] = useState<PermissionState>("unknown");
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ended, setEnded] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const refreshService = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["service", serviceId] });
  }, [queryClient, serviceId]);

  // The window opens while the screen is already open: ask the API again at that moment, so sharing starts by itself.
  useAtTime(service.myRole === "PRIMARY" && !eligible ? service.locationWindow.availableFrom : null, refreshService);

  // What the phone allows – checked when sharing becomes due, and again each time the app comes back to the front
  // (the person may have changed it in the phone's settings).
  useEffect(() => {
    if (!eligible) return;
    let cancelled = false;
    Location.getForegroundPermissionsAsync()
      .then((response) => {
        if (!cancelled) setPermission(toPermissionState(response));
      })
      .catch(() => {
        if (!cancelled) setPermission("ask");
      });
    return () => {
      cancelled = true;
    };
  }, [eligible, appActive]);

  // The sharing itself.
  const running = eligible && wanted && !ended && permission === "granted" && appActive && connection !== null;
  useEffect(() => {
    if (!running || !connection) return;
    let cancelled = false;
    let subscription: Location.LocationSubscription | undefined;
    let reading = false;

    const send = async (fix: Fix): Promise<SendOutcome> => {
      try {
        await connection.request<LocationUpdateResult>("location:update", {
          serviceId,
          lat: fix.lat,
          lng: fix.lng,
          ...(fix.accuracy !== null ? { accuracy: fix.accuracy } : {}),
        });
        return { ok: true };
      } catch (error) {
        return toSendOutcome(error);
      }
    };
    const sharer = new LocationSharer({
      send,
      onSent: () => {
        if (!cancelled) setSent(true);
      },
      onEnded: () => {
        if (cancelled) return;
        setEnded(true);
        refreshService(); // the service has most likely ended: the screen shows its new state
      },
    });

    const offer = (position: Location.LocationObject, force: boolean) => {
      const fix = toFix(position.coords, Date.now());
      if (!fix || cancelled) return;
      setFailed(false);
      void sharer.offer(fix, force);
    };
    // One read at a time: a phone without a fix yet can take a while to answer.
    const readNow = async (force: boolean) => {
      if (reading) return;
      reading = true;
      try {
        offer(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), force);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        reading = false;
      }
    };

    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced, timeInterval: SHARE_EVERY_MS, distanceInterval: SHARE_DISTANCE_M },
      (position) => offer(position, false),
    )
      .then((created) => {
        if (cancelled) created.remove();
        else subscription = created;
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    void readNow(false);
    const timer = setInterval(() => void readNow(true), SHARE_EVERY_MS);

    return () => {
      cancelled = true;
      sharer.stop();
      subscription?.remove();
      clearInterval(timer);
    };
  }, [running, connection, serviceId, attempt, refreshService]);

  const allow = useCallback(() => {
    Location.requestForegroundPermissionsAsync()
      .then((response) => {
        setPermission(toPermissionState(response));
        setWanted(true);
      })
      .catch(() => setPermission("denied"));
  }, []);
  const stop = useCallback(() => setWanted(false), []);
  const start = useCallback(() => {
    setWanted(true);
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);
  const openSettings = useCallback(() => {
    void Linking.openSettings().catch(() => undefined);
  }, []);

  return { state: sharingState({ eligible, wanted, permission, appActive, ended, failed, sent }), allow, stop, start, openSettings };
}
