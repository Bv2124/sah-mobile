// The page that runs Razorpay Checkout inside a WebView, built as one HTML string. Pure (no react-native), so vitest can check
// what it contains. It opens the checkout for one order straight away and reports what happened with postMessage:
//   { type: "ready" } · { type: "success", razorpay_order_id, razorpay_payment_id, razorpay_signature }
//   { type: "failed", description } · { type: "dismissed" } · { type: "error", reason }
// (parsed by ./checkoutProtocol.ts). The order is made by the server; the amount shown is the order's.
import { CHECKOUT } from "@/constants/payments";
import type { PaymentOrder } from "@/types/api";
import { safeJson } from "@/utils/safeJson";

export interface CheckoutPage {
  order: PaymentOrder;
  scriptUrl?: string;
  businessName?: string;
}

export function buildCheckoutHtml({ order, scriptUrl = CHECKOUT.scriptUrl, businessName = CHECKOUT.businessName }: CheckoutPage): string {
  // Everything the page needs, as data: the client's own name and email can contain anything, so nothing is pasted into code.
  const config = {
    keyId: order.keyId,
    orderId: order.orderId,
    amountPaise: order.amountPaise,
    currency: order.currency,
    description: `Service ${order.serviceCode}`,
    businessName,
    name: order.name,
    email: order.email,
    phone: order.phone,
    themeColor: CHECKOUT.themeColor,
  };
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  html, body { height: 100%; margin: 0; background: #F3EFE3; color: #34503F; font: 16px sans-serif; }
  #wait { padding: 32px 24px; text-align: center; }
</style>
</head>
<body>
<div id="wait">Opening secure checkout…</div>
<script>
  function sahPost(message) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }
</script>
<script src="${scriptUrl}" onerror="sahPost({ type: 'error', reason: 'script' })"></script>
<script>
(function () {
  var CONFIG = ${safeJson(config)};
  if (!window.Razorpay) { sahPost({ type: 'error', reason: 'razorpay' }); return; }

  var checkout = new window.Razorpay({
    key: CONFIG.keyId,
    order_id: CONFIG.orderId,
    amount: CONFIG.amountPaise,
    currency: CONFIG.currency,
    name: CONFIG.businessName,
    description: CONFIG.description,
    prefill: { name: CONFIG.name, email: CONFIG.email, contact: CONFIG.phone },
    theme: { color: CONFIG.themeColor },
    handler: function (response) {
      sahPost({
        type: 'success',
        razorpay_order_id: response.razorpay_order_id,
        razorpay_payment_id: response.razorpay_payment_id,
        razorpay_signature: response.razorpay_signature
      });
    },
    modal: {
      escape: false,
      backdropclose: false,
      ondismiss: function () { sahPost({ type: 'dismissed' }); }
    }
  });
  checkout.on('payment.failed', function (response) {
    sahPost({ type: 'failed', description: response && response.error ? response.error.description : null });
  });

  sahPost({ type: 'ready' });
  checkout.open();
})();
</script>
</body>
</html>`;
}
