import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, View } from "react-native";
import { errorMessage, isApiError } from "@/api/errors";
import { ChatButton } from "@/components/chat/ChatButton";
import { CancelServiceModal } from "@/components/service/CancelServiceModal";
import { canPayNow, feeButtonLabel, isFeeDue, payButtonLabel, paymentHint, paymentStatusText } from "@/components/pay/paymentText";
import { PendingRequests } from "@/components/service/PendingRequests";
import { StatusTimeline } from "@/components/service/StatusTimeline";
import { ratingText } from "@/components/service/viewHelpers";
import { TrackButton } from "@/components/track/TrackButton";
import { locationHint } from "@/components/track/trackText";
import { Badge, Button, Card, EmptyState, ErrorState, Loading, Screen, StatusChip, Text } from "@/components/ui";
import { colors, spacing } from "@/constants/theme";
import { useMeta } from "@/hooks/useMeta";
import { useNow } from "@/hooks/useNow";
import { useService } from "@/hooks/useServices";
import { labelOf } from "@/utils/meta";
import { formatRupees } from "@/utils/money";
import { formatRange } from "@/utils/time";

function Field({ label, children }: { label: string; children: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${children}`} style={{ gap: 2 }}>
      <Text variant="small">{label}</Text>
      <Text variant="body">{children}</Text>
    </View>
  );
}

/** A client's view of one service: details, timeline, technician, payment, and cancel. */
export default function ClientServiceDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const service = useService(id ?? "");
  const { data: meta } = useMeta();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [pulling, setPulling] = useState(false);
  const now = useNow(60_000);

  if (service.isPending) return <Loading label="Loading the service…" />;

  // The service refreshes by itself every 20 seconds. If one of those refreshes fails (a weak signal), keep showing what
  // we last knew instead of replacing the screen. Only "not found", or a first load that failed, takes the screen over.
  const s = service.data;
  const notFound = isApiError(service.error) && service.error.code === "NOT_FOUND";
  if (s === undefined || notFound) {
    return (
      <Screen edges={["left", "right"]} contentStyle={{ justifyContent: "center" }}>
        {notFound ? (
          <EmptyState art="house" title="We couldn't find that service" message="It may have been removed, or it's no longer shared with you." />
        ) : (
          <ErrorState message={errorMessage(service.error)} onRetry={() => void service.refetch()} />
        )}
      </Screen>
    );
  }

  const canCancel = s.allowedActions.includes("cancel");
  const canReview = s.allowedActions.includes("review");
  const canPay = canPayNow(s);
  const payHint = paymentHint(s);
  // The client always gets the amount; the API sends null only to technicians and trainees.
  const amountPaise = s.payment?.amountPaise ?? s.amountPaise;
  const feePaise = s.payment?.cancellationFeePaise ?? 0;
  const feeDue = isFeeDue({ status: s.payment?.status ?? "PENDING", cancellationFeePaise: feePaise, service: s });
  const hint = locationHint(s, now);

  // The spinner belongs to the person's own pull-down, not to the automatic refresh every 20 seconds.
  const refresh = () => {
    setPulling(true);
    void service.refetch().finally(() => setPulling(false));
  };

  return (
    <Screen
      edges={["left", "right"]}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} tintColor={colors.teal} colors={[colors.teal]} />}
    >
      {service.isError ? (
        <Card>
          <Text variant="error">{errorMessage(service.error)}</Text>
          <Text variant="small">{"You're seeing the last information we have."}</Text>
          <Button label="Try again" variant="secondary" onPress={() => void service.refetch()} loading={service.isFetching} />
        </Card>
      ) : null}

      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text variant="heading">{s.code}</Text>
          <StatusChip status={s.status} />
        </View>
        <Text variant="title">{labelOf(meta?.serviceTypes, s.type)}</Text>
        <Text variant="body">{formatRange(s.startAt, s.endAt)}</Text>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          {s.overnight ? <Badge label="Overnight" tone="info" /> : null}
          {s.isSample ? <Badge label="Sample" tone="neutral" /> : null}
          <Badge label={`${labelOf(meta?.priorities, s.priority)} priority`} tone="neutral" />
        </View>
        {s.status === "CANCELLED" ? (
          <Text variant="body">
            Cancelled{s.cancelReason ? `: ${labelOf(meta?.cancelReasons, s.cancelReason).replace(" (note required)", "")}` : ""}
            {s.cancelNote ? `. ${s.cancelNote}` : ""}
          </Text>
        ) : null}
      </Card>

      <PendingRequests service={s} />

      {s.status === "ON_HOLD" ? (
        <Card>
          <Text variant="title" accessibilityRole="header">Your service is on hold</Text>
          <Text variant="body">
            {s.hold?.byStaff
              ? "Our team has put this service on hold for now. We'll let you know when it's back on."
              : "Your technician has paused the service and will resume when ready."}
          </Text>
        </Card>
      ) : null}

      <Card>
        <Text variant="title" accessibilityRole="header">Where</Text>
        <Field label="Address">{s.address}</Field>
        <Field label="Region">{s.region.name}</Field>
      </Card>

      <Card>
        <Text variant="title" accessibilityRole="header">Care notes</Text>
        <Text variant="body">{s.careNotes}</Text>
      </Card>

      <Card>
        <Text variant="title" accessibilityRole="header">Your technician</Text>
        {s.primary ? (
          <Text variant="body">{s.primary.name}</Text>
        ) : (
          <Text variant="small">{s.status === "CANCELLED" ? "No technician was assigned." : "Not assigned yet. We'll let you know when a technician is assigned."}</Text>
        )}
        {hint ? <Text variant="small">{hint}</Text> : null}
        <TrackButton service={s} />
        <ChatButton service={s} basePath="/client" />
      </Card>

      <Card>
        <Text variant="title" accessibilityRole="header">Payment</Text>
        <Field label="Status">{paymentStatusText({ status: s.payment?.status ?? "PENDING", canPay, cancellationFeePaise: feePaise, service: s })}</Field>
        {amountPaise !== null ? <Field label={feeDue ? "Cancellation fee" : "Amount"}>{formatRupees(amountPaise)}</Field> : null}
        <Field label="When to pay">{labelOf(meta?.paymentModes, s.paymentMode)}</Field>
        {payHint ? <Text variant="small">{payHint}</Text> : null}
        {canPay && amountPaise !== null ? <Button label={feeDue ? feeButtonLabel(feePaise) : payButtonLabel(amountPaise)} onPress={() => router.push(`/client/service/${s.id}/pay`)} /> : null}
      </Card>

      <Card>
        <Text variant="title" accessibilityRole="header">Progress</Text>
        <StatusTimeline service={s} />
      </Card>

      {s.review ? (
        <Card>
          <Text variant="title" accessibilityRole="header">Your review</Text>
          <Text variant="body" accessibilityLabel={`Your rating: ${s.review.rating} out of 5`}>
            {ratingText(s.review.rating)}
          </Text>
          {s.review.comment ? <Text variant="body">{s.review.comment}</Text> : null}
        </Card>
      ) : canReview ? (
        <Card>
          <Text variant="title" accessibilityRole="header">How was your service?</Text>
          <Text variant="small">Your review helps us look after our technicians and improve.</Text>
          <Button label="Leave a review" onPress={() => router.push(`/client/service/${s.id}/review`)} />
        </Card>
      ) : null}

      {canCancel ? <Button label="Cancel service" variant="danger" onPress={() => setCancelOpen(true)} /> : null}

      <CancelServiceModal serviceId={s.id} serviceCode={s.code} alreadyPaid={s.payment?.status === "PAID"} visible={cancelOpen} onClose={() => setCancelOpen(false)} />
    </Screen>
  );
}
