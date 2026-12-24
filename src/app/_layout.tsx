import { Lora_600SemiBold } from "@expo-google-fonts/lora/600SemiBold";
import { Lora_700Bold } from "@expo-google-fonts/lora/700Bold";
import { useFonts } from "@expo-google-fonts/lora/useFonts";
import { QueryClientProvider, focusManager } from "@tanstack/react-query";
import { Stack, type ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { queryClient } from "@/api/queryClient";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { BrandLoading, ToastProvider, WorkOverlay } from "@/components/ui";
import { AppErrorScreen } from "@/components/AppErrorScreen";
import { FirstPasswordScreen } from "@/components/FirstPasswordScreen";
import { ConnectionProblemScreen } from "@/components/ConnectionProblem";
import { colors } from "@/constants/theme";
import { useNotificationSync } from "@/hooks/useNotifications";
import { isOfflineRole, startOfflineRuntime } from "@/offline/runtime";
import { SocketProvider } from "@/realtime/SocketProvider";

// Keep the opening picture up until the heading font is ready, so the first screen never flashes in another font.
void SplashScreen.preventAutoHideAsync();

/**
 * Expo Router's app-wide error boundary: if anything in the app throws while drawing, this friendly screen replaces it
 * (instead of a blank screen) and "Try again" draws the app again. Details go to reportError, never to the person.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <AppErrorScreen error={error} retry={retry} />;
}

// Shows a loading screen while the saved session is restored; if that can't be checked, offers a retry.
function AppGate() {
  const { status, user, restoreError, retryRestore } = useAuth();
  if (status === "loading") {
    if (restoreError) {
      return <ConnectionProblemScreen error={restoreError} onRetry={retryRestore} />;
    }
    return <BrandLoading label="Opening S@H…" />;
  }
  // Nothing else works on a temporary password (the API refuses it), so that screen stands in for the whole app.
  if (status === "signedIn" && user?.mustChangePassword) return <FirstPasswordScreen />;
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
  const userId = user && !user.mustChangePassword && isOfflineRole(user.role) ? user.id : null;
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

  const [fontsReady, fontError] = useFonts({ Lora_600SemiBold, Lora_700Bold });
  const ready = fontsReady || fontError !== null; // if the font can't load, carry on with the phone's own serif
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SocketProvider>
          <ToastProvider>
            <StatusBar style="dark" />
            <OfflineSync />
            <NotificationSync />
            <AppGate />
            <WorkOverlay />
          </ToastProvider>
        </SocketProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
