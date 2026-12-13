import { describe, expect, it } from "vitest";
import { CHECKOUT } from "@/constants/payments";
import type { PaymentOrder } from "@/types/api";
import { buildCheckoutHtml } from "../checkoutHtml";
import {
  CHECKOUT_LOAD_FAILED_MESSAGE,
  PAYMENT_FAILED_MESSAGE,
  UNREADABLE_RESULT_MESSAGE,
  isAllowedCheckoutUrl,
  parseCheckoutEvent,
} from "../checkoutProtocol";

const ORDER: PaymentOrder = {
  orderId: "order_Abc123",
  amountPaise: 123400,
  currency: "INR",
  keyId: "rzp_test_key",
  serviceCode: "SAH-000012",
  name: "Demo Client",
  email: "client@sah.test",
  phone: "+919000000001",
};
const SIGNATURE = "a".repeat(64);
const send = (message: unknown) => parseCheckoutEvent(JSON.stringify(message));

describe("buildCheckoutHtml", () => {
  const html = buildCheckoutHtml({ order: ORDER });

  it("loads Razorpay's checkout script and opens it for this order, with its amount", () => {
    expect(html).toContain(`src="${CHECKOUT.scriptUrl}"`);
    expect(html).toContain('"orderId":"order_Abc123"');
    expect(html).toContain('"amountPaise":123400');
    expect(html).toContain('"keyId":"rzp_test_key"');
    expect(html).toContain("checkout.open()");
  });

  it("prefills the client's details and names the service", () => {
    expect(html).toContain('"name":"Demo Client"');
    expect(html).toContain('"email":"client@sah.test"');
    expect(html).toContain('"phone":"+919000000001"');
    expect(html).toContain('"description":"Service SAH-000012"');
  });

  it("reports every outcome to the app, in the shapes the protocol reads", () => {
    expect(html).toContain("type: 'success'");
    expect(html).toContain("razorpay_signature: response.razorpay_signature");
    expect(html).toContain("type: 'failed'");
    expect(html).toContain("'payment.failed'");
    expect(html).toContain("ondismiss");
    expect(html).toContain("type: 'dismissed'");
    expect(html).toContain("sahPost({ type: 'ready' })");
  });

  it("tells the app when the script can't be loaded", () => {
    expect(html).toContain(`onerror="sahPost({ type: 'error', reason: 'script' })"`);
    expect(html).toContain("reason: 'razorpay'");
  });

  it("can't be broken out of by what a person typed into their own name", () => {
    const hostile = buildCheckoutHtml({ order: { ...ORDER, name: `</script><script>alert(1)</script>`, email: "a\u2028b@x.test" } });
    expect(hostile).not.toContain("</script><script>alert(1)");
    expect(hostile).toContain("\\u003c/script\\u003e");
    expect(hostile).not.toContain("\u2028");
  });

  it("uses a different script address when given one", () => {
    expect(buildCheckoutHtml({ order: ORDER, scriptUrl: "https://example.test/c.js" })).toContain('src="https://example.test/c.js"');
  });

  it("never carries a secret, and is a complete page with no template leftovers", () => {
    expect(html.toLowerCase()).not.toContain("secret");
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain('name="viewport"');
    expect(html).not.toContain("${");
    expect(html).not.toContain("undefined");
  });
});

