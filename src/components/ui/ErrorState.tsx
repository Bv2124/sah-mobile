import { NETWORK_MESSAGE } from "@/api/errors";
import { StatusView } from "./StatusView";

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

/**
 * "We couldn't load this", with a way to try again. When the reason is that the phone can't reach S@H at all
 * (the API client's NETWORK_MESSAGE) it shows the offline picture and says so; anything else gets the toolbox.
 */
export function ErrorState({ message, onRetry }: ErrorStateProps) {
  const offline = message === NETWORK_MESSAGE;
  return (
    <StatusView
      compact
      art={offline ? "offline" : "toolbox"}
      title={offline ? "We couldn't reach the internet" : "We couldn't load this"}
      message={offline ? "Check your connection and try again." : message}
      primary={onRetry ? { label: "Try again", onPress: onRetry } : undefined}
    />
  );
}
