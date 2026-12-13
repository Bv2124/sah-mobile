import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Card, Screen, Text } from "@/components/ui";

/** Admins and coordinators use the web portal, not the phone app (docs/SPEC.md §2). */
export function StaffNotice() {
  const { user, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  return (
    <Screen contentStyle={{ justifyContent: "center" }}>
      <Card>
        <Text variant="heading">Please use the S@H web portal</Text>
        <Text variant="body">
          {user ? `${user.name}, your` : "Your"} account is set up for the web portal. The phone app is for clients, technicians and trainees.
        </Text>
      </Card>
      <Button
        label="Sign out"
        variant="secondary"
        loading={busy}
        onPress={async () => {
          setBusy(true);
          await signOut();
        }}
      />
    </Screen>
  );
}
