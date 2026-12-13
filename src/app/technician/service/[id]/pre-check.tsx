import { useLocalSearchParams } from "expo-router";
import { ChecklistView } from "@/components/service/ChecklistView";

export default function TechnicianPreCheck() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChecklistView serviceId={id ?? ""} phase="PRE" />;
}
