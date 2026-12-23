import { describe, expect, it } from "vitest";
import type { PaymentItem, ServiceDetail } from "@/types/api";
import {
  canPayNow,
  feeButtonLabel,
  feeKeptText,
  isFeeDue,
  isWaitingForPayment,
  payButtonLabel,
  paymentHint,
  paymentStatusText,
  paymentTone,
  refundText,
  payoutStatusText,
  payoutTone,
} from "../paymentText";

type ItemFacts = Pick<PaymentItem, "status" | "canPay" | "service"> & { cancellationFeePaise?: number };
const item = (
  over: { status?: PaymentItem["status"]; canPay?: boolean; serviceStatus?: PaymentItem["service"]["status"]; mode?: PaymentItem["service"]["paymentMode"]; fee?: number } = {},
): ItemFacts => ({
  status: over.status ?? "PENDING",
  canPay: over.canPay ?? false,
  cancellationFeePaise: over.fee ?? 0,
  service: { paymentMode: over.mode ?? "PAY_BEFORE", status: over.serviceStatus ?? "ASSIGNED" } as PaymentItem["service"],
});

describe("payButtonLabel", () => {
  it("has the amount on the button", () => {
    expect(payButtonLabel(123400)).toBe("Pay ₹1,234.00");
    expect(payButtonLabel(50000)).toBe("Pay ₹500.00");
    expect(payButtonLabel(5)).toBe("Pay ₹0.05");
  });
});

describe("paymentStatusText and paymentTone", () => {
  it("says what is left to do for an unpaid payment", () => {
    expect(paymentStatusText(item({ canPay: true }))).toBe("To pay");
    expect(paymentTone(item({ canPay: true }))).toBe("warning");
    expect(paymentStatusText(item({ mode: "PAY_AFTER" }))).toBe("Pay after your visit");
    expect(paymentStatusText(item({ mode: "PAY_BEFORE" }))).toBe("Not paid yet");
    expect(paymentTone(item({ mode: "PAY_AFTER" }))).toBe("neutral");
  });
  it("says a cancelled service has nothing to pay, even though the payment row is still pending", () => {
    const cancelled = item({ serviceStatus: "CANCELLED", canPay: false });
    expect(paymentStatusText(cancelled)).toBe("Cancelled – nothing to pay");
    expect(paymentTone(cancelled)).toBe("neutral");
  });
  it("names every other state in words", () => {
    expect(paymentStatusText(item({ status: "PAID" }))).toBe("Paid");
    expect(paymentTone(item({ status: "PAID" }))).toBe("success");
    expect(paymentStatusText(item({ status: "REFUND_PENDING" }))).toBe("Refund on its way");
    expect(paymentTone(item({ status: "REFUND_PENDING" }))).toBe("info");
    expect(paymentStatusText(item({ status: "REFUNDED" }))).toBe("Refunded");
    expect(paymentTone(item({ status: "REFUNDED" }))).toBe("neutral");
  });
  it("never shows a raw status code", () => {
    for (const status of ["PENDING", "PAID", "REFUND_PENDING", "REFUNDED"] as const) {
      for (const canPay of [true, false]) expect(paymentStatusText(item({ status, canPay }))).not.toMatch(/[A-Z]{4,}/);
    }
  });
});

describe("isWaitingForPayment", () => {
  it("is unpaid payments for services that still stand", () => {
    expect(isWaitingForPayment(item({ status: "PENDING" }))).toBe(true);
    expect(isWaitingForPayment(item({ status: "PENDING", serviceStatus: "COMPLETED", mode: "PAY_AFTER" }))).toBe(true);
  });
  it("isn't paid, refunded or cancelled ones", () => {
    expect(isWaitingForPayment(item({ status: "PAID" }))).toBe(false);
    expect(isWaitingForPayment(item({ status: "REFUNDED" }))).toBe(false);
    expect(isWaitingForPayment(item({ status: "PENDING", serviceStatus: "CANCELLED" }))).toBe(false);
  });
});

