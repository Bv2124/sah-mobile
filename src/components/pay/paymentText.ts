// The words and small decisions of the payment screens, as plain functions (no react-native), so vitest can check each one.
// Status is always in words, never colour alone – the tone only chooses the badge colour that goes with the words.
import type { BadgeTone } from "@/components/ui";
import type { PaymentItem, PaymentStatus, PayoutStatus, ServiceDetail } from "@/types/api";
import { formatRupees } from "@/utils/money";

/** "Pay ₹1,234.00" – the amount is on the button, so nobody pays without seeing it. */
export const payButtonLabel = (amountPaise: number): string => `Pay ${formatRupees(amountPaise)}`;

/** "Cancellation fee ₹150.00 – pay now": the button for a cancelled service's fee. */
export const feeButtonLabel = (feePaise: number): string => `Cancellation fee ${formatRupees(feePaise)} – pay now`;

/** True for a cancelled service whose only payment left is its cancellation fee. */
export const isFeeDue = (item: { status: PaymentStatus; cancellationFeePaise?: number; service: { status: string } }): boolean =>
  item.status === "PENDING" && item.service.status === "CANCELLED" && (item.cancellationFeePaise ?? 0) > 0;

/**
 * The refund in words, or null when nothing goes back: "₹750.00 will be refunded to you" while it is on its way,
 * "₹750.00 was refunded to you" once it is recorded. `refundAmountPaise` is null for refunds made before fees existed:
 * then the whole payment (`amountPaise`) is what goes back. When the field is missing altogether (a copy saved before
 * the app knew it) there is nothing certain to say, so the answer is null and the generic words are used.
 */
export function refundText(item: { status: PaymentStatus; amountPaise: number; refundAmountPaise?: number | null }): string | null {
  if (item.status !== "REFUND_PENDING" && item.status !== "REFUNDED") return null;
  if (item.refundAmountPaise === undefined) return null;
  const paise = item.refundAmountPaise ?? item.amountPaise;
  return item.status === "REFUND_PENDING" ? `${formatRupees(paise)} will be refunded to you` : `${formatRupees(paise)} was refunded to you`;
}

/** "A cancellation fee of ₹250.00 was kept", for a cancelled service that was paid (null when there was no fee). */
export function feeKeptText(item: { status: PaymentStatus; cancellationFeePaise?: number }): string | null {
  const fee = item.cancellationFeePaise ?? 0;
  if (fee <= 0 || item.status === "PENDING") return null;
  return `A cancellation fee of ${formatRupees(fee)} was kept.`;
}

// ─── A payment in a list ─────────────────────────────────────────────

/** What a payment's badge says: its state in plain words, with what is still to do. */
export function paymentStatusText(item: {
  status: PaymentStatus;
  canPay: boolean;
  cancellationFeePaise?: number;
  service: Pick<PaymentItem["service"], "status" | "paymentMode">;
}): string {
  switch (item.status) {
    case "PAID":
      return "Paid";
    case "REFUND_PENDING":
      return "Refund on its way";
    case "REFUNDED":
      return "Refunded";
    case "PENDING":
      if (isFeeDue(item)) return item.canPay ? "Cancellation fee to pay" : "Cancellation fee due";
      if (item.service.status === "CANCELLED") return "Cancelled – nothing to pay";
      if (item.canPay) return "To pay";
      return item.service.paymentMode === "PAY_AFTER" ? "Pay after your visit" : "Not paid yet";
  }
}

/** The colour that goes with `paymentStatusText`: warm for "to pay", green for paid, quiet for everything else. */
export function paymentTone(item: Pick<PaymentItem, "status" | "canPay" | "service"> & { cancellationFeePaise?: number }): BadgeTone {
  if (item.status === "PAID") return "success";
  if (item.status === "REFUND_PENDING") return "info";
  if (item.status === "PENDING" && (item.canPay || isFeeDue(item))) return "warning";
  return "neutral";
}

/** The "To pay" tab shows what is waiting for the client: unpaid – for a cancelled service only when a cancellation fee is due. */
export const isWaitingForPayment = (item: Pick<PaymentItem, "status" | "service"> & { cancellationFeePaise?: number }): boolean =>
  item.status === "PENDING" && (item.service.status !== "CANCELLED" || isFeeDue(item));

// ─── Payment on one service ──────────────────────────────────────────

type DetailForPayment = Pick<ServiceDetail, "status" | "paymentMode" | "payment" | "allowedActions">;

/** Whether the client may pay this service now – exactly when the API offers the action (the app never works it out itself). */
export const canPayNow = (service: Pick<ServiceDetail, "allowedActions">): boolean => service.allowedActions.includes("pay");

/** A line of help under the payment: what to do, or what to expect. Null when there is nothing to add. */
export function paymentHint(service: DetailForPayment): string | null {
  const status: PaymentStatus = service.payment?.status ?? "PENDING";
  const fee = service.payment?.cancellationFeePaise ?? 0;
  if (status === "REFUND_PENDING" || status === "REFUNDED") {
    const refund = service.payment ? refundText(service.payment) : null;
    const base = status === "REFUND_PENDING" ? "Your refund is being processed." : "Your payment was refunded.";
    const kept = fee > 0 ? ` A cancellation fee of ${formatRupees(fee)} was kept.` : "";
    return refund ? `${refund}.${kept}` : `${base}${kept}`;
  }
  if (status === "PAID") return feeKeptText({ status, cancellationFeePaise: fee });
  if (service.status === "CANCELLED") {
    return fee > 0 && canPayNow(service)
      ? `This service was cancelled. A cancellation fee of ${formatRupees(fee)} is due – you can pay it now.`
      : "Nothing to pay – this service was cancelled.";
  }
  if (canPayNow(service)) {
    return service.paymentMode === "PAY_BEFORE"
      ? "Please pay before the visit – your technician can't start until it's paid."
      : "Your service is complete. You can pay now.";
  }
  if (service.paymentMode === "PAY_AFTER") return "You'll pay once the service is complete.";
  return null;
}

// ─── Payouts ─────────────────────────────────────────────────────────

export const payoutStatusText = (status: PayoutStatus): string => (status === "PAID" ? "Paid" : "Waiting to be paid");
export const payoutTone = (status: PayoutStatus): BadgeTone => (status === "PAID" ? "success" : "warning");
