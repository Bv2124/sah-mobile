import { useMemo, type ComponentType } from "react";
import { StyleSheet, View } from "react-native";
import { WebView as NativeWebView, type WebViewMessageEvent, type WebViewProps } from "react-native-webview";
import { CHECKOUT } from "@/constants/payments";
import { colors } from "@/constants/theme";
import type { PaymentOrder } from "@/types/api";
import { buildCheckoutHtml } from "./checkoutHtml";
import { isAllowedCheckoutUrl, parseCheckoutEvent, type CheckoutEvent } from "./checkoutProtocol";

// react-native-webview 14's types reduce to `never` under this TypeScript (see components/map/LeafletMap.tsx); this is the one
// place that says what the component really is: it takes WebViewProps.
const WebView = NativeWebView as unknown as ComponentType<WebViewProps>;

interface Props {
  order: PaymentOrder;
  /** Everything the checkout page reports, already checked (./checkoutProtocol.ts). */
  onEvent: (event: CheckoutEvent) => void;
}

/**
 * Razorpay Checkout in a WebView (works in Expo Go – no native module). It opens for the order straight away and reports
 * what happened. It only loads the checkout page and secure (https) pages; the result is never trusted by itself – the
 * server checks it (hooks/usePayments.ts → POST /payments/:serviceId/verify).
 */
export function RazorpayCheckout({ order, onEvent }: Props) {
  const html = useMemo(() => buildCheckoutHtml({ order }), [order]);

  const onMessage = (event: WebViewMessageEvent) => {
    const parsed = parseCheckoutEvent(event.nativeEvent.data);
    if (parsed) onEvent(parsed);
  };

  return (
    <View style={styles.frame} accessibilityLabel="Secure payment page">
      <WebView
        source={{ html, baseUrl: CHECKOUT.pageOrigin }}
        originWhitelist={["https://*", "about:blank"]}
        onMessage={onMessage}
        onError={() => onEvent({ type: "error", reason: "load" })}
        onShouldStartLoadWithRequest={(request) => isAllowedCheckoutUrl(request.url)}
        javaScriptEnabled
        domStorageEnabled
        // Bank pages open in this same view, not in new windows the app can't see.
        setSupportMultipleWindows={false}
        allowFileAccess={false}
        mixedContentMode="never"
        allowsLinkPreview={false}
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: colors.paper },
  web: { flex: 1, backgroundColor: colors.paper },
});
