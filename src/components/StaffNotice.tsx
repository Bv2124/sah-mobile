import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { StatusScreen } from "@/components/ui";

/** Admins and coordinators use the web portal, not the phone app (docs/SPEC.md §2). */
export function StaffNotice() {
  const { user, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  return (
    <StatusScreen
      art="shield"
      title="Please use the S@H web portal"
      message={`${user ? `${user.name}, your` : "Your"} account is set up for the web portal. The phone app is for clients, technicians and trainees.`}
      primary={{
        label: "Sign out",
        loading: busy,
        onPress: async () => {
          setBusy(true);
          await signOut();
        },
      }}
    />
  );
}
