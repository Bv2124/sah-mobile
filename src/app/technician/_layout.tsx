import { Stack } from "expo-router";
import { RoleGate } from "@/auth/RoleGate";
import { colors } from "@/constants/theme";

export default function TechnicianLayout() {
  return (
    <RoleGate role="TECHNICIAN">
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.paper },
          headerTintColor: colors.ink,
          headerTitleStyle: { fontWeight: "700" },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="availability" options={{ title: "My availability" }} />
        <Stack.Screen name="service/[id]/index" options={{ title: "Service details" }} />
        <Stack.Screen name="service/[id]/pre-check" options={{ title: "Pre-work check" }} />
        <Stack.Screen name="service/[id]/post-check" options={{ title: "Post-work check" }} />
        <Stack.Screen name="service/[id]/chat" options={{ title: "Chat" }} />
      </Stack>
    </RoleGate>
  );
}
