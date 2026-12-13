import { Redirect } from "expo-router";
import { useAuth } from "@/auth/AuthProvider";
import { NotificationsView } from "@/components/notifications/NotificationsView";
import { Loading } from "@/components/ui";

/** Everyone's notifications – the same screen for every role (the bell in each tab header opens it). */
export default function NotificationsScreen() {
  const { status } = useAuth();
  if (status === "loading") return <Loading />;
  if (status === "signedOut") return <Redirect href="/login" />;
  return <NotificationsView />;
}
