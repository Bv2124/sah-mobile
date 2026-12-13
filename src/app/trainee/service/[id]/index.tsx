import { useLocalSearchParams } from "expo-router";
import { ServiceDayView } from "@/components/service/ServiceDayView";

/**
 * A trainee's service. On a sample service they lead, it is the whole service day (the same screen a technician
 * uses); on a service where they are co-technician it is read-only. The API decides which, through `myRole`.
 */
export default function TraineeService() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ServiceDayView serviceId={id ?? ""} basePath="/trainee" />;
}
