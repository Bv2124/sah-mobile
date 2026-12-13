import { describe, expect, it } from "vitest";
import type { PaymentItem, ServiceDetail } from "@/types/api";
import {
  canPayNow,
  isWaitingForPayment,
  payButtonLabel,
  paymentHint,
  paymentStatusText,
  paymentTone,
  payoutStatusText,
  payoutTone,
} from "../paymentText";

type ItemFacts = Pick<PaymentItem, "status" | "canPay" | "service">;
const item = (over: { status?: PaymentItem["status"]; canPay?: boolean; serviceStatus?: PaymentItem["service"]["status"]; mode?: PaymentItem["service"]["paymentMode"] } = {}): ItemFacts => ({
  status: over.status ?? "PENDING",
  canPay: over.canPay ?? false,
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
