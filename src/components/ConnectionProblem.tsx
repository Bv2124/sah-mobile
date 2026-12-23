import { StatusScreen } from "@/components/ui";
import type { ApiError } from "@/api/errors";

/**
 * Full-screen answer when S@H can't be reached while the app opens. The picture and words follow the cause:
 * no internet, S@H busy for a moment (503), or something else on S@H's side. "Try again" asks again.
 */
export function ConnectionProblemScreen({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  if (error.code === "NETWORK") {
    return (
      <StatusScreen
        art="offline"
        title="We couldn't reach the internet"
        message="Check your connection and try again."
        primary={{ label: "Try again", onPress: onRetry }}
      />
    );
  }
  if (error.status === 503) {
    return (
      <StatusScreen
        art="van"
        title="We'll be right back"
        message="S@H is busy for a moment. Please try again in a minute."
        primary={{ label: "Try again", onPress: onRetry }}
      />
    );
  }
  return (
    <StatusScreen
      art="toolbox"
      title="Something went wrong on our end"
      message={error.message}
      primary={{ label: "Try again", onPress: onRetry }}
    />
  );
}
