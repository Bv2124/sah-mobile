import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { ApiError } from "@/api/errors";
import {
  cancelService,
  createService,
  getService,
  listLatestServices,
  quoteService,
  requestCoTech,
  type ServiceScope,
} from "@/api/services";
import { checkWhetherBooked, type BookingCheck } from "@/components/service/bookingCheck";
import { useAuth } from "@/auth/AuthProvider";
import { listCacheId } from "@/offline/cache";
import { projectListItem, projectService } from "@/offline/localRules";
import type { ActionResult } from "@/offline/outbox";
import { enqueue, fetchService, fetchServicesPage, isOfflineRole, type ListKind } from "@/offline/runtime";
import type { ActionInput } from "@/offline/types";
import { useIsLive } from "@/realtime/hooks";
import { MAX_LIST_PAGES, useRestartIfTrimmed } from "./boundedPages";
import { useFocusPolling } from "./useFocusPolling";
import type {
  CancelServiceInput,
  CreateServiceInput,
  QuoteInput,
  RequestCancelInput,
  RequestCoTechInput,
  RequestHoldInput,
  SaveChecklistInput,
  ServiceDetail,
} from "@/types/api";
import { endOfDayInKolkata } from "@/utils/time";
import { useCachedAt, useServiceSync, useSyncByService } from "./useOffline";

/**
 * How often an open service refreshes by itself. While the live connection is up, changes arrive on their own
 * (service:updated), so this is only a slow safety net; without it, the screen checks more often.
 */
export const OPEN_SERVICE_POLL_MS = 20_000;
export const OPEN_SERVICE_POLL_LIVE_MS = 60_000;

/** Whose services are kept on the phone for offline use: technicians and trainees. Anyone else: null (nothing is saved). */
function useOfflineUserId(): string | null {
  const { user } = useAuth();
  return user && isOfflineRole(user.role) ? user.id : null;
}

function useServiceList(kind: ListKind, scope: ServiceScope, to?: string) {
  const userId = useOfflineUserId();
  const byService = useSyncByService();
  const queryKey = kind === "today" ? ["services", "today", to] : ["services", scope];
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchServicesPage(userId, kind, { scope, ...(to ? { to } : {}), cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    // A deep list keeps only the newest pages in memory, so a refresh doesn't refetch dozens of pages.
    maxPages: MAX_LIST_PAGES,
  });
  const refetch = useRestartIfTrimmed(queryKey, query.refetch);
  // A service the person has started, resumed or completed without a signal shows its new status, with "Waiting to sync".
  const items = useMemo(
    () => (query.data?.pages.flatMap((page) => page.items) ?? []).map((item) => projectListItem(item, byService.get(item.id)?.waiting ?? [])),
    [query.data, byService],
  );
  /** When the list on screen was saved, if it is the saved copy and not fresh from the API. */
  const savedAt = useCachedAt(listCacheId(kind));
  return { ...query, refetch: refetch as typeof query.refetch, items, savedAt };
}

/** My services, one page at a time. `items` joins every page loaded so far. */
export function useServices(scope: ServiceScope) {
  return useServiceList(scope, scope);
}

/**
 * The technician's "Today" list: services that are still open and start on or before the end of the day 7 days from now
 * (Asia/Kolkata), soonest first. Overdue open services stay at the top so nothing is forgotten.
 */
export function useTodayServices() {
  return useServiceList("today", "upcoming", endOfDayInKolkata(7));
}

/**
 * One service. While it is open it refreshes by itself – changes arrive instantly over the live connection, and every
 * 20 seconds (60 while connected) as a safety net – so a client's answer shows up without pulling down.
 * For a technician or trainee the data is the last copy from the API with their waiting actions put on top.
 */
export function useService(id: string) {
  const { user } = useAuth();
  const userId = useOfflineUserId();
  const { waiting } = useServiceSync(id);
  const userName = user?.name;
  const userKey = user?.id;
  const live = useIsLive();
  // refetch is only known once the query exists; the ref lets the focus hook call it.
  const refetchRef = useRef<() => unknown>(() => undefined);
  const focused = useFocusPolling(() => refetchRef.current());

  const select = useCallback(
    (service: ServiceDetail): ServiceDetail =>
      userKey !== undefined && userName !== undefined && waiting.length > 0
        ? projectService(service, waiting, { id: userKey, name: userName })
        : service,
    [waiting, userKey, userName],
  );

  const query = useQuery({
    queryKey: ["service", id],
    queryFn: () => fetchService(userId, id),
    enabled: id.length > 0,
    select,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === "COMPLETED" || status === "CANCELLED") return false;
      if (!focused) return false; // covered by another screen (e.g. its chat): no polling until it is back on top
      return live ? OPEN_SERVICE_POLL_LIVE_MS : OPEN_SERVICE_POLL_MS;
    },
  });
  useEffect(() => {
    refetchRef.current = query.refetch;
  }, [query.refetch]);
  return query;
}

