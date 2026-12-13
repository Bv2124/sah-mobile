import { View } from "react-native";
import { ServiceLoadError } from "@/components/service/ServiceDayView";
import { isNotFound } from "@/components/service/viewHelpers";
import { Loading, Screen } from "@/components/ui";
import { useService } from "@/hooks/useServices";
import { useWindowTop } from "@/hooks/useWindowTop";
import { ChatThread } from "./ChatThread";

/**
 * The chat page of one service, the same for the client, the technician and the trainee (their route files are one
 * line each). Whether they can write comes from the service's `allowedActions`; when it has ended the history stays
 * readable and says so.
 */
export function ChatScreen({ serviceId }: { serviceId: string }) {
  const service = useService(serviceId);
  const { ref, onLayout, top } = useWindowTop();
  if (service.isPending) return <Loading label="Loading the service…" />;

  const s = service.data;
  if (s === undefined || isNotFound(service.error)) {
    return <ServiceLoadError error={service.error} onRetry={() => void service.refetch()} />;
  }

  return (
    <View ref={ref} onLayout={onLayout} style={{ flex: 1 }}>
      <Screen scroll={false} edges={["left", "right", "bottom"]} contentStyle={{ padding: 0, gap: 0 }} keyboardVerticalOffset={top}>
        <ChatThread serviceId={s.id} canWrite={s.allowedActions.includes("chat")} />
      </Screen>
    </View>
  );
}
