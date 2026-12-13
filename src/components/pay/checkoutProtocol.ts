// What the checkout page (a WebView, see checkoutHtml.ts) tells the app, read safely. Pure, so vitest can test it in node.
// The page only reports what Razorpay Checkout did; the app passes the proof on to the server, which is the one that decides
// whether money was really paid (api/src/modules/payments). So nothing in a message is trusted beyond its shape.
import type { PaymentProof } from "@/types/api";
import { CHECKOUT } from "@/constants/payments";

/** Checkout page → app. */
export type CheckoutEvent =
  | { type: "ready" }
  | { type: "success"; proof: PaymentProof }
  | { type: "dismissed" }
  | { type: "failed"; message: string }
  | { type: "error"; reason: string };

export const PAYMENT_FAILED_MESSAGE = "The payment didn't go through. Please try again.";
export const UNREADABLE_RESULT_MESSAGE = "We couldn't read the result of your payment. If money was taken, please contact us.";
export const CHECKOUT_LOAD_FAILED_MESSAGE = "The payment page couldn't load. Check your internet connection and try again.";

/** The same shape the server accepts for an order or payment id (api/src/modules/payments/payments.schemas.ts). */
const RAZORPAY_ID = /^[A-Za-z0-9_]{1,100}$/;
const MAX_SIGNATURE = 200;
const MAX_MESSAGE = 200;

const isString = (value: unknown): value is string => typeof value === "string";

/**
 * Reads one message from the checkout page. Unknown messages are ignored (null). A "success" whose ids or signature don't
 * have the right shape is not accepted as one – it becomes a failure with a plain message, so nothing odd is sent on.
 */
export function parseCheckoutEvent(data: string): CheckoutEvent | null {
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const message = value as Record<string, unknown>;

  switch (message.type) {
    case "ready":
      return { type: "ready" };
    case "dismissed":
      return { type: "dismissed" };
    case "error":
      return { type: "error", reason: isString(message.reason) ? message.reason.slice(0, 100) : "unknown" };
    case "failed": {
      const text = isString(message.description) ? message.description.replace(/\s+/g, " ").trim().slice(0, MAX_MESSAGE) : "";
      return { type: "failed", message: text || PAYMENT_FAILED_MESSAGE };
    }
    case "success": {
      const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = message;
      if (
        isString(orderId) &&
        RAZORPAY_ID.test(orderId) &&
        isString(paymentId) &&
        RAZORPAY_ID.test(paymentId) &&
        isString(signature) &&
        signature.length > 0 &&
        signature.length <= MAX_SIGNATURE
      ) {
        return { type: "success", proof: { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } };
      }
      return { type: "failed", message: UNREADABLE_RESULT_MESSAGE };
    }
    default:
      return null;
  }
}

/**
 * Whether the checkout WebView may load an address: its own page, a blank frame, and secure (https) pages – Razorpay's
 * own, and the bank pages it sends people to. Everything else (plain http, app links such as upi: or intent:, file:) is
 * refused. UPI apps therefore don't open from here; test-mode payments by card or test netbanking don't need them – look
 * at this again before going live.
 */
export function isAllowedCheckoutUrl(url: string): boolean {
  if (url === "about:blank" || url.startsWith(CHECKOUT.pageOrigin)) return true;
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}
