import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "expo-router";
import { useState } from "react";
import { Linking, Platform, StyleSheet, View } from "react-native";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { forgotPassword } from "@/api/auth";
import { FormTextField } from "@/components/FormTextField";
import { Illustration } from "@/components/brand/Illustrations";
import { Logo } from "@/components/brand/Logo";
import { Banner, Button, Card, LoaderOverlay, Screen, Text, useToast } from "@/components/ui";
import { shadow, spacing } from "@/constants/theme";
import { applyApiError } from "@/utils/forms";

const schema = z.object({ email: z.string().trim().min(1, "Enter your email.") });
type Form = z.infer<typeof schema>;

/**
 * "Forgot password?": asks for an emailed link. The link opens a page of the S@H web portal (any browser), where the new
 * password is chosen – so the phone only needs this half. The confirmation reads the same whether or not the email has an
 * account: the app must never reveal who does.
 */
export default function ForgotPasswordScreen() {
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await forgotPassword(values.email);
      setSentTo(values.email);
    } catch (error) {
      setFormError(applyApiError(error, setError, ["email"]));
    }
  });

  async function openEmailApp() {
    try {
      // iOS opens the Mail inbox with "message:"; "mailto:" is the one every Android email app answers.
      await Linking.openURL(Platform.OS === "ios" ? "message://" : "mailto:");
    } catch {
      toast.show("info", "We couldn't open your email app. Open it yourself and look for our message.");
    }
  }

  if (sentTo) {
    return (
      <Screen contentStyle={{ justifyContent: "center", gap: spacing.xl }}>
        <Card style={styles.card}>
          <View style={styles.center} accessibilityLiveRegion="polite">
            <Illustration name="check" size={170} />
            <Text variant="heading" style={styles.centerText}>
              Check your inbox
            </Text>
            <Text variant="body" style={styles.centerText}>
              {`If ${sentTo} has an S@H account, we've sent a link to choose a new password. It works once and stops working after an hour.`}
            </Text>
            <Text variant="small" style={styles.centerText}>
              Open the link, choose your new password, then come back here and sign in. Nothing there? Check your spam folder.
            </Text>
          </View>
          <Button label="Open email app" onPress={() => void openEmailApp()} />
          <Link href="/login" asChild>
            <Button label="Back to sign in" variant="secondary" />
          </Link>
          <Button label="Use a different email" variant="ghost" onPress={() => setSentTo(null)} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen contentStyle={{ justifyContent: "center", gap: spacing.xl }}>
      <LoaderOverlay visible={isSubmitting} label="Sending your link…" />
      <View style={styles.center}>
        <Logo size="md" />
        <Text variant="heading" style={styles.title}>
          Forgot password?
        </Text>
        <Text variant="small" style={styles.centerText}>
          Enter your email and we&apos;ll send you a link to choose a new password.
        </Text>
      </View>
      <Card style={styles.card}>
        <FormTextField
          control={control}
          name="email"
          label="Email"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={() => void onSubmit()}
        />
        {formError ? <Banner tone="error">{formError}</Banner> : null}
        <Button label="Send reset link" onPress={() => void onSubmit()} loading={isSubmitting} />
      </Card>
      <Link href="/login" asChild>
        <Button label="Back to sign in" variant="secondary" />
      </Link>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", gap: spacing.sm },
  centerText: { textAlign: "center" },
  title: { marginTop: spacing.lg },
  card: { ...shadow, padding: spacing.xl, gap: spacing.lg, borderRadius: 22 },
});
