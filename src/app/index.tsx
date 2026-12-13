import { Redirect } from "expo-router";
import { useAuth } from "@/auth/AuthProvider";
import { StaffNotice } from "@/components/StaffNotice";
import { Loading } from "@/components/ui";

// Sends each person to their own part of the app, by role (docs/SPEC.md §2).
export default function Index() {
  const { status, user } = useAuth();
  if (status === "loading") return <Loading />;
  if (status === "signedOut" || !user) return <Redirect href="/login" />;
  switch (user.role) {
    case "CLIENT":
      return <Redirect href="/client" />;
    case "TECHNICIAN":
      return <Redirect href="/technician" />;
    case "TRAINEE":
      return <Redirect href="/trainee" />;
    default:
      return <StaffNotice />; // ADMIN or COORDINATOR
  }
}
