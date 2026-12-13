import { useEffect, useRef, type ReactNode } from "react";
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, type ScrollViewInstance } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius, spacing } from "@/constants/theme";

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Set to false while something is being sent: tapping outside or pressing Back then does nothing. */
  dismissible?: boolean;
  children: ReactNode;
}

// iOS moves the sheet while the keyboard slides in, Android once it is up. These are the events the sheet is lifted by.
const KEYBOARD_EVENTS =
  Platform.OS === "ios" ? (["keyboardWillShow", "keyboardWillHide"] as const) : (["keyboardDidShow", "keyboardDidHide"] as const);

/**
 * A sheet that rises from the bottom over a dimmed screen (the same look as CancelServiceModal), made to stay usable
 * with the keyboard open:
 * - Expo apps draw edge to edge on Android, so the window does not shrink for the keyboard. KeyboardAvoidingView with
 *   "padding" lifts the sheet above it on both platforms (the Modal covers the status and navigation bars too, so
 *   Android never resizes the window as well and the sheet is not lifted twice).
 * - The content scrolls, so a tall form still fits above the keyboard. When the keyboard shrinks the scroll area the
 *   bottom is shown, where the field being typed in and the Send button are. Tapping a button while typing works on
 *   the first tap, and dragging the content closes the keyboard.
 * - The bottom safe area is added only while the sheet touches the bottom of the screen, so there is no gap above the keyboard.
 */
export function BottomSheet({ visible, onClose, dismissible = true, children }: BottomSheetProps) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const keyboardOpen = useRef(false);

  useEffect(() => {
    const [show, hide] = KEYBOARD_EVENTS;
    const subscriptions = [
      Keyboard.addListener(show, () => {
        keyboardOpen.current = true;
      }),
      Keyboard.addListener(hide, () => {
        keyboardOpen.current = false;
      }),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  const close = () => {
    if (dismissible) onClose();
  };

  // Runs when the scroll area changes size, which is also how the keyboard opening shows up here.
  const showTheEndWhileTyping = () => {
    if (keyboardOpen.current) scrollRef.current?.scrollToEnd({ animated: true });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Close"
          accessibilityState={{ disabled: !dismissible }}
          onPress={close}
        />
        <SafeAreaView edges={["bottom"]} style={styles.sheet} accessibilityViewIsModal onAccessibilityEscape={close}>
          <ScrollView
            ref={scrollRef}
            onLayout={showTheEndWhileTyping}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    maxHeight: "90%",
  },
  content: { padding: spacing.lg, gap: spacing.md },
});
