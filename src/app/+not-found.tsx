import { useRouter } from "expo-router";
import { StatusScreen } from "@/components/ui";

/** Any address the app doesn't have (an old link, a mistyped one). */
export default function NotFound() {
  const router = useRouter();
  return (
    <StatusScreen
      art="house"
      title="Page not found"
      message="We couldn't find what you were looking for."
      primary={{ label: "Go to home", onPress: () => router.replace("/") }}
    />
  );
}
