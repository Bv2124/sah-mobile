import { Redirect, Stack } from "expo-router";
import { useAuth } from "@/auth/AuthProvider";

export default function AuthLayout() {
  const { status } = useAuth();
  if (status === "signedIn") return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
