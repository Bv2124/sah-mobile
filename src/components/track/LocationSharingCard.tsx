import { Card, Button, Text } from "@/components/ui";
import { useLocationSharing } from "@/hooks/useLocationSharing";
import { useConnectionStatus } from "@/realtime/hooks";
import type { ServiceDetail } from "@/types/api";
import { SHARING_TEXT } from "./sharingModel";

/**
 * The technician's side of live location: explains why before the phone asks, says plainly when the client can see where
 * they are ("Sharing your location with the client"), and lets them stop. Shows nothing when there is nothing to share.
 */
export function LocationSharingCard({ service }: { service: ServiceDetail }) {
  const { state, allow, stop, start, openSettings } = useLocationSharing(service);
  const connection = useConnectionStatus();
  const T = SHARING_TEXT;

  switch (state) {
    case "off":
      return null;
    case "ask":
      return (
        <Card>
          <Text variant="title" accessibilityRole="header">
            {T.askTitle}
          </Text>
          <Text variant="body">{T.askBody}</Text>
          <Button label={T.askButton} onPress={allow} />
        </Card>
      );
    case "denied":
      return (
        <Card>
          <Text variant="title" accessibilityRole="header">
            {T.deniedTitle}
          </Text>
          <Text variant="body">{T.deniedBody}</Text>
          <Button label={T.deniedButton} onPress={allow} />
        </Card>
      );
    case "blocked":
      return (
        <Card>
          <Text variant="title" accessibilityRole="header">
            {T.deniedTitle}
          </Text>
          <Text variant="body">{T.blockedBody}</Text>
          <Button label={T.blockedButton} variant="secondary" onPress={openSettings} />
        </Card>
      );
    case "paused":
      return (
        <Card>
          <Text variant="title" accessibilityRole="header">
            {T.pausedTitle}
          </Text>
          <Text variant="body">{T.pausedBody}</Text>
        </Card>
      );
    case "unavailable":
      return (
        <Card>
          <Text variant="title" accessibilityRole="header">
            {T.unavailableTitle}
          </Text>
          <Text variant="body">{T.unavailableBody}</Text>
          <Button label={T.retryButton} variant="secondary" onPress={start} />
        </Card>
      );
    case "stopped":
      return (
        <Card>
          <Text variant="title" accessibilityRole="header">
            {T.stoppedTitle}
          </Text>
          <Text variant="body">{T.stoppedBody}</Text>
          <Button label={T.startAgainButton} variant="secondary" onPress={start} />
        </Card>
      );
    case "ended":
      return (
        <Card>
          <Text variant="title" accessibilityRole="header">
            {T.endedTitle}
          </Text>
        </Card>
      );
    case "starting":
    case "sharing":
      return (
        <Card accessibilityLiveRegion="polite">
          <Text variant="title" accessibilityRole="header">
            {state === "sharing" ? T.sharingTitle : T.startingTitle}
          </Text>
          <Text variant="body">{T.sharingBody}</Text>
          {connection === "offline" ? <Text variant="small">{T.offlineNote}</Text> : null}
          <Button label={T.stopButton} variant="secondary" onPress={stop} />
        </Card>
      );
  }
}
