import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { Badge, Button, Card, Text } from "@/components/ui";
import { spacing } from "@/constants/theme";
import { useServiceSync } from "@/hooks/useOffline";
import { discardItem, retryItem } from "@/offline/runtime";
import { ACTION_WORDS, type OutboxItem } from "@/offline/types";

/** One action the API refused: what it was, why, and the two things that can be done about it. */
function FailedRow({ item }: { item: OutboxItem }) {
  const [working, setWorking] = useState<"retry" | "retry-no-time" | "discard" | null>(null);

  const retry = async (withoutTime = false) => {
    setWorking(withoutTime ? "retry-no-time" : "retry");
    try {
      await retryItem(item, { withoutTime });
    } finally {
      setWorking(null);
    }
  };

  const discard = () => {
    Alert.alert("Discard this change?", `"${ACTION_WORDS[item.type]}" will not be sent. The service will show what S@H has.`, [
      { text: "Keep it", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: () => {
          setWorking("discard");
          void discardItem(item).finally(() => setWorking(null));
        },
      },
    ]);
  };

  return (
    <View style={styles.failed} accessible={false}>
      <Text variant="label">{ACTION_WORDS[item.type]}</Text>
      <Text variant="error" accessibilityLiveRegion="polite">
        {`Couldn't sync: ${item.lastError ?? "S@H couldn't accept this change."}`}
      </Text>
      {item.timeRejected ? (
        <Text variant="small">
          You can send it without the time you tapped. S@H will then record the time it arrives instead.
        </Text>
      ) : null}
      <View style={styles.buttons}>
        {item.timeRejected ? (
          <Button
            label="Retry without time"
            onPress={() => void retry(true)}
            loading={working === "retry-no-time"}
            disabled={working !== null}
            style={styles.button}
          />
        ) : (
          <Button label="Retry" onPress={() => void retry()} loading={working === "retry"} disabled={working !== null} style={styles.button} />
        )}
        <Button
          label="Discard"
          variant="secondary"
          accessibilityLabel={`Discard: ${ACTION_WORDS[item.type]}`}
          onPress={discard}
          loading={working === "discard"}
          disabled={working !== null}
          style={styles.button}
        />
      </View>
    </View>
  );
}

/**
 * "Waiting to sync": the changes on this service that are saved on the phone and not yet at S@H, and – for any the API
 * refused – the reason, with Retry and Discard. Nothing at all when everything is synced.
 */
export function SyncStatusCard({ serviceId }: { serviceId: string }) {
  const { waiting, failed } = useServiceSync(serviceId);
  if (waiting.length === 0 && failed.length === 0) return null;

  return (
    <Card>
      {waiting.length > 0 ? (
        <View style={styles.group}>
          <Badge label="Waiting to sync" tone="warning" />
          <Text variant="small">
            {waiting.length === 1 ? "This change is" : "These changes are"} saved on this phone and will be sent as soon as there is a connection.
          </Text>
          <View accessibilityRole="list" style={styles.list}>
            {waiting.map((item) => (
              <Text key={item.id} variant="body">
                • {ACTION_WORDS[item.type]}
              </Text>
            ))}
          </View>
        </View>
      ) : null}
      {failed.map((item) => (
        <FailedRow key={item.id} item={item} />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  list: { gap: spacing.xs },
  failed: { gap: spacing.sm },
  buttons: { flexDirection: "row", gap: spacing.sm },
  button: { flex: 1 },
});
