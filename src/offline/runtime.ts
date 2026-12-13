// Connects the pure offline pieces to the app: the database, the connection, the API and the query cache. One of each
// for the whole app. Screens use the hooks in src/hooks/useOffline.ts and src/hooks/useServices.ts, not this file.
import { randomUUID } from "expo-crypto";
import { AppState } from "react-native";
import { listServices, requestCancel, requestHold, resumeService, saveChecklist, startService, completeService, getService, type ServiceScope } from "@/api/services";
import { getMeta } from "@/api/meta";
import { queryClient } from "@/api/queryClient";
import type { Meta, Role, ServiceDetail, ServiceListPage } from "@/types/api";
import { listCacheId, networkFirst, prefetchDetails, type FetchDeps } from "./cache";
import { OFFLINE_SUPPORTED, cacheRepo, outboxRepo } from "./db";
import type { LocalUser } from "./localRules";
import { isOnline, refreshConnection, watchConnection } from "./network";
import { enqueueAction, type ActionResult, type EnqueueDeps } from "./outbox";
import { createCacheMarks, createStore } from "./store";
import { REGULAR_FLUSH_MS, SyncEngine, type FlushSummary } from "./sync";
import type { ActionInput, ChecklistPayload, OutboxItem, SendableAction } from "./types";

/** Technicians and trainees run the service day, so they are the ones whose services are kept for offline use. */
export const isOfflineRole = (role: Role | undefined): boolean => role === "TECHNICIAN" || role === "TRAINEE";

/** Saved copies older than this are forgotten when the app starts. */
const KEEP_SAVED_DAYS = 30;

export const marks = createCacheMarks();
export const outboxStore = createStore<readonly OutboxItem[]>([]);

let activeUserId: string | null = null;

async function refreshOutbox(): Promise<void> {
  if (activeUserId === null || !OFFLINE_SUPPORTED) {
    outboxStore.set([]);
    return;
  }
  try {
    outboxStore.set(await outboxRepo.listForUser(activeUserId));
  } catch {
    // The database isn't readable right now; keep showing what we had.
  }
}

// ─── Fetching with a saved copy ─────────────────────────────────────

const fetchDeps: FetchDeps = { online: isOnline, repo: cacheRepo, marks };

/** One service. `userId` null = don't save it for offline use (for example a client's). */
export function fetchService(userId: string | null, id: string): Promise<ServiceDetail> {
  return networkFirst(fetchDeps, { userId, id, load: () => getService(id) });
}

export type ListKind = "upcoming" | "past" | "today";

/** One page of a list. Only the first page is saved. For the Today list, the services in it are then saved quietly too. */
export async function fetchServicesPage(
  userId: string | null,
  kind: ListKind,
  params: { scope: ServiceScope; to?: string; cursor?: string },
): Promise<ServiceListPage> {
  if (params.cursor !== undefined || userId === null) return listServices(params);
  const id = listCacheId(kind);
  const page = await networkFirst(fetchDeps, { userId, id, load: () => listServices(params) });
  if (kind === "today" && !(id in marks.store.getSnapshot()) && isOnline()) {
    void prefetchDetails({ repo: cacheRepo, now: Date.now }, userId, page.items, getService);
  }
  return page;
}

/** The labels, reasons and checklist: saved for everyone, so the checks can be filled in without a signal. */
export function fetchMeta(): Promise<Meta> {
  return networkFirst(fetchDeps, { userId: null, shared: true, id: "meta", load: getMeta });
}

// ─── Sending ────────────────────────────────────────────────────────

function sendAction(action: SendableAction): Promise<ServiceDetail> {
  const { clientActionId, serviceId, payload } = action;
  switch (action.type) {
    case "start":
      return startService(serviceId, { clientActionId });
    case "resume":
      return resumeService(serviceId, { clientActionId });
    case "complete":
      return completeService(serviceId, { clientActionId });
    case "pre-check":
    case "post-check":
      return saveChecklist(serviceId, { ...(payload as ChecklistPayload), clientActionId });
    case "hold-request":
      return requestHold(serviceId, { ...(payload as { reason: string }), clientActionId });
    case "cancel-request":
      return requestCancel(serviceId, { ...(payload as { cancelReason: string; note?: string }), clientActionId });
  }
}

/** A service came back from the API (an action went through): show it, save it, refresh the lists. */
async function keepFresh(userId: string, service: ServiceDetail): Promise<void> {
  queryClient.setQueryData(["service", service.id], service);
  marks.clear(service.id);
  void queryClient.invalidateQueries({ queryKey: ["services"] });
  // Someone who has just signed out must not leave a saved copy behind.
  if (userId === activeUserId) await cacheRepo.put(userId, service.id, service).catch(() => undefined);
}

let retryTimer: ReturnType<typeof setTimeout> | null = null;

