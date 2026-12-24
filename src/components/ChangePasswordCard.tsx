import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormTextField } from "@/components/FormTextField";
import { Button, Card, Text } from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { spacing } from "@/constants/theme";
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

/** The change-password form: on every Profile tab, and on its own for someone still on a temporary password. */
export function ChangePasswordCard({ title = "Change password", currentLabel = "Current password" }: { title?: string; currentLabel?: string }) {
  const { changePassword } = useAuth();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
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

  return (
    <Card style={{ gap: spacing.md }}>
      <Text variant="title" accessibilityRole="header">{title}</Text>
      <FormTextField control={control} name="currentPassword" label={currentLabel} secure autoComplete="current-password" textContentType="password" />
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
  );
}
