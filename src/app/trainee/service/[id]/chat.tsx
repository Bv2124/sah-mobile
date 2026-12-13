import { useLocalSearchParams } from "expo-router";
import { ChatScreen } from "@/components/chat/ChatScreen";

/** The chat of this service (shared screen: src/components/chat). */
export default function ServiceChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChatScreen serviceId={id ?? ""} />;
}
