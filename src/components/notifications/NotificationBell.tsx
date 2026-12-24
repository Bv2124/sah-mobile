import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui";
import { MIN_TOUCH, colors, fontSize } from "@/constants/theme";
import { useUnreadCount } from "@/hooks/useNotifications";
import { bellLabel, unreadBadgeText } from "./notificationModel";

/** The bell in a tab's header: opens the notifications, with the number of unread ones as a badge (and in its spoken label). */
export function NotificationBell() {
  const router = useRouter();
  const count = useUnreadCount();
  const badge = unreadBadgeText(count);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={bellLabel(count)}
      hitSlop={8}
      onPress={() => router.push("/notifications")}
      style={styles.button}
    >
      <Ionicons name={count > 0 ? "notifications" : "notifications-outline"} size={26} color={colors.ink} />
      {badge ? (
        <View style={styles.badge} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text variant="label" style={styles.badgeText}>
            {badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: "center", justifyContent: "center", marginRight: 4 },
  // Heart red is for accents and warnings only (brand colours, CLAUDE.md): an unread count is exactly that.
  badge: {
    position: "absolute",
    top: 2,
    right: 0,
    minWidth: 22,
    minHeight: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    backgroundColor: colors.heart,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: colors.white, fontSize: fontSize.small, lineHeight: 18 },
});
