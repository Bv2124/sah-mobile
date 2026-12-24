import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useMemo, type ComponentProps } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { errorMessage } from "@/api/errors";
import { useAuth } from "@/auth/AuthProvider";
import { Badge, Button, EmptyState, ErrorState, Loading, Screen, Text, useToast } from "@/components/ui";
import { colors, radius, spacing } from "@/constants/theme";
import { useNow } from "@/hooks/useNow";
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotificationList, useUnreadCount } from "@/hooks/useNotifications";
import type { AppNotification } from "@/types/api";
import { notificationKind, notificationLabel, serviceRoute, whenText, type NotificationKind } from "./notificationModel";

type IconName = ComponentProps<typeof Ionicons>["name"];

const ICONS: Record<NotificationKind, IconName> = {
  reminder: "alarm-outline",
  noShow: "alert-circle-outline",
  assignment: "person-add-outline",
  progress: "pulse-outline",
  request: "help-buoy-outline",
  payment: "card-outline",
  review: "star-outline",
  training: "school-outline",
  account: "ribbon-outline",
  other: "notifications-outline",
};

const Separator = () => <View style={{ height: spacing.sm }} />;

function Row({ item, now, onPress }: { item: AppNotification; now: Date; onPress: () => void }) {
  const unread = !item.readAt;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={notificationLabel(item, now)}
      onPress={onPress}
      style={({ pressed }) => [styles.row, unread && styles.rowUnread, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Ionicons name={ICONS[notificationKind(item.type)]} size={22} color={colors.ink} />
      </View>
      <View style={styles.text}>
        <View style={styles.titleLine}>
          <Text variant="body" style={[styles.title, unread && styles.titleUnread]}>
            {item.title}
          </Text>
          {unread ? <Badge label="New" tone="info" /> : null}
        </View>
        <Text variant="small">{item.body}</Text>
        <Text variant="small" style={styles.when}>
          {whenText(item.createdAt, now)}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * Every notification, newest first. Tapping one marks it read and opens the service it is about. New ones arrive at the
 * top by themselves (hooks/useNotifications.ts); pull down to check again.
 */
export function NotificationsView() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const list = useNotificationList();
  const unread = useUnreadCount();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const now = useNow(60_000);
  const items = useMemo(() => list.data?.pages.flatMap((page) => page.items) ?? [], [list.data]);

  const open = (item: AppNotification) => {
    if (!item.readAt) markRead.mutate(item.id);
    const route = serviceRoute(user?.role, item.serviceId);
    if (route) router.push(route as never);
  };

  return (
    <Screen scroll={false} edges={["left", "right"]}>
      {list.isPending ? (
        <Loading label="Loading your notifications…" />
      ) : list.isError && items.length === 0 ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : (
        <>
        {list.isError ? <Text variant="error">{errorMessage(list.error) + " Pull down to try again."}</Text> : null}
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <Row item={item} now={now} onPress={() => open(item)} />}
          ItemSeparatorComponent={Separator}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: spacing.xl }}
          refreshControl={
            <RefreshControl
              refreshing={list.isRefetching && !list.isFetchingNextPage}
              onRefresh={() => void list.refetch()}
              tintColor={colors.teal}
              colors={[colors.teal]}
            />
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
          }}
          ListHeaderComponent={
            unread > 0 ? (
              <View style={styles.header}>
                <Text variant="small">{unread === 1 ? "1 unread" : `${unread} unread`}</Text>
                <Button
                  label="Mark all as read"
                  variant="ghost"
                  loading={markAll.isPending}
                  onPress={() => markAll.mutate(undefined, { onError: (error) => toast.show("error", `Couldn't mark them as read. ${errorMessage(error)}`) })}
                />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <EmptyState
              art="check"
              title="You're all caught up"
              message="When something happens with your services, you'll see it here."
            />
          }
          ListFooterComponent={list.isFetchingNextPage ? <Loading label="Loading more…" /> : undefined}
        />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: spacing.sm },
  row: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lightSage,
    backgroundColor: colors.white,
  },
  rowUnread: { borderColor: colors.sage, backgroundColor: colors.paper },
  pressed: { opacity: 0.85 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.beige,
  },
  text: { flex: 1, gap: 2 },
  titleLine: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
  title: { flexShrink: 1 },
  titleUnread: { fontWeight: "700" },
  when: { color: colors.textMuted },
});
