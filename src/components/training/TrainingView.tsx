import { useState } from "react";
import { RefreshControl, View } from "react-native";
import { errorMessage } from "@/api/errors";
import { Button, Card, ErrorState, Loading, Screen, Text } from "@/components/ui";
import { colors, spacing } from "@/constants/theme";
import { useTraining } from "@/hooks/useTraining";
import { TrainingCard } from "./TrainingCard";

type Training = ReturnType<typeof useTraining>;

function Section({ title, training, emptyTitle, emptyMessage }: { title: string; training: Training; emptyTitle: string; emptyMessage: string }) {
  return (
    <View style={{ gap: spacing.md }}>
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      {training.items.length === 0 ? (
        <Card>
          <Text variant="label">{emptyTitle}</Text>
          <Text variant="small">{emptyMessage}</Text>
        </Card>
      ) : (
        training.items.map((item) => <TrainingCard key={item.id} item={item} />)
      )}
      {training.hasNextPage ? (
        <Button label="Show more" variant="secondary" loading={training.isFetchingNextPage} onPress={() => void training.fetchNextPage()} />
      ) : null}
      {training.isFetchNextPageError ? <Text variant="error">{errorMessage(training.error)}</Text> : null}
    </View>
  );
}

/** The trainee's Training tab: what is coming up, then what is done. */
export function TrainingView() {
  const upcoming = useTraining("SCHEDULED");
  const done = useTraining("COMPLETED");
  const [pulling, setPulling] = useState(false);

  if (upcoming.isPending || done.isPending) return <Loading label="Loading your training…" />;

  // A refresh that fails keeps showing what we last knew; only a first load that failed replaces the screen.
  const failed = upcoming.data === undefined ? upcoming : done.data === undefined ? done : null;
  if (failed) {
    return (
      <Screen edges={["left", "right"]} contentStyle={{ justifyContent: "center" }}>
        <ErrorState
          message={errorMessage(failed.error)}
          onRetry={() => {
            void upcoming.refetch();
            void done.refetch();
          }}
        />
      </Screen>
    );
  }

  const refresh = () => {
    setPulling(true);
    void Promise.all([upcoming.refetch(), done.refetch()]).finally(() => setPulling(false));
  };

  return (
    <Screen
      edges={["left", "right"]}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={colors.teal} colors={[colors.teal]} />}
    >
      {upcoming.isError || done.isError ? (
        <Text variant="error">{errorMessage(upcoming.error ?? done.error) + " Pull down to try again."}</Text>
      ) : null}
      <Section
        title="Upcoming training"
        training={upcoming}
        emptyTitle="Nothing is scheduled right now"
        emptyMessage="When a coordinator schedules your next training, it appears here."
      />
      <Section
        title="Completed training"
        training={done}
        emptyTitle="No completed training yet"
        emptyMessage="Training you finish appears here, with the date."
      />
    </Screen>
  );
}
