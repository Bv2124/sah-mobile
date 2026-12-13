import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { getPromotionStatus, listMyTraining } from "@/api/training";
import type { TrainingStatus } from "@/types/api";

/** My training, one page at a time. `items` joins every page loaded so far. */
export function useTraining(status: TrainingStatus) {
  const query = useInfiniteQuery({
    queryKey: ["training", status],
    queryFn: ({ pageParam }) => listMyTraining({ status, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data]);
  return { ...query, items };
}

/** The trainee's progress towards promotion (trainings done, co-technician services done). */
export function usePromotionStatus() {
  return useQuery({ queryKey: ["promotion-status"], queryFn: getPromotionStatus });
}