/** Offline facts about one service: when the copy on screen was saved (if it is a saved copy) and what is waiting. */
export function useServiceOffline(id: string) {
  const savedAt = useCachedAt(id);
  const { waiting, failed } = useServiceSync(id);
  return { savedAt, waiting, failed };
}

/** Checks the times and price. Saves nothing. */
export function useQuote() {
  return useMutation({ mutationFn: (input: QuoteInput) => quoteService(input) });
}

/**
 * "Did my booking go through?": after a booking that got no answer, looks at the client's newest services for the same
 * time and address made during this attempt. If it is there, it is put in the cache so its screen opens at once.
 */
export function useCheckBooking() {
  const queryClient = useQueryClient();
  return useCallback(
    async (input: Pick<CreateServiceInput, "serviceDate" | "startTime" | "endTime" | "address">, attemptStartedAt: number): Promise<BookingCheck> => {
      const result = await checkWhetherBooked({ listLatest: listLatestServices, getService, now: Date.now }, input, attemptStartedAt);
      if (result.kind === "found") {
        queryClient.setQueryData(["service", result.service.id], result.service);
        void queryClient.invalidateQueries({ queryKey: ["services"] });
      }
      return result;
    },
    [queryClient],
  );
}

export function useCreateService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateServiceInput) => createService(input),
    onSuccess: (created) => {
      queryClient.setQueryData(["service", created.id], created);
      void queryClient.invalidateQueries({ queryKey: ["services"] });
    },
  });
}

/**
 * Actions that need a connection. They return the updated service, which we keep as the service's data right away
 * and refresh the lists, so the screen and the lists agree.
 */
function useOnlineAction<TInput>(
  id: string,
  run: (serviceId: string, input: TInput) => Promise<ServiceDetail>,
  alsoRefresh: readonly (readonly string[])[] = [],
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TInput) => run(id, input),
    onSuccess: (updated: ServiceDetail) => {
      queryClient.setQueryData(["service", id], updated);
      void queryClient.invalidateQueries({ queryKey: ["services"] });
      for (const queryKey of alsoRefresh) void queryClient.invalidateQueries({ queryKey });
    },
  });
}

/**
 * The service-day actions that work without a signal (docs/SPEC.md §6): each is sent now when there is a connection, or
 * kept on the phone and sent later. The result says which ("sent" or "queued"); screens usually don't need to care.
 */
function useServiceDayAction<TInput>(serviceId: string, toAction: (input: TInput) => ActionInput) {
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: TInput): Promise<ActionResult> => {
      if (!user) throw new ApiError("UNAUTHENTICATED", "Please sign in again.");
      return enqueue({ id: user.id, name: user.name }, serviceId, toAction(input));
    },
  });
}

export const useCancelService = (id: string) =>
  // A cancellation can create a fee to pay or a refund, so the payment lists are fetched again too.
  useOnlineAction<CancelServiceInput>(id, (serviceId, input) => cancelService(serviceId, input), [["payments"]]);

export const useStartService = (id: string) => useServiceDayAction<void>(id, () => ({ type: "start" }));

export const useResumeService = (id: string) => useServiceDayAction<void>(id, () => ({ type: "resume" }));

export const useCompleteService = (id: string) => useServiceDayAction<void>(id, () => ({ type: "complete" }));

export const useSaveChecklist = (id: string) =>
  useServiceDayAction<SaveChecklistInput>(id, (input) => {
    const payload = {
      phase: input.phase,
      items: input.items,
      ...(input.homeConditionNote ? { homeConditionNote: input.homeConditionNote } : {}),
    };
    return input.phase === "PRE" ? { type: "pre-check", payload } : { type: "post-check", payload };
  });

export const useRequestHold = (id: string) =>
  useServiceDayAction<RequestHoldInput>(id, (input) => ({ type: "hold-request", payload: { reason: input.reason } }));

export const useRequestCancel = (id: string) =>
  useServiceDayAction<RequestCancelInput>(id, (input) => ({
    type: "cancel-request",
    payload: { cancelReason: input.cancelReason, ...(input.note ? { note: input.note } : {}) },
  }));

/** Asking for a co-technician needs a connection (it isn't one of the offline actions). */
export const useRequestCoTech = (id: string) =>
  useOnlineAction<RequestCoTechInput | void>(id, (serviceId, input) => requestCoTech(serviceId, input as RequestCoTechInput | undefined));