describe("cancellation fee and refund", () => {
  it("labels the fee button with the amount", () => {
    expect(feeButtonLabel(15000)).toBe("Cancellation fee ₹150.00 – pay now");
  });
  it("knows a fee is due only for a cancelled, unpaid service with a fee", () => {
    expect(isFeeDue(item({ serviceStatus: "CANCELLED", fee: 15000 }))).toBe(true);
    expect(isFeeDue(item({ serviceStatus: "CANCELLED", fee: 0 }))).toBe(false);
    expect(isFeeDue(item({ serviceStatus: "ASSIGNED", fee: 15000 }))).toBe(false);
    expect(isFeeDue(item({ status: "REFUND_PENDING", serviceStatus: "CANCELLED", fee: 15000 }))).toBe(false);
  });
  it("lists a fee that is due under 'To pay', and says so in words", () => {
    const due = item({ serviceStatus: "CANCELLED", fee: 15000, canPay: true });
    expect(isWaitingForPayment(due)).toBe(true);
    expect(paymentStatusText(due)).toBe("Cancellation fee to pay");
    expect(paymentTone(due)).toBe("warning");
    expect(paymentStatusText({ ...due, canPay: false })).toBe("Cancellation fee due");
  });
  it("says refunds in rupees and words", () => {
    expect(refundText({ status: "REFUND_PENDING", amountPaise: 100000, refundAmountPaise: 75000 })).toBe("₹750.00 will be refunded to you");
    expect(refundText({ status: "REFUNDED", amountPaise: 100000, refundAmountPaise: 75000 })).toBe("₹750.00 was refunded to you");
    // An older refund has no separate amount: the whole payment went back.
    expect(refundText({ status: "REFUNDED", amountPaise: 100000, refundAmountPaise: null })).toBe("₹1,000.00 was refunded to you");
    expect(refundText({ status: "PAID", amountPaise: 100000, refundAmountPaise: null })).toBeNull();
    expect(refundText({ status: "REFUND_PENDING", amountPaise: 100000 })).toBeNull();
  });
  it("says which fee was kept", () => {
    expect(feeKeptText({ status: "REFUND_PENDING", cancellationFeePaise: 25000 })).toBe("A cancellation fee of ₹250.00 was kept.");
    expect(feeKeptText({ status: "PAID", cancellationFeePaise: 0 })).toBeNull();
    expect(feeKeptText({ status: "PENDING", cancellationFeePaise: 25000 })).toBeNull();
  });
});

describe("paymentHint and canPayNow", () => {
  const service = (over: Partial<DetailForTest> = {}): DetailForTest => ({
    status: "ASSIGNED",
    paymentMode: "PAY_BEFORE",
    payment: { status: "PENDING", amountPaise: 50000, method: null, paidAt: null },
    allowedActions: [],
    ...over,
  });
  type DetailForTest = Pick<ServiceDetail, "status" | "paymentMode" | "payment" | "allowedActions">;

  it("canPayNow is exactly whether the API offers 'pay'", () => {
    expect(canPayNow({ allowedActions: ["cancel", "pay"] })).toBe(true);
    expect(canPayNow({ allowedActions: ["cancel", "chat"] })).toBe(false);
  });
  it("asks for payment before the visit when the technician can't start without it", () => {
    expect(paymentHint(service({ allowedActions: ["pay"] }))).toBe("Please pay before the visit – your technician can't start until it's paid.");
  });
  it("lets a pay-after client know when to pay", () => {
    expect(paymentHint(service({ paymentMode: "PAY_AFTER" }))).toBe("You'll pay once the service is complete.");
    expect(paymentHint(service({ paymentMode: "PAY_AFTER", status: "COMPLETED", allowedActions: ["pay"] }))).toBe("Your service is complete. You can pay now.");
  });
  it("says nothing more once it is paid", () => {
    expect(paymentHint(service({ payment: { status: "PAID", amountPaise: 50000, method: "RAZORPAY", paidAt: "2030-01-01T00:00:00Z" } }))).toBeNull();
  });
  it("explains a cancelled service and a refund", () => {
    expect(paymentHint(service({ status: "CANCELLED" }))).toBe("Nothing to pay – this service was cancelled.");
    expect(paymentHint(service({ status: "CANCELLED", payment: { status: "REFUND_PENDING", amountPaise: 1, method: "RAZORPAY", paidAt: null } }))).toBe("Your refund is being processed.");
    expect(paymentHint(service({ status: "CANCELLED", payment: { status: "REFUNDED", amountPaise: 1, method: "RAZORPAY", paidAt: null } }))).toBe("Your payment was refunded.");
  });
  it("tells the client what is refunded and what fee was kept, in rupees", () => {
    const refund = (status: "REFUND_PENDING" | "REFUNDED") =>
      service({ status: "CANCELLED", payment: { status, amountPaise: 100000, method: "RAZORPAY", paidAt: null, cancellationFeePaise: 25000, refundAmountPaise: 75000 } });
    expect(paymentHint(refund("REFUND_PENDING"))).toBe("₹750.00 will be refunded to you. A cancellation fee of ₹250.00 was kept.");
    expect(paymentHint(refund("REFUNDED"))).toBe("₹750.00 was refunded to you. A cancellation fee of ₹250.00 was kept.");
  });
  it("shows a cancelled service's pending cancellation fee as something to pay now, when the API offers 'pay'", () => {
    const cancelled = service({ status: "CANCELLED", allowedActions: ["pay"], payment: { status: "PENDING", amountPaise: 15000, method: null, paidAt: null, cancellationFeePaise: 15000, refundAmountPaise: null } });
    expect(paymentHint(cancelled)).toBe("This service was cancelled. A cancellation fee of ₹150.00 is due – you can pay it now.");
    expect(paymentHint({ ...cancelled, allowedActions: [] })).toBe("Nothing to pay – this service was cancelled.");
  });
  it("has nothing to add for an unpaid pay-before service that can't be paid right now", () => {
    expect(paymentHint(service({ status: "IN_PROGRESS" }))).toBeNull();
  });
});

describe("payouts", () => {
  it("says Paid or Waiting to be paid", () => {
    expect(payoutStatusText("PAID")).toBe("Paid");
    expect(payoutStatusText("PENDING")).toBe("Waiting to be paid");
    expect(payoutTone("PAID")).toBe("success");
    expect(payoutTone("PENDING")).toBe("warning");
  });
});
