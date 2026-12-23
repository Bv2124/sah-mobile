import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "expo-router";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormTextField } from "@/components/FormTextField";
import { Logo } from "@/components/brand/Logo";
import { Banner, Button, Screen, Text, type InputRef } from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { colors } from "@/constants/theme";
import { applyApiError } from "@/utils/forms";

// Only the checks a form needs; the API applies the real rules and its messages are shown next to the fields.
const schema = z
  .object({
    name: z.string().trim().min(1, "Enter your full name."),
    email: z.string().trim().min(1, "Enter your email."),
    phone: z.string().trim().min(1, "Enter your mobile number."),
    password: z.string().min(1, "Choose a password."),
    confirmPassword: z.string().min(1, "Type the password again."),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "The two passwords don't match.",
  });
type Form = z.infer<typeof schema>;
const FIELDS = ["name", "email", "phone", "password"] as const;

export default function RegisterScreen() {
  const { signUp } = useAuth();
  const emailRef = useRef<InputRef>(null);
  const phoneRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);
  const confirmRef = useRef<InputRef>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", phone: "", password: "", confirmPassword: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await signUp({ name: values.name.trim(), email: values.email.trim(), phone: values.phone.trim(), password: values.password });
    } catch (error) {
      setFormError(applyApiError(error, setError, FIELDS));
    }
  });

  return (
    <Screen>
      <Logo size="md" />
      <Text variant="heading">Create your account</Text>
      <Text variant="small">For clients who want to book services at home.</Text>
      <FormTextField control={control} name="name" label="Full name" autoComplete="name" textContentType="name" returnKeyType="next" onSubmitEditing={() => emailRef.current?.focus()} />
      <FormTextField
        control={control}
        name="email"
        label="Email"
        ref={emailRef}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => phoneRef.current?.focus()}
      />
      <FormTextField
        control={control}
        name="phone"
        label="Mobile number"
        hint="10 digits, for example 9876543210"
        ref={phoneRef}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <FormTextField
        control={control}
        name="password"
        label="Password"
        hint="At least 8 characters, with a letter and a number."
        ref={passwordRef}
        secure
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        onSubmitEditing={() => confirmRef.current?.focus()}
      />
      <FormTextField
        control={control}
        name="confirmPassword"
        label="Confirm password"
        ref={confirmRef}
        secure
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={() => void onSubmit()}
      />
      {formError ? <Banner tone="error">{formError}</Banner> : null}
      <Button label="Create account" onPress={() => void onSubmit()} loading={isSubmitting} />
      <Link href="/login" accessibilityRole="link" style={{ color: colors.teal, fontSize: 16, fontWeight: "600", paddingVertical: 14, textAlign: "center" }}>
        Already have an account? Sign in
      </Link>
    </Screen>
  );
}
