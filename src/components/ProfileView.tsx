import { zodResolver } from "@hookform/resolvers/zod";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { Alert, View } from "react-native";
import { z } from "zod";
import { FormTextField } from "@/components/FormTextField";
import { SyncCard } from "@/components/SyncCard";
import { Button, Card, Screen, Text } from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { ROLE_LABELS } from "@/constants/labels";
import { spacing } from "@/constants/theme";
import { useSyncCounts } from "@/hooks/useOffline";
import { isOfflineRole } from "@/offline/runtime";
import { signOutWarning } from "@/offline/syncText";
import { applyApiError } from "@/utils/forms";

const schema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z.string().min(1, "Enter a new password."),
    confirmPassword: z.string().min(1, "Type the new password again."),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "The two new passwords don't match.",
  });
type Form = z.infer<typeof schema>;
const FIELDS = ["currentPassword", "newPassword"] as const;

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
  const { user, signOut, changePassword } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const syncCounts = useSyncCounts();
  const {
    control,
    handleSubmit,
    setError,
    reset,
    formState: { isSubmitting },
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  if (!user) return null;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setDone(false);
    try {
      await changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword });
      reset();
      setDone(true);
    } catch (error) {
      setFormError(applyApiError(error, setError, FIELDS));
    }
  });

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

      <Card style={{ gap: spacing.md }}>
        <Text variant="title" accessibilityRole="header">Change password</Text>
        <FormTextField control={control} name="currentPassword" label="Current password" secure autoComplete="current-password" textContentType="password" />
        <FormTextField
          control={control}
          name="newPassword"
          label="New password"
          hint="At least 8 characters, with a letter and a number."
          secure
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <FormTextField control={control} name="confirmPassword" label="Confirm new password" secure autoComplete="new-password" textContentType="newPassword" />
        {formError ? (
          <Text variant="error" accessibilityLiveRegion="polite">
            {formError}
          </Text>
        ) : null}
        {done ? (
          <Text variant="label" accessibilityLiveRegion="polite">
            Your password has been changed. Your other devices have been signed out.
          </Text>
        ) : null}
        <Button label="Change password" onPress={() => void onSubmit()} loading={isSubmitting} />
      </Card>

      <Button label="Sign out" variant="secondary" loading={signingOut} onPress={onSignOut} />
    </Screen>
  );
}
