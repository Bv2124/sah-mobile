import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Platform, StyleSheet, useAnimatedValue, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { spacing } from "@/constants/theme";
import { Banner, type BannerTone } from "./Banner";

interface ToastApi {
  /** A short message that fades away by itself after a few seconds. */
  show: (tone: BannerTone, message: string) => void;
}

const ToastContext = createContext<ToastApi>({ show: () => {} });

/** `const toast = useToast(); toast.show("error", "Couldn't open the map.")`. Does nothing outside a ToastProvider. */
export const useToast = (): ToastApi => useContext(ToastContext);

const SHOW_FOR_MS = 4500;

/** Draws one toast at the top of the screen, above everything; a new one replaces the one showing. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; tone: BannerTone; message: string } | null>(null);
  const opacity = useAnimatedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const counter = useRef(0);
  const insets = useSafeAreaInsets();

  const hide = useCallback(() => {
    Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setToast(null);
    });
  }, [opacity]);

  const show = useCallback(
    (tone: BannerTone, message: string) => {
      if (timer.current) clearTimeout(timer.current);
      counter.current += 1;
      setToast({ id: counter.current, tone, message });
      // iOS has no live regions, so say it out loud there.
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(message);
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
      timer.current = setTimeout(hide, SHOW_FOR_MS);
    },
    [hide, opacity],
  );

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const api = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? (
        <Animated.View pointerEvents="none" style={[styles.host, { top: insets.top + spacing.sm, opacity }]}>
          <View style={styles.card}>
            <Banner tone={toast.tone}>{toast.message}</Banner>
          </View>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: spacing.lg, right: spacing.lg, zIndex: 100 },
  card: {
    borderRadius: 16,
    shadowColor: "#34503F",
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
