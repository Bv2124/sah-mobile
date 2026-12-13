// Payment settings. Payments use Razorpay Checkout inside a WebView (works in Expo Go – no native module, no custom build).
// TEST MODE ONLY (docs/SPEC.md §11): the keys are the server's; the app only receives the public key id with each order.
//
// Razorpay does not publish checksums for checkout.js (it is updated in place), so unlike the map's scripts it can't be
// pinned with Subresource Integrity. That is acceptable here because the app never believes the checkout page: a payment
// only counts once the server has recomputed the signature with its own secret.

export const CHECKOUT = {
  scriptUrl: "https://checkout.razorpay.com/v1/checkout.js",
  /** The name on the checkout page. */
  businessName: "S@H – Service at Home",
  /**
   * The checkout page is given this address (a reserved, unresolvable name, like the map's) so it has a stable origin of
   * its own that is not the API's.
   */
  pageOrigin: "https://sah-app.invalid/",
  /** The accent colour of the checkout form: the brand teal. */
  themeColor: "#4F6F5D",
} as const;
