import { useEffect, useMemo, useRef, useState, type ComponentType, type RefAttributes } from "react";
import { AccessibilityInfo, ActivityIndicator, Linking, StyleSheet, View } from "react-native";
import { WebView as NativeWebView, type WebViewMessageEvent, type WebViewProps } from "react-native-webview";
import { Button, Text } from "@/components/ui";
import { colors, radius, spacing } from "@/constants/theme";
import { MAP_SETTINGS } from "@/constants/map";
import { buildLeafletHtml } from "./leafletHtml";
import { encodeMapCommand, isValidPoint, parseMapEvent, type LatLng } from "./mapProtocol";

// react-native-webview 14 types its component as `WebView<P = undefined>` extending `Component<WebViewProps & P>`, and
// TypeScript 6 reduces `WebViewProps & undefined` to `never`, so no props type-check. This is the one place that says what
// the component really is: it takes WebViewProps and a ref with the two methods used here.
interface WebViewHandle {
  postMessage: (message: string) => void;
}
const WebView = NativeWebView as unknown as ComponentType<WebViewProps & RefAttributes<WebViewHandle>>;

export const MAP_FAILED_TEXT = "The map couldn't load. Check your internet connection and try again.";

interface Props {
  /** Where the service is (the home pin). */
  home: LatLng;
  /** The technician's latest position, or null before they have shared one. Moving it moves the marker – the map is not reloaded. */
  technician: (LatLng & { accuracy: number | null }) | null;
  height?: number;
  /** What the map shows, in words, for people who can't see it. */
  summary: string;
}

/** Only the map's own credit links may open, and only in the phone's browser – never inside the map page. */
function openCreditLink(url: string): void {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" && (MAP_SETTINGS.linkHosts as readonly string[]).includes(parsed.hostname)) {
      void Linking.openURL(url).catch(() => undefined);
    }
  } catch {
    // not a link we understand: ignore it
  }
}

/**
 * Leaflet + OpenStreetMap in a WebView (works in Expo Go, no API key). Shows a "Home" pin and, once there is one, a
 * "Technician" marker that moves as new positions arrive. The credit line ("© OpenStreetMap contributors") is always
 * shown. Needs a connection: the page and its tiles come from the internet.
 */
export function LeafletMap({ home, technician, height = 320, summary }: Props) {
  const webView = useRef<WebViewHandle>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const homeLat = home.lat;
  const homeLng = home.lng;
  const html = useMemo(() => buildLeafletHtml({ home: { lat: homeLat, lng: homeLng } }), [homeLat, homeLng]);

  // Send each new position to the page. A position that isn't a real place is not sent.
  const techLat = technician?.lat;
  const techLng = technician?.lng;
  const techAccuracy = technician?.accuracy ?? null;
  useEffect(() => {
    if (!ready) return;
    if (techLat !== undefined && techLng !== undefined && isValidPoint({ lat: techLat, lng: techLng })) {
      webView.current?.postMessage(encodeMapCommand({ type: "technician", lat: techLat, lng: techLng, accuracy: techAccuracy }));
    } else {
      webView.current?.postMessage(encodeMapCommand({ type: "clearTechnician" }));
    }
  }, [ready, techLat, techLng, techAccuracy]);

  // iOS has no live regions, so the failure is said out loud there.
  useEffect(() => {
    if (failed) AccessibilityInfo.announceForAccessibility(MAP_FAILED_TEXT);
  }, [failed]);

  const onMessage = (event: WebViewMessageEvent) => {
    const message = parseMapEvent(event.nativeEvent.data);
    if (message?.type === "ready") setReady(true);
    else if (message?.type === "error") setFailed(true);
  };

  const retry = () => {
    setFailed(false);
    setReady(false);
    setAttempt((n) => n + 1);
  };

  return (
    <View style={styles.wrap}>
      <View accessible={!failed} accessibilityLabel={failed ? undefined : summary} style={[styles.frame, { height }]}>
        {failed ? (
          <View style={styles.failed}>
            <Text variant="body" style={styles.failedText} accessibilityRole="alert" accessibilityLiveRegion="polite">
              {MAP_FAILED_TEXT}
            </Text>
            <Button label="Try again" variant="secondary" onPress={retry} />
          </View>
        ) : (
          <WebView
            key={attempt}
            ref={webView}
            source={{ html, baseUrl: MAP_SETTINGS.pageOrigin }}
            originWhitelist={["*"]}
            onMessage={onMessage}
            onError={() => setFailed(true)}
            onHttpError={() => setFailed(true)}
            onShouldStartLoadWithRequest={(request) => {
              if (request.url === "about:blank" || request.url.startsWith(MAP_SETTINGS.pageOrigin)) return true;
              openCreditLink(request.url);
              return false;
            }}
            javaScriptEnabled
            domStorageEnabled={false}
            setSupportMultipleWindows={false}
            allowFileAccess={false}
            mixedContentMode="never"
            allowsLinkPreview={false}
            nestedScrollEnabled
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={styles.web}
          />
        )}
        {!ready && !failed ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.failed]}>
            <ActivityIndicator color={colors.teal} />
            <Text variant="small">Loading the map…</Text>
          </View>
        ) : null}
      </View>
      <Text variant="small">{MAP_SETTINGS.attribution}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  frame: { borderRadius: radius.lg, overflow: "hidden", borderWidth: 1, borderColor: colors.lightSage, backgroundColor: colors.beige },
  web: { flex: 1, backgroundColor: colors.beige },
  failed: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, padding: spacing.lg },
  failedText: { textAlign: "center" },
});
