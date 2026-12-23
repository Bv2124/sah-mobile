import type { CancelPreview, PaymentOrder, PaymentPage, PaymentProof, PaymentStatus, PayoutPage, ServiceDetail } from "@/types/api";
import { request } from "./client";

export const PAYMENT_PAGE_SIZE = 20;

/** The client's payments, newest service first. */
export function listPayments(params: { status?: PaymentStatus; cursor?: string } = {}) {
  const query = new URLSearchParams({ limit: String(PAYMENT_PAGE_SIZE) });
  if (params.status) query.set("status", params.status);
  if (params.cursor) query.set("cursor", params.cursor);
  return request<PaymentPage>(`/payments?${query.toString()}`);
}

/** The technician's (or trainee's) payouts, newest first. */
export function listPayouts(cursor?: string) {
  const query = new URLSearchParams({ limit: String(PAYMENT_PAGE_SIZE) });
  if (cursor) query.set("cursor", cursor);
  return request<PayoutPage>(`/payouts?${query.toString()}`);
}

/** Makes (or gets back) the order Checkout pays. Asking again returns the same order. */
export const createPaymentOrder = (serviceId: string) =>
  request<PaymentOrder>(`/payments/${encodeURIComponent(serviceId)}/order`, { method: "POST", body: {} });

/**
 * Tells the server what Checkout returned. The server checks the signature and only then marks the service paid; it is
 * safe to send the same proof again. Returns the service as it is now.
 */
export const verifyPayment = (serviceId: string, proof: PaymentProof) =>
  request<ServiceDetail>(`/payments/${encodeURIComponent(serviceId)}/verify`, { method: "POST", body: proof });

/** What cancelling would cost right now, for the reason chosen (the fee depends on it). Changes nothing. */
export const getCancelPreview = (serviceId: string, reason: string) =>
  request<CancelPreview>(`/payments/${encodeURIComponent(serviceId)}/cancel-preview?reason=${encodeURIComponent(reason)}`);
