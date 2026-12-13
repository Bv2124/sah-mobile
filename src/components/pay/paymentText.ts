// The words and small decisions of the payment screens, as plain functions (no react-native), so vitest can check each one.
// Status is always in words, never colour alone – the tone only chooses the badge colour that goes with the words.
import type { BadgeTone } from "@/components/ui";
import type { PaymentItem, PaymentStatus, PayoutStatus, ServiceDetail } from "@/types/api";
import { formatRupees } from "@/utils/money";

/** "Pay ₹1,234.00" – the amount is on the button, so nobody pays without seeing it. */
export const payButtonLabel = (amountPaise: number): string => `Pay ${formatRupees(amountPaise)}`;

// ─── A payment in a list ─────────────────────────────────────────────

/** What a payment's badge says: its state in plain words, with what is still to do. */
export function paymentStatusText(item: {
  status: PaymentStatus;
  canPay: boolean;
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
      if (item.service.status === "CANCELLED") return "Cancelled – nothing to pay";
      if (item.canPay) return "To pay";
      return item.service.paymentMode === "PAY_AFTER" ? "Pay after your visit" : "Not paid yet";
  }
}

/** The colour that goes with `paymentStatusText`: warm for "to pay", green for paid, quiet for everything else. */
export function paymentTone(item: Pick<PaymentItem, "status" | "canPay" | "service">): BadgeTone {
  if (item.status === "PAID") return "success";
  if (item.status === "REFUND_PENDING") return "info";
  if (item.status === "PENDING" && item.canPay) return "warning";
  return "neutral";
}

/** The "To pay" tab shows what is waiting for the client: unpaid, and not for a service that was cancelled. */
export const isWaitingForPayment = (item: Pick<PaymentItem, "status" | "service">): boolean =>
  item.status === "PENDING" && item.service.status !== "CANCELLED";

// ─── Payment on one service ──────────────────────────────────────────

type DetailForPayment = Pick<ServiceDetail, "status" | "paymentMode" | "payment" | "allowedActions">;

/** Whether the client may pay this service now – exactly when the API offers the action (the app never works it out itself). */
export const canPayNow = (service: Pick<ServiceDetail, "allowedActions">): boolean => service.allowedActions.includes("pay");

/** A line of help under the payment: what to do, or what to expect. Null when there is nothing to add. */
export function paymentHint(service: DetailForPayment): string | null {
  const status: PaymentStatus = service.payment?.status ?? "PENDING";
  if (status === "REFUND_PENDING") return "Your refund is being processed.";
  if (status === "REFUNDED") return "Your payment was refunded.";
  if (status === "PAID") return null;
  if (service.status === "CANCELLED") return "Nothing to pay – this service was cancelled.";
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
