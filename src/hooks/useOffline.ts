import { useMemo, useSyncExternalStore } from "react";
import { groupByService, type ServiceSync } from "@/offline/localRules";
import { marks, outboxStore } from "@/offline/runtime";
import { syncLabelFor } from "@/offline/syncText";
import type { OutboxItem } from "@/offline/types";

const NOTHING: ServiceSync = { waiting: [], failed: [] };

/** Every action of the signed-in person that is waiting to sync or failed, oldest first. */
export function useOutboxItems(): readonly OutboxItem[] {
  return useSyncExternalStore(outboxStore.subscribe, outboxStore.getSnapshot, outboxStore.getSnapshot);
}

/** Waiting and failed actions of each service. */
export function useSyncByService(): Map<string, ServiceSync> {
  const items = useOutboxItems();
  return useMemo(() => groupByService(items), [items]);
}

/**
 * For a list: the sync badge text of each service, looked up by id. The outbox is grouped once here, not once per row, and
 * the answer is a plain string (or null), so a row only changes when its own badge does.
 */
export function useSyncLabels(): (serviceId: string) => string | null {
  const byService = useSyncByService();
  return useMemo(() => (serviceId: string) => syncLabelFor(byService.get(serviceId)), [byService]);
}

/** The waiting and failed actions of one service. */
export function useServiceSync(serviceId: string): ServiceSync {
  const byService = useSyncByService();
  return byService.get(serviceId) ?? NOTHING;
}

/** How many actions are waiting, and how many the API refused. */
export function useSyncCounts(): { waiting: number; failed: number } {
  const items = useOutboxItems();
  return useMemo(() => {
    const failed = items.filter((item) => item.status === "failed").length;
    return { waiting: items.length - failed, failed };
  }, [items]);
}

/** When the copy shown for this cache id was saved, if it is being shown instead of fresh data. Otherwise null. */
export function useCachedAt(cacheId: string): string | null {
  const all = useSyncExternalStore(marks.store.subscribe, marks.store.getSnapshot, marks.store.getSnapshot);
  return all[cacheId] ?? null;
}