describe("parseCheckoutEvent", () => {
  it("reads the simple messages", () => {
    expect(send({ type: "ready" })).toEqual({ type: "ready" });
    expect(send({ type: "dismissed" })).toEqual({ type: "dismissed" });
    expect(send({ type: "error", reason: "script" })).toEqual({ type: "error", reason: "script" });
    expect(send({ type: "error" })).toEqual({ type: "error", reason: "unknown" });
  });

  it("reads a success into the proof the server checks", () => {
    expect(send({ type: "success", razorpay_order_id: "order_A1", razorpay_payment_id: "pay_B2", razorpay_signature: SIGNATURE })).toEqual({
      type: "success",
      proof: { razorpay_order_id: "order_A1", razorpay_payment_id: "pay_B2", razorpay_signature: SIGNATURE },
    });
  });

  it("drops anything extra from a success (only the three values are passed on)", () => {
    const event = send({ type: "success", razorpay_order_id: "order_A1", razorpay_payment_id: "pay_B2", razorpay_signature: SIGNATURE, extra: "x" });
    expect(event).toEqual({ type: "success", proof: { razorpay_order_id: "order_A1", razorpay_payment_id: "pay_B2", razorpay_signature: SIGNATURE } });
  });

  it.each([
    ["a missing id", { razorpay_payment_id: "pay_B2", razorpay_signature: SIGNATURE }],
    ["an id with odd characters", { razorpay_order_id: "order|A1", razorpay_payment_id: "pay_B2", razorpay_signature: SIGNATURE }],
    ["an id that is not text", { razorpay_order_id: 5, razorpay_payment_id: "pay_B2", razorpay_signature: SIGNATURE }],
    ["an id that is too long", { razorpay_order_id: "o".repeat(101), razorpay_payment_id: "pay_B2", razorpay_signature: SIGNATURE }],
    ["no signature", { razorpay_order_id: "order_A1", razorpay_payment_id: "pay_B2" }],
    ["an empty signature", { razorpay_order_id: "order_A1", razorpay_payment_id: "pay_B2", razorpay_signature: "" }],
    ["a signature that is too long", { razorpay_order_id: "order_A1", razorpay_payment_id: "pay_B2", razorpay_signature: "f".repeat(201) }],
  ])("doesn't accept a success with %s – it is a failure with a plain message", (_, fields) => {
    expect(send({ type: "success", ...fields })).toEqual({ type: "failed", message: UNREADABLE_RESULT_MESSAGE });
  });

  it("uses Razorpay's own words for a failure, tidied and shortened", () => {
    expect(send({ type: "failed", description: "  Your payment was declined\nby the bank.  " })).toEqual({
      type: "failed",
      message: "Your payment was declined by the bank.",
    });
    expect((send({ type: "failed", description: "x".repeat(500) }) as { message: string }).message).toHaveLength(200);
  });

  it("has a plain message of its own when Razorpay gave none", () => {
    expect(send({ type: "failed" })).toEqual({ type: "failed", message: PAYMENT_FAILED_MESSAGE });
    expect(send({ type: "failed", description: null })).toEqual({ type: "failed", message: PAYMENT_FAILED_MESSAGE });
    expect(send({ type: "failed", description: "   " })).toEqual({ type: "failed", message: PAYMENT_FAILED_MESSAGE });
  });

  it("ignores messages it doesn't know, and anything that isn't a message", () => {
    for (const data of ["not json", "", "null", "42", '"text"', "[]", JSON.stringify({ type: "boom" }), JSON.stringify({})]) {
      expect(parseCheckoutEvent(data), data).toBeNull();
    }
  });

  it("keeps its messages plain: no codes, no jargon", () => {
    for (const text of [PAYMENT_FAILED_MESSAGE, UNREADABLE_RESULT_MESSAGE, CHECKOUT_LOAD_FAILED_MESSAGE]) {
      expect(text).not.toMatch(/[A-Z][A-Z_]{5,}/); // no raw error codes
      expect(text).not.toMatch(/signature|hmac|razorpay/i); // no jargon
    }
  });
});

describe("isAllowedCheckoutUrl", () => {
  it("lets the checkout page and secure pages through", () => {
    expect(isAllowedCheckoutUrl("about:blank")).toBe(true);
    expect(isAllowedCheckoutUrl(CHECKOUT.pageOrigin)).toBe(true);
    expect(isAllowedCheckoutUrl("https://checkout.razorpay.com/v1/checkout.js")).toBe(true);
    expect(isAllowedCheckoutUrl("https://api.razorpay.com/v1/checkout/embedded")).toBe(true);
    expect(isAllowedCheckoutUrl("https://netbanking.somebank.example/pay")).toBe(true);
  });
  it("refuses plain http, app links, files and nonsense", () => {
    for (const url of ["http://checkout.razorpay.com/", "upi://pay?pa=x@bank", "intent://scan/#Intent;end", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,hi", "not a url", ""]) {
      expect(isAllowedCheckoutUrl(url), url).toBe(false);
    }
  });
});
