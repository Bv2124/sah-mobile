// The steps of paying, as a small state machine (pure – vitest tests every move). The screen (PayScreen.tsx) only reacts to
// the current step; what happens when is decided here.
//
//   starting ──order──▶ checkout ──success──▶ confirming ──ok──▶ paid
//       │                  │  │                   │
//       │                  │  ├─ failed ──▶ declined ──try again──▶ checkout (same order)
//       │                  │  └─ closed ──▶ cancelled ─┘
//       └─ no order ─▶ unavailable                  └─ can't reach S@H ─▶ confirm-failed ──try again──▶ confirming
//
// The one rule that matters most: once Razorpay says the payment succeeded, the proof is kept until S@H has confirmed it, and
// "try again" only repeats the confirmation – it never asks the person to pay a second time.
import type { PaymentOrder, PaymentProof } from "@/types/api";
import { CHECKOUT_LOAD_FAILED_MESSAGE, type CheckoutEvent } from "./checkoutProtocol";

export type PayState =
  /** Asking S@H for the order. */
  | { step: "starting" }
  /** The checkout page is open. */
  | { step: "checkout"; order: PaymentOrder }
  /** Razorpay reported a payment; telling S@H. */
  | { step: "confirming"; order: PaymentOrder; proof: PaymentProof }
  /** Paid at Razorpay, but S@H couldn't be reached to confirm it. Trying again is safe. */
  | { step: "confirm-failed"; order: PaymentOrder; proof: PaymentProof; message: string }
  | { step: "paid"; order: PaymentOrder }
  /** The payment failed (or the page wouldn't load). The same order can be tried again. */
  | { step: "declined"; order: PaymentOrder; message: string }
  /** The person closed the checkout. The same order can be tried again. */
  | { step: "cancelled"; order: PaymentOrder }
  /** Nothing to retry on this screen: no order could be made, or S@H refused the payment. */
  | { step: "unavailable"; message: string; canRestart: boolean };

export type PayAction =
  | { type: "order-ready"; order: PaymentOrder }
  | { type: "order-failed"; message: string; retryable: boolean }
  | { type: "checkout-event"; event: CheckoutEvent }
  | { type: "confirm-done" }
  | { type: "confirm-failed"; message: string; retryable: boolean }
  | { type: "retry-confirm" }
  | { type: "reopen" }
  | { type: "restart" };

export const initialPayState: PayState = { step: "starting" };

/** Errors worth trying again: no connection, or a problem on our side. Anything else (a refusal) won't change by asking again. */
export function isRetryableError(code: string): boolean {
  return (
    code === "NETWORK" ||
    code === "SERVER_ERROR" ||
    code === "INTERNAL_ERROR" ||
    code === "RATE_LIMITED" ||
    code === "TEMPORARILY_BUSY" ||
    code === "ACTION_IN_PROGRESS"
  );
}

export function payReducer(state: PayState, action: PayAction): PayState {
  switch (action.type) {
    case "order-ready":
      return state.step === "starting" ? { step: "checkout", order: action.order } : state;

    case "order-failed":
      return state.step === "starting" ? { step: "unavailable", message: action.message, canRestart: action.retryable } : state;

    case "checkout-event": {
      if (state.step !== "checkout") return state; // a late message from a page that is no longer open
      const { event } = action;
      switch (event.type) {
        case "success":
          return { step: "confirming", order: state.order, proof: event.proof };
        case "failed":
          return { step: "declined", order: state.order, message: event.message };
        case "dismissed":
          return { step: "cancelled", order: state.order };
        case "error":
          return { step: "declined", order: state.order, message: CHECKOUT_LOAD_FAILED_MESSAGE };
        case "ready":
          return state;
      }
      return state;
    }

    case "confirm-done":
      return state.step === "confirming" ? { step: "paid", order: state.order } : state;

    case "confirm-failed":
      if (state.step !== "confirming") return state;
      return action.retryable
        ? { step: "confirm-failed", order: state.order, proof: state.proof, message: action.message }
        : { step: "unavailable", message: action.message, canRestart: false };

    case "retry-confirm":
      return state.step === "confirm-failed" ? { step: "confirming", order: state.order, proof: state.proof } : state;

    case "reopen":
      return state.step === "declined" || state.step === "cancelled" ? { step: "checkout", order: state.order } : state;

    case "restart":
      return state.step === "unavailable" && state.canRestart ? initialPayState : state;
  }
}
