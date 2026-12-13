import { Stack } from "expo-router";
import { RoleGate } from "@/auth/RoleGate";
import { colors } from "@/constants/theme";

export default function ClientLayout() {
  return (
    <RoleGate role="CLIENT">
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.paper },
          headerTintColor: colors.ink,
          headerTitleStyle: { fontWeight: "700" },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="service/[id]/index" options={{ title: "Service details" }} />
        <Stack.Screen name="service/[id]/review" options={{ title: "Leave a review" }} />
        <Stack.Screen name="service/[id]/chat" options={{ title: "Chat" }} />
        <Stack.Screen name="service/[id]/track" options={{ title: "Track technician" }} />
        <Stack.Screen name="service/[id]/pay" options={{ title: "Pay" }} />
      </Stack>
    </RoleGate>
  );
}
