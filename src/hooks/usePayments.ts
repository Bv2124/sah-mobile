import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createPaymentOrder, getCancelPreview, listPayments, listPayouts, verifyPayment } from "@/api/payments";
import type { PaymentProof, ServiceDetail } from "@/types/api";

/** The client's payments. "to-pay" asks only for the unpaid ones; "all" is everything. */
export type PaymentScope = "to-pay" | "all";

export function usePaymentList(scope: PaymentScope) {
  return useInfiniteQuery({
    queryKey: ["payments", scope],
    queryFn: ({ pageParam }) => listPayments({ ...(scope === "to-pay" ? { status: "PENDING" as const } : {}), cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/** The technician's (or trainee's) payouts, newest first. */
export function usePayoutList() {
  return useInfiniteQuery({
    queryKey: ["payouts"],
    queryFn: ({ pageParam }) => listPayouts(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/** Asks for the order Checkout pays. Safe to repeat: the server hands back the same order. */
export function useCreatePaymentOrder(serviceId: string) {
  return useMutation({ mutationFn: () => createPaymentOrder(serviceId) });
}

/**
 * Tells the server what Checkout returned. On success the service on screen becomes the one the server returns (paid, and
 * no longer offering "Pay"), and the payment lists are fetched again. Safe to repeat with the same proof.
 */
export function useVerifyPayment(serviceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (proof: PaymentProof) => verifyPayment(serviceId, proof),
    onSuccess: (updated: ServiceDetail) => {
      queryClient.setQueryData(["service", serviceId], updated);
      void queryClient.invalidateQueries({ queryKey: ["services"] });
      void queryClient.invalidateQueries({ queryKey: ["payments"] });
    },
  });
}

/**
 * The cancellation fee for the chosen reason, fetched again whenever the reason changes (the fee depends on it) and never
 * reused from an earlier look: the fee also depends on the time. Only runs while `enabled` (a reason is chosen).
 */
export function useCancelPreview(serviceId: string, reason: string, enabled: boolean) {
  return useQuery({
    queryKey: ["cancel-preview", serviceId, reason],
    queryFn: () => getCancelPreview(serviceId, reason),
    enabled: enabled && reason !== "",
    staleTime: 0,
    gcTime: 0,
    retry: 1,
  });
}
