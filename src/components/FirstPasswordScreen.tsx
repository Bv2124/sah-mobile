import { ChangePasswordCard } from "@/components/ChangePasswordCard";
import { Button, Screen, Text } from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { spacing } from "@/constants/theme";

/** Shown instead of the app while someone is still on the temporary password staff gave them. */
export function FirstPasswordScreen() {
  const { signOut } = useAuth();
  return (
    <Screen contentStyle={{ justifyContent: "center", gap: spacing.lg }}>
      <Text variant="heading" accessibilityRole="header">Choose your own password</Text>
      <Text variant="body">You signed in with a temporary password. Choose your own to start using S@H.</Text>
      <ChangePasswordCard title="Your new password" currentLabel="Temporary password" />
      <Button label="Sign out" variant="secondary" onPress={() => void signOut()} />
    </Screen>
  );
}
