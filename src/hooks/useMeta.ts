import { useQuery } from "@tanstack/react-query";
import { fetchMeta } from "@/offline/runtime";

/**
 * Labels, reasons, regions, the checklist and the booking window. Loaded once and kept for the whole session. A copy is
 * also saved on the phone, so the checks can be filled in without a signal.
 */
export function useMeta() {
  return useQuery({
    queryKey: ["meta"],
    queryFn: fetchMeta,
    staleTime: Infinity,
    gcTime: Infinity,
  });
}
