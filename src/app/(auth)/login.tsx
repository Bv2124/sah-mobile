import { zodResolver } from "@hookform/resolvers/zod";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Link } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormTextField } from "@/components/FormTextField";
import { Logo } from "@/components/brand/Logo";
import { Banner, Button, Card, LoaderOverlay, Screen, StatusScreen, Text, type InputRef } from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { MIN_TOUCH, colors, shadow, spacing } from "@/constants/theme";
import { applyApiError } from "@/utils/forms";

const schema = z.object({
  email: z.string().trim().min(1, "Enter your email."),
  password: z.string().min(1, "Enter your password."),
});
type Form = z.infer<typeof schema>;

export default function LoginScreen() {
  const { signIn, signedOutNotice, dismissSignedOutNotice } = useAuth();
  const passwordRef = useRef<InputRef>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await signIn(values.email, values.password);
    } catch (error) {
      setFormError(applyApiError(error, setError, ["email", "password"]));
    }
  });

  // The session ended on its own and the phone cleared what was saved: say so before showing the form.
  if (signedOutNotice) {
    return (
      <StatusScreen
        art="hourglass"
        title="Please sign in again"
        message={signedOutNotice}
        primary={{ label: "Sign in again", onPress: dismissSignedOutNotice }}
      />
    );
  }

  return (
    <Screen contentStyle={{ justifyContent: "center", gap: spacing.xl }}>
      <LoaderOverlay visible={isSubmitting} variant="login" label="Signing you in…" />
      <View style={styles.header}>
        <Logo size="lg" />
        <Text variant="heading" style={styles.welcome}>
          Welcome back
        </Text>
        <Text variant="small" style={styles.centerText}>
          Sign in to book, follow and manage your services.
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
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <FormTextField
          control={control}
          name="password"
          label="Password"
          ref={passwordRef}
          secure
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => void onSubmit()}
        />
        <Link href="/forgot-password" asChild>
          <Pressable accessibilityRole="link" accessibilityLabel="Forgot password?" hitSlop={6} style={styles.forgot}>
            <Text variant="label" style={styles.forgotText}>
              Forgot password?
            </Text>
          </Pressable>
        </Link>
        {formError ? <Banner tone="error">{formError}</Banner> : null}
        <Button label="Sign in" onPress={() => void onSubmit()} loading={isSubmitting} />
        <View style={styles.trust} accessible accessibilityLabel="Care you can count on">
          <Ionicons name="shield-checkmark" size={18} color={colors.teal} accessibilityElementsHidden importantForAccessibility="no" />
          <Text variant="small">Care you can count on</Text>
        </View>
      </Card>
      <Link href="/register" accessibilityRole="link" asChild>
        <Button label="New here? Create a client account" variant="secondary" />
      </Link>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: "center", gap: spacing.sm },
  welcome: { marginTop: spacing.lg },
  centerText: { textAlign: "center" },
  card: { ...shadow, padding: spacing.xl, gap: spacing.lg, borderRadius: 22 },
  forgot: { alignSelf: "flex-end", minHeight: MIN_TOUCH - 8, justifyContent: "center", marginTop: -spacing.sm },
  forgotText: { color: colors.teal, textDecorationLine: "underline" },
  trust: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, minHeight: MIN_TOUCH - 12 },
});
