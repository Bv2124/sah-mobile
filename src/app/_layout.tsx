import { QueryClientProvider, focusManager } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { queryClient } from "@/api/queryClient";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { ErrorState, Loading, Screen } from "@/components/ui";
import { colors } from "@/constants/theme";
import { useNotificationSync } from "@/hooks/useNotifications";
import { isOfflineRole, startOfflineRuntime } from "@/offline/runtime";
import { SocketProvider } from "@/realtime/SocketProvider";

// Shows a loading screen while the saved session is restored; if that can't be checked, offers a retry.
function AppGate() {
  const { status, restoreError, retryRestore } = useAuth();
  if (status === "loading") {
    if (restoreError) {
      return (
        <Screen contentStyle={{ justifyContent: "center" }}>
          <ErrorState message={restoreError.message} onRetry={retryRestore} />
        </Screen>
      );
    }
    return <Loading label="Opening S@H…" />;
  }
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="notifications"
        options={{
          headerShown: true,
          title: "Notifications",
          headerStyle: { backgroundColor: colors.paper },
          headerTintColor: colors.ink,
          headerTitleStyle: { fontWeight: "700" },
        }}
      />
    </Stack>
  );
}

// For technicians and trainees: sends the changes that were saved while offline – when the connection returns, when the
// app comes to the front, and once a minute – for as long as they are signed in.
function OfflineSync() {
  const { user } = useAuth();
  const userId = user && isOfflineRole(user.role) ? user.id : null;
  useEffect(() => {
    if (userId === null) return;
    return startOfflineRuntime(userId);
  }, [userId]);
  return null;
}

// Keeps the notification list and the bell current while signed in (live pushes, and a refresh after reconnecting).
function NotificationSync() {
  useNotificationSync();
  return null;
}

export default function RootLayout() {
  // TanStack Query only knows about browser tabs by default. On a phone, tell it when the app comes back to the
  // foreground so the open screens refresh. (On the web the browser's own tab focus already does this.)
  useEffect(() => {
    if (Platform.OS === "web") return;
    const subscription = AppState.addEventListener("change", (state) => focusManager.setFocused(state === "active"));
    return () => subscription.remove();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SocketProvider>
          <StatusBar style="dark" />
          <OfflineSync />
          <NotificationSync />
          <AppGate />
        </SocketProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
