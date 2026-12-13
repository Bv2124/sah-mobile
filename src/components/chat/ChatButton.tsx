import { Button } from "@/components/ui";
import { usePushOnce } from "@/hooks/usePushOnce";
import type { ServiceDetail } from "@/types/api";
import { CHAT_BUTTON_LABEL, chatAccess } from "./chatAccess";

interface Props {
  service: Pick<ServiceDetail, "id" | "status" | "allowedActions" | "primary">;
  /** Where this role's service screens live. */
  basePath: "/client" | "/technician" | "/trainee";
}

/** Opens the service's chat: "Chat" while it is open (the API allows it), "View chat history" once it has ended. Nothing otherwise. */
export function ChatButton({ service, basePath }: Props) {
  const open = usePushOnce();
  const access = chatAccess(service);
  if (access === "none") return null;
  return (
    <Button
      label={CHAT_BUTTON_LABEL[access]}
      variant="secondary"
      accessibilityLabel={access === "write" ? "Open the chat for this service" : "View chat history of this service"}
      onPress={() => open(`${basePath}/service/${service.id}/chat`)}
    />
  );
}
