import { describe, expect, it } from "vitest";
import type { PaymentOrder, PaymentProof } from "@/types/api";
import { CHECKOUT_LOAD_FAILED_MESSAGE } from "../checkoutProtocol";
import { initialPayState, isRetryableError, payReducer, type PayAction, type PayState } from "../payFlow";

const ORDER: PaymentOrder = {
  orderId: "order_A1",
  amountPaise: 50000,
  currency: "INR",
  keyId: "rzp_test_key",
  serviceCode: "SAH-000012",
  name: "Demo Client",
  email: "client@sah.test",
  phone: "+919000000001",
};
const PROOF: PaymentProof = { razorpay_order_id: "order_A1", razorpay_payment_id: "pay_B2", razorpay_signature: "f".repeat(64) };

const run = (actions: PayAction[], from: PayState = initialPayState) => actions.reduce(payReducer, from);
const event = (e: Extract<PayAction, { type: "checkout-event" }>["event"]): PayAction => ({ type: "checkout-event", event: e });

describe("payReducer – the happy path", () => {
  it("goes order → checkout → confirming → paid", () => {
    expect(run([{ type: "order-ready", order: ORDER }])).toEqual({ step: "checkout", order: ORDER });
    expect(run([{ type: "order-ready", order: ORDER }, event({ type: "ready" })])).toEqual({ step: "checkout", order: ORDER });
    const confirming = run([{ type: "order-ready", order: ORDER }, event({ type: "success", proof: PROOF })]);
    expect(confirming).toEqual({ step: "confirming", order: ORDER, proof: PROOF });
    expect(payReducer(confirming, { type: "confirm-done" })).toEqual({ step: "paid", order: ORDER });
  });
});

describe("payReducer – when there is no order", () => {
  it("says why, and offers to start again only when that could help", () => {
    expect(run([{ type: "order-failed", message: "Payments aren't set up yet.", retryable: false }])).toEqual({
      step: "unavailable",
      message: "Payments aren't set up yet.",
      canRestart: false,
    });
    const offline = run([{ type: "order-failed", message: "No connection", retryable: true }]);
    expect(offline).toMatchObject({ step: "unavailable", canRestart: true });
    expect(payReducer(offline, { type: "restart" })).toEqual(initialPayState);
  });
  it("doesn't restart when it couldn't help", () => {
    const refused = run([{ type: "order-failed", message: "No", retryable: false }]);
    expect(payReducer(refused, { type: "restart" })).toBe(refused);
  });
});

describe("payReducer – a payment that doesn't happen", () => {
  const open = run([{ type: "order-ready", order: ORDER }]);

  it("a failure shows Razorpay's words and can be tried again with the same order", () => {
    const declined = payReducer(open, event({ type: "failed", message: "Declined by the bank." }));
    expect(declined).toEqual({ step: "declined", order: ORDER, message: "Declined by the bank." });
    expect(payReducer(declined, { type: "reopen" })).toEqual({ step: "checkout", order: ORDER });
  });
  it("closing the checkout can be tried again too", () => {
    const cancelled = payReducer(open, event({ type: "dismissed" }));
    expect(cancelled).toEqual({ step: "cancelled", order: ORDER });
    expect(payReducer(cancelled, { type: "reopen" })).toEqual({ step: "checkout", order: ORDER });
  });
  it("a page that won't load is a failure with a plain message", () => {
    expect(payReducer(open, event({ type: "error", reason: "script" }))).toEqual({ step: "declined", order: ORDER, message: CHECKOUT_LOAD_FAILED_MESSAGE });
  });
});

describe("payReducer – paid, but S@H could not be told", () => {
  const confirming = run([{ type: "order-ready", order: ORDER }, event({ type: "success", proof: PROOF })]);

  it("keeps the proof, and trying again only repeats the confirmation", () => {
    const failed = payReducer(confirming, { type: "confirm-failed", message: "No connection", retryable: true });
    expect(failed).toEqual({ step: "confirm-failed", order: ORDER, proof: PROOF, message: "No connection" });
    expect(payReducer(failed, { type: "retry-confirm" })).toEqual({ step: "confirming", order: ORDER, proof: PROOF });
  });
  it("never offers to pay again from here: there is no way from confirm-failed back to checkout", () => {
    const failed = payReducer(confirming, { type: "confirm-failed", message: "No connection", retryable: true });
    expect(payReducer(failed, { type: "reopen" })).toBe(failed);
    expect(payReducer(failed, { type: "restart" })).toBe(failed);
  });
  it("when S@H refuses the payment, repeating won't help: it says so and stops", () => {
    expect(payReducer(confirming, { type: "confirm-failed", message: "We couldn't confirm this payment.", retryable: false })).toEqual({
      step: "unavailable",
      message: "We couldn't confirm this payment.",
      canRestart: false,
    });
  });
});

describe("payReducer – messages that arrive at the wrong time are ignored", () => {
  it("a late checkout message after the checkout has ended", () => {
    const paid: PayState = { step: "paid", order: ORDER };
    for (const e of [{ type: "dismissed" }, { type: "failed", message: "x" }, { type: "success", proof: PROOF }, { type: "error", reason: "x" }] as const) {
      expect(payReducer(paid, event(e))).toBe(paid);
    }
    const confirming: PayState = { step: "confirming", order: ORDER, proof: PROOF };
    expect(payReducer(confirming, event({ type: "dismissed" }))).toBe(confirming);
  });
  it("an order that arrives after the screen has moved on", () => {
    const checkout: PayState = { step: "checkout", order: ORDER };
    expect(payReducer(checkout, { type: "order-ready", order: { ...ORDER, orderId: "order_other" } })).toBe(checkout);
    expect(payReducer(checkout, { type: "order-failed", message: "x", retryable: true })).toBe(checkout);
  });
  it("confirm results when nothing is being confirmed", () => {
    const checkout: PayState = { step: "checkout", order: ORDER };
    expect(payReducer(checkout, { type: "confirm-done" })).toBe(checkout);
    expect(payReducer(checkout, { type: "confirm-failed", message: "x", retryable: true })).toBe(checkout);
    expect(payReducer(checkout, { type: "retry-confirm" })).toBe(checkout);
    expect(payReducer(checkout, { type: "reopen" })).toBe(checkout);
  });
});

describe("isRetryableError", () => {
  it("is true for no connection and for problems on our side", () => {
    for (const code of ["NETWORK", "SERVER_ERROR", "INTERNAL_ERROR", "RATE_LIMITED", "TEMPORARILY_BUSY", "ACTION_IN_PROGRESS"]) expect(isRetryableError(code), code).toBe(true);
  });
  it("is false for refusals, which asking again won't change", () => {
    for (const code of ["SIGNATURE_INVALID", "PAYMENT_NOT_ALLOWED", "PAYMENTS_NOT_CONFIGURED", "NOT_FOUND", "FORBIDDEN", "UNAUTHENTICATED", "VALIDATION_ERROR"]) {
      expect(isRetryableError(code), code).toBe(false);
    }
  });
});
