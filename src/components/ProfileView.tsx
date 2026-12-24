import { useState, type ReactNode } from "react";
import { Alert, View } from "react-native";
import { ChangePasswordCard } from "@/components/ChangePasswordCard";
import { SyncCard } from "@/components/SyncCard";
import { Button, Card, Screen, Text } from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { ROLE_LABELS } from "@/constants/labels";
import { useSyncCounts } from "@/hooks/useOffline";
import { isOfflineRole } from "@/offline/runtime";
import { signOutWarning } from "@/offline/syncText";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ gap: 2 }}>
      <Text variant="small">{label}</Text>
      <Text variant="body">{value}</Text>
    </View>
  );
}

/**
 * Shared by every Profile tab: who you are, change password, sign out. A role can add its own card under the details
 * (a trainee's promotion progress, a technician's training history) through `extra`.
 */
export function ProfileView({ extra }: { extra?: ReactNode }) {
  const { user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const syncCounts = useSyncCounts();

  if (!user) return null;

  const offlineRole = isOfflineRole(user.role);

  const doSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  // Signing out forgets what is saved on this phone, so say so first if some of it never reached S@H.
  const onSignOut = () => {
    const warning = offlineRole ? signOutWarning(syncCounts.waiting, syncCounts.failed) : null;
    if (!warning) {
      void doSignOut();
      return;
    }
    Alert.alert(warning.title, warning.message, [
      { text: "Go back", style: "cancel" },
      { text: "Sign out anyway", style: "destructive", onPress: () => void doSignOut() },
    ]);
  };

  return (
    <Screen edges={["left", "right"]}>
      <Card>
        <Text variant="heading">{user.name}</Text>
        <Row label="Role" value={ROLE_LABELS[user.role]} />
        <Row label="Email" value={user.email} />
        <Row label="Phone" value={user.phone} />
        <Row label="Region" value={user.region?.name ?? "Not set"} />
      </Card>

      {extra}

      {offlineRole ? <SyncCard /> : null}

      <ChangePasswordCard />

      <Button label="Sign out" variant="secondary" loading={signingOut} onPress={onSignOut} />
    </Screen>
  );
}
