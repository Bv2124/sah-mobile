import { useState } from "react";
import { Button, Card, Text } from "@/components/ui";
import { useSyncCounts } from "@/hooks/useOffline";
import { syncNow } from "@/offline/runtime";
import { syncResultText, syncStatusText } from "@/offline/syncText";

/** The Sync row on Profile for technicians and trainees: what is waiting, and a button to send it now. */
export function SyncCard() {
  const { waiting, failed } = useSyncCounts();
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const sync = async () => {
    setSyncing(true);
    setResult(null);
    try {
      setResult(syncResultText(await syncNow()));
    } catch {
      setResult("Something went wrong while syncing. Your changes are still saved on this phone.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Card>
      <Text variant="title" accessibilityRole="header">
        Sync
      </Text>
      <Text variant="body" accessibilityLiveRegion="polite">
        {syncStatusText(waiting, failed)}
      </Text>
      {result ? (
        <Text variant="small" accessibilityLiveRegion="polite">
          {result}
        </Text>
      ) : null}
      <Button label="Sync now" variant="secondary" onPress={() => void sync()} loading={syncing} />
    </Card>
  );
}
