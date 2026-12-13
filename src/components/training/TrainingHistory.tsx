import { View } from "react-native";
import { errorMessage } from "@/api/errors";
import { Button, Card, Text } from "@/components/ui";
import { spacing } from "@/constants/theme";
import { useTraining } from "@/hooks/useTraining";
import { durationText, trainingWhen } from "./trainingText";

/** On a technician's Profile: the training modules they have completed, newest first. */
export function TrainingHistory() {
  const history = useTraining("COMPLETED");

  return (
    <Card style={{ gap: spacing.md }}>
      <Text variant="title" accessibilityRole="header">
        Training history
      </Text>
      {history.isPending ? (
        <Text variant="small" accessibilityLiveRegion="polite">
          Loading your training…
        </Text>
      ) : history.data === undefined ? (
        <>
          <Text variant="error" accessibilityLiveRegion="polite">
            {errorMessage(history.error)}
          </Text>
          <Button label="Try again" variant="secondary" onPress={() => void history.refetch()} loading={history.isFetching} />
        </>
      ) : history.items.length === 0 ? (
        <Text variant="small">No completed training yet.</Text>
      ) : (
        <>
          {history.items.map((item) => (
            <View
              key={item.id}
              accessible
              accessibilityLabel={`${item.title}, ${trainingWhen(item)}, ${durationText(item.durationMinutes)}`}
              style={{ gap: 2 }}
            >
              <Text variant="body">{item.title}</Text>
              <Text variant="small">
                {trainingWhen(item)} · {durationText(item.durationMinutes)}
              </Text>
            </View>
          ))}
          {history.hasNextPage ? (
            <Button label="Show more" variant="secondary" loading={history.isFetchingNextPage} onPress={() => void history.fetchNextPage()} />
          ) : null}
        </>
      )}
    </Card>
  );
}
