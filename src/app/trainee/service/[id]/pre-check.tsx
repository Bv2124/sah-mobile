import { useLocalSearchParams } from "expo-router";
import { ChecklistView } from "@/components/service/ChecklistView";

export default function TraineePreCheck() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChecklistView serviceId={id ?? ""} phase="PRE" />;
}
