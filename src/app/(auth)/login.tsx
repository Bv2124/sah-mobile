import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "expo-router";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormTextField } from "@/components/FormTextField";
import { Button, Screen, Text, type InputRef } from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { colors } from "@/constants/theme";
import { applyApiError } from "@/utils/forms";

const schema = z.object({
  email: z.string().trim().min(1, "Enter your email."),
  password: z.string().min(1, "Enter your password."),
});
type Form = z.infer<typeof schema>;

export default function LoginScreen() {
  const { signIn } = useAuth();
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

  return (
    <Screen contentStyle={{ justifyContent: "center" }}>
      <Text variant="display">S@H</Text>
      <Text variant="body" style={{ marginTop: -8 }}>
        Service at Home
      </Text>
      <Text variant="heading">Sign in</Text>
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
      {formError ? (
        <Text variant="error" accessibilityLiveRegion="polite">
          {formError}
        </Text>
      ) : null}
      <Button label="Sign in" onPress={() => void onSubmit()} loading={isSubmitting} />
      <Link href="/register" accessibilityRole="link" style={{ color: colors.teal, fontSize: 16, fontWeight: "600", paddingVertical: 14, textAlign: "center" }}>
        New here? Create a client account
      </Link>
    </Screen>
  );
}
