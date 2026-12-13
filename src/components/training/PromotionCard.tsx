import { StyleSheet, View } from "react-native";
import { errorMessage } from "@/api/errors";
import { Badge, Button, Card, Text } from "@/components/ui";
import { colors, radius, spacing } from "@/constants/theme";
import { usePromotionStatus } from "@/hooks/useTraining";
import { progressFraction, promotionSummary } from "./trainingText";

function Bar({ done, total }: { done: number; total: number }) {
  // The words above carry the meaning; the bar is only a picture of them.
  return (
    <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.fill, { width: `${Math.round(progressFraction(done, total) * 100)}%` }]} />
    </View>
  );
}

/** "Trainings 1 of 4 · Co-technician services 0 of 3", with what is still needed in one line. */
export function PromotionCard() {
  const status = usePromotionStatus();
  const data = status.data;

  return (
    <Card>
      <Text variant="title" accessibilityRole="header">
        Your progress
      </Text>
      {status.isPending ? (
        <Text variant="small" accessibilityLiveRegion="polite">
          Loading your progress…
        </Text>
      ) : data === undefined ? (
        <>
          <Text variant="error" accessibilityLiveRegion="polite">
            {errorMessage(status.error)}
          </Text>
          <Button label="Try again" variant="secondary" onPress={() => void status.refetch()} loading={status.isFetching} />
        </>
      ) : (
        <>
          <Text variant="label" accessibilityLabel={promotionSummary(data).counts.replace(/·/g, ",")}>
            {promotionSummary(data).counts}
          </Text>
          <Bar done={data.trainingsCompleted} total={data.trainingsTotal} />
          <Bar done={data.coTechCompleted} total={data.coTechNeeded} />
          {data.eligible ? <Badge label="Requirements met" tone="success" /> : null}
          <Text variant="small">{promotionSummary(data).note}</Text>
          {data.eligible ? null : data.reasons.map((reason) => <Text key={reason} variant="small">{"• " + reason}</Text>)}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.lightSage, overflow: "hidden", marginTop: spacing.xs },
  fill: { height: 8, borderRadius: radius.pill, backgroundColor: colors.teal },
});
