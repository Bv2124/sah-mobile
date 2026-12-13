import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createReview } from "@/api/reviews";
import type { ReviewInput, ServiceDetail } from "@/types/api";

/**
 * The client's review. It needs a connection, like every client action. On success the service on screen is replaced by
 * the one the API returns, so "Leave a review" turns into the read-only review straight away.
 */
export function useCreateReview(serviceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReviewInput) => createReview(serviceId, input),
    onSuccess: (updated: ServiceDetail) => {
      queryClient.setQueryData(["service", serviceId], updated);
      void queryClient.invalidateQueries({ queryKey: ["services"] });
    },
  });
}
