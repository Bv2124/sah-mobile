import { useLocalSearchParams } from "expo-router";
import { ServiceDayView } from "@/components/service/ServiceDayView";

/** A technician's service: care notes, where, who, the six steps of the day and the next buttons. */
export default function TechnicianService() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ServiceDayView serviceId={id ?? ""} basePath="/technician" />;
}
