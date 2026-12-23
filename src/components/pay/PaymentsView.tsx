import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { errorMessage } from "@/api/errors";
import { Badge, Button, EmptyState, ErrorState, Loading, Screen, SegmentedControl, Text } from "@/components/ui";
import { colors, radius, spacing } from "@/constants/theme";
import { useMeta } from "@/hooks/useMeta";
import { usePaymentList, type PaymentScope } from "@/hooks/usePayments";
import type { PaymentItem } from "@/types/api";
import { labelOf } from "@/utils/meta";
import { formatRupees } from "@/utils/money";
import { formatRange } from "@/utils/time";
import { feeButtonLabel, feeKeptText, isFeeDue, isWaitingForPayment, payButtonLabel, paymentStatusText, paymentTone, refundText } from "./paymentText";

const SCOPES: { value: PaymentScope; label: string }[] = [
  { value: "to-pay", label: "To pay" },
  { value: "all", label: "All payments" },
];

const Separator = () => <View style={{ height: spacing.md }} />;

function PaymentCard({ item, onOpen, onPay }: { item: PaymentItem; onOpen: () => void; onPay: () => void }) {
  const { data: meta } = useMeta();
  const typeLabel = labelOf(meta?.serviceTypes, item.service.type);
  const when = formatRange(item.service.startAt, item.service.endAt);
  const status = paymentStatusText(item);
  const feeDue = isFeeDue(item);
  const extra = [refundText(item), feeKeptText(item)].filter((line): line is string => line !== null);
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[item.service.code, typeLabel, when, formatRupees(item.amountPaise), status, ...extra].join(", ")}
        onPress={onOpen}
        style={({ pressed }) => [styles.cardBody, pressed && styles.pressed]}
      >
        <View style={styles.line}>
          <Text variant="title">{item.service.code}</Text>
          <Text variant="title">{formatRupees(item.amountPaise)}</Text>
        </View>
        <Text variant="body">{typeLabel}</Text>
        <Text variant="small">{when}</Text>
        <Badge label={status} tone={paymentTone(item)} />
        {extra.map((line) => (
          <Text key={line} variant="small">
            {line}
          </Text>
        ))}
      </Pressable>
      {item.canPay ? <Button label={feeDue ? feeButtonLabel(item.cancellationFeePaise) : payButtonLabel(item.amountPaise)} onPress={onPay} /> : null}
    </View>
  );
}

/** The client's "Payments" tab: what is waiting to be paid, and everything paid so far. */
export function PaymentsView() {
  const router = useRouter();
  const [scope, setScope] = useState<PaymentScope>("to-pay");
  const payments = usePaymentList(scope);
  useMeta(); // the cards name the service type

  // "To pay" is unpaid payments for services that still stand: a cancelled service has nothing left to pay.
  const items = useMemo(() => {
    const all = payments.data?.pages.flatMap((page) => page.items) ?? [];
    return scope === "to-pay" ? all.filter(isWaitingForPayment) : all;
  }, [payments.data, scope]);

  return (
    <Screen scroll={false} edges={["left", "right"]}>
      <SegmentedControl options={SCOPES} value={scope} onChange={setScope} />
      {payments.isPending ? (
        <Loading label="Loading your payments…" />
      ) : payments.isError && items.length === 0 ? (
        <ErrorState message={errorMessage(payments.error)} onRetry={() => void payments.refetch()} />
      ) : (
        <>
        {payments.isError ? <Text variant="error">{errorMessage(payments.error) + " Pull down to try again."}</Text> : null}
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <PaymentCard
              item={item}
              onOpen={() => router.push(`/client/service/${item.service.id}`)}
              onPay={() => router.push(`/client/service/${item.service.id}/pay`)}
            />
          )}
          ItemSeparatorComponent={Separator}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: spacing.xl }}
          refreshControl={
            <RefreshControl
              refreshing={payments.isRefetching && !payments.isFetchingNextPage}
              onRefresh={() => void payments.refetch()}
              tintColor={colors.teal}
              colors={[colors.teal]}
            />
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (payments.hasNextPage && !payments.isFetchingNextPage) void payments.fetchNextPage();
          }}
          ListEmptyComponent={
            scope === "to-pay" ? (
              <EmptyState art="check" title="Nothing to pay right now" message="When a service needs paying, you'll find it here." />
            ) : (
              <EmptyState art="armchair" title="No payments yet" message="Once you book a service, its payment appears here." />
            )
          }
          ListFooterComponent={payments.isFetchingNextPage ? <Loading label="Loading more…" /> : undefined}
        />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lightSage,
    backgroundColor: colors.white,
  },
  cardBody: { gap: spacing.xs },
  pressed: { opacity: 0.85 },
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});
