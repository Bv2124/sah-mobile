import { useCallback, useRef, useState, type ComponentRef } from "react";
import type { View } from "react-native";

/**
 * Where a view starts on the screen, measured after it is laid out. A screen under a header needs this as the
 * keyboard offset on iOS (KeyboardAvoidingView counts from the view's own top, not the screen's), so a message box at
 * the bottom stays above the keyboard. Put `ref` and `onLayout` on a view that fills the screen below the header.
 */
export function useWindowTop() {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);
  const onLayout = useCallback(() => {
    ref.current?.measureInWindow((_x, y) => setTop(Math.max(0, Math.round(y))));
  }, []);
  return { ref, onLayout, top };
}
