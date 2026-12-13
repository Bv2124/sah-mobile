import { useLocalSearchParams } from "expo-router";
import { ChecklistView } from "@/components/service/ChecklistView";

export default function TechnicianPostCheck() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChecklistView serviceId={id ?? ""} phase="POST" />;
}
