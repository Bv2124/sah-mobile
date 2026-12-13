import { View } from "react-native";
import { Badge, Card, Text } from "@/components/ui";
import type { TrainingAssignmentItem } from "@/types/api";
import { TRAINING_STATUS_LABELS, durationText, trainingSpoken, trainingWhen } from "./trainingText";

/** One training: the module, when it is (or was), how long it takes, and its status in words. */
export function TrainingCard({ item }: { item: TrainingAssignmentItem }) {
  const done = item.status === "COMPLETED";
  return (
    <Card accessible accessibilityLabel={item.description ? `${trainingSpoken(item)}. ${item.description}` : trainingSpoken(item)}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <Text variant="title" style={{ flex: 1 }}>
          {item.title}
        </Text>
        <Badge label={TRAINING_STATUS_LABELS[item.status]} tone={done ? "success" : "info"} />
      </View>
      <Text variant="body">{trainingWhen(item)}</Text>
      <Text variant="small">{durationText(item.durationMinutes)}</Text>
      {item.description ? <Text variant="small">{item.description}</Text> : null}
    </Card>
  );
}
