import { useMutation, useQueryClient } from "@tanstack/react-query";
import { approveRequest, declineRequest } from "@/api/requests";
import type { DecideRequestResult } from "@/types/api";

export interface DecideInput {
  requestId: string;
  note?: string;
}

/**
 * The client answers a pause (hold) request on one of their services. The answer comes back with the updated service,
 * so the screen shows "On hold" (or the unchanged service) straight away.
 */
function useDecide(serviceId: string, run: (requestId: string, input: { note?: string }) => Promise<DecideRequestResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, note }: DecideInput) => run(requestId, note ? { note } : {}),
    onSuccess: (result) => {
      queryClient.setQueryData(["service", serviceId], result.service);
      void queryClient.invalidateQueries({ queryKey: ["services"] });
    },
  });
}

export const useApproveRequest = (serviceId: string) => useDecide(serviceId, approveRequest);
export const useDeclineRequest = (serviceId: string) => useDecide(serviceId, declineRequest);
