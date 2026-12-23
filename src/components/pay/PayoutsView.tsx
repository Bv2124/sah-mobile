import { useRouter } from "expo-router";
import { useMemo } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { errorMessage } from "@/api/errors";
import { Badge, EmptyState, ErrorState, Loading, Screen, Text } from "@/components/ui";
import { colors, radius, spacing } from "@/constants/theme";
import { useMeta } from "@/hooks/useMeta";
import { usePayoutList } from "@/hooks/usePayments";
import type { PayoutItem } from "@/types/api";
import { labelOf } from "@/utils/meta";
import { formatRupees } from "@/utils/money";
import { formatDateTime, formatRange } from "@/utils/time";
import { payoutStatusText, payoutTone } from "./paymentText";

const Separator = () => <View style={{ height: spacing.md }} />;

function PayoutCard({ item, onOpen }: { item: PayoutItem; onOpen: () => void }) {
  const { data: meta } = useMeta();
  const typeLabel = labelOf(meta?.serviceTypes, item.service.type);
  const when = formatRange(item.service.startAt, item.service.endAt);
  const status = payoutStatusText(item.status);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[item.service.code, typeLabel, when, formatRupees(item.amountPaise), status, item.statusNote ?? "", item.paidAt ? `Paid ${formatDateTime(item.paidAt)}` : ""].filter(Boolean).join(", ")}
      onPress={onOpen}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.line}>
        <Text variant="title">{item.service.code}</Text>
        <Text variant="title">{formatRupees(item.amountPaise)}</Text>
      </View>
      <Text variant="body">{typeLabel}</Text>
      <Text variant="small">{when}</Text>
      <View style={styles.status}>
        <Badge label={status} tone={payoutTone(item.status)} />
        {item.paidAt ? <Text variant="small">{`Paid ${formatDateTime(item.paidAt)}`}</Text> : null}
      </View>
      {item.statusNote ? <Text variant="small">{item.statusNote}</Text> : null}
    </Pressable>
  );
}

/** The technician's "Payments" tab: what they earn for each completed service, and whether it has been paid. */
export function PayoutsView({ basePath }: { basePath: "/technician" | "/trainee" }) {
  const router = useRouter();
  const payouts = usePayoutList();
  useMeta(); // the cards name the service type
  const items = useMemo(() => payouts.data?.pages.flatMap((page) => page.items) ?? [], [payouts.data]);

  return (
    <Screen scroll={false} edges={["left", "right"]}>
      {payouts.isPending ? (
        <Loading label="Loading your payouts…" />
      ) : payouts.isError && items.length === 0 ? (
        <ErrorState message={errorMessage(payouts.error)} onRetry={() => void payouts.refetch()} />
      ) : (
        <>
        {payouts.isError ? <Text variant="error">{errorMessage(payouts.error) + " Pull down to try again."}</Text> : null}
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <PayoutCard item={item} onOpen={() => router.push(`${basePath}/service/${item.service.id}`)} />}
          ItemSeparatorComponent={Separator}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: spacing.xl }}
          refreshControl={
            <RefreshControl
              refreshing={payouts.isRefetching && !payouts.isFetchingNextPage}
              onRefresh={() => void payouts.refetch()}
              tintColor={colors.teal}
              colors={[colors.teal]}
            />
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (payouts.hasNextPage && !payouts.isFetchingNextPage) void payouts.fetchNextPage();
          }}
          ListEmptyComponent={
            <EmptyState
              art="armchair"
              title="No payouts yet"
              message="When you complete a service, what you earn for it appears here."
            />
          }
          ListFooterComponent={payouts.isFetchingNextPage ? <Loading label="Loading more…" /> : undefined}
        />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lightSage,
    backgroundColor: colors.white,
  },
  pressed: { opacity: 0.85 },
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  status: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" },
});