/** Wakes the engine when the first back-off ends. */
function scheduleRetry(): void {
  if (retryTimer !== null) clearTimeout(retryTimer);
  retryTimer = null;
  const delay = engine.nextRetryIn();
  if (delay === null || activeUserId === null) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (isOnline()) void engine.flush();
  }, delay + 50);
}

export const engine = new SyncEngine({
  userId: () => activeUserId,
  repo: outboxRepo,
  send: (item) => sendAction(item),
  now: Date.now,
  onSent: (item, service) => keepFresh(item.userId, service),
  onChange: () => {
    void refreshOutbox();
    scheduleRetry();
  },
});

/** Does a service-day action now, or keeps it to send later (see outbox.ts). Without offline storage it is simply sent. */
export async function enqueue(user: LocalUser, serviceId: string, action: ActionInput): Promise<ActionResult> {
  if (!OFFLINE_SUPPORTED) {
    const { type } = action;
    const payload = "payload" in action ? action.payload : {};
    const service = await sendAction({ clientActionId: randomUUID(), serviceId, type, payload });
    queryClient.setQueryData(["service", service.id], service);
    void queryClient.invalidateQueries({ queryKey: ["services"] });
    return { kind: "sent", service };
  }
  const deps: EnqueueDeps = {
    online: isOnline,
    send: sendAction,
    repo: outboxRepo,
    engine,
    getBase: (id) => queryClient.getQueryData<ServiceDetail>(["service", id]),
    onSent: (service) => keepFresh(user.id, service),
    onChange: () => {
      void refreshOutbox();
      scheduleRetry();
    },
    now: () => new Date(),
    uuid: randomUUID,
  };
  return enqueueAction(deps, user, serviceId, action);
}

/** Try a failed action again. */
export async function retryItem(item: OutboxItem): Promise<void> {
  await outboxRepo.reset(item.id);
  engine.forget(item.id);
  await refreshOutbox();
  if (isOnline()) void engine.flush({ force: true });
}

/** Give up on a failed action. What the service really looks like on the server is shown again. */
export async function discardItem(item: OutboxItem): Promise<void> {
  await outboxRepo.remove(item.id);
  engine.forget(item.id);
  await refreshOutbox();
  void queryClient.invalidateQueries({ queryKey: ["service", item.serviceId] });
  void queryClient.invalidateQueries({ queryKey: ["services"] });
  if (isOnline()) void engine.flush();
}

/** "Sync now": check the connection, then send everything that is waiting, ignoring any back-off. */
export async function syncNow(): Promise<SyncNowResult> {
  if (!(await refreshConnection())) return { kind: "offline" };
  const summary = await engine.flush({ force: true });
  void queryClient.invalidateQueries();
  return { kind: "done", summary };
}

export type SyncNowResult = { kind: "offline" } | { kind: "done"; summary: FlushSummary };

// ─── Starting and stopping ──────────────────────────────────────────

/**
 * Starts syncing for a signed-in technician or trainee: sends what was left from last time, then again when the
 * connection returns, when the app comes to the front, and every 60 seconds while online. Returns the stop function.
 */
export function startOfflineRuntime(userId: string): () => void {
  if (!OFFLINE_SUPPORTED) return () => undefined;
  activeUserId = userId;
  void refreshOutbox();
  const cutoff = new Date(Date.now() - KEEP_SAVED_DAYS * 24 * 3600_000).toISOString();
  void cacheRepo.pruneUser(userId, cutoff).catch(() => undefined);

  const flushIfOnline = (force: boolean) => {
    if (isOnline()) void engine.flush({ force });
  };
  const stopWatching = watchConnection((online) => {
    if (!online) return;
    flushIfOnline(true);
    // Whatever was answered from a saved copy is refreshed now that there is a connection.
    void queryClient.invalidateQueries();
  });
  const appState = AppState.addEventListener("change", (state) => {
    if (state === "active") void refreshConnection().then(() => flushIfOnline(true));
  });
  const interval = setInterval(() => flushIfOnline(false), REGULAR_FLUSH_MS);
  void refreshConnection().then(() => flushIfOnline(true));

  return () => {
    clearInterval(interval);
    appState.remove();
    stopWatching();
    if (retryTimer !== null) clearTimeout(retryTimer);
    retryTimer = null;
    activeUserId = null;
    outboxStore.set([]);
  };
}

/** Sign-out: forgets this person's saved services and waiting actions. */
export async function clearOfflineData(userId: string): Promise<void> {
  if (!OFFLINE_SUPPORTED) return;
  // Stop sending and saving for this person first, so nothing in flight writes after the clean-up.
  if (activeUserId === userId) activeUserId = null;
  try {
    await Promise.all([cacheRepo.clearUser(userId), outboxRepo.clearUser(userId)]);
  } catch {
    // Nothing more can be done; signing out goes on.
  }
  outboxStore.set([]);
}
