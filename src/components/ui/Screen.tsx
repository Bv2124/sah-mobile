import type { ReactElement, ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type RefreshControlProps, type ViewStyle } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { colors, spacing } from "@/constants/theme";

interface ScreenProps {
  children: ReactNode;
  /** Scroll the content (default true). Use false for screens that manage their own list. */
  scroll?: boolean;
  /** Which screen edges to keep clear of notches and bars. Tabs and headers already cover the top/bottom. */
  edges?: Edge[];
  contentStyle?: ViewStyle;
  /** Pull-to-refresh, for scrolling screens. */
  refreshControl?: ReactElement<RefreshControlProps>;
  /** iOS: how far below the top of the window this screen starts (a header sits above it). See hooks/useWindowTop. */
  keyboardVerticalOffset?: number;
}

/** Safe-area, keyboard-aware screen with the paper background. */
export function Screen({
  children,
  scroll = true,
  edges = ["top", "left", "right", "bottom"],
  contentStyle,
  refreshControl,
  keyboardVerticalOffset = 0,
}: ScreenProps) {
  return (
    <SafeAreaView edges={edges} style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={keyboardVerticalOffset}
      >
        {scroll ? (
          <ScrollView
            contentContainerStyle={[styles.content, contentStyle]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            refreshControl={refreshControl}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.content, styles.flex, contentStyle]}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg, flexGrow: 1 },
});
