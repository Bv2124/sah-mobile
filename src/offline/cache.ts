// "Network first, saved copy when there is no signal" (docs/PROMPTS.md M4 step 3). Pure TypeScript with the connection,
// the database and the marks passed in, so it is unit-tested in node.
import { ApiError, NETWORK_MESSAGE, isApiError } from "@/api/errors";
import type { ServiceListItem } from "@/types/api";
import type { CacheRepo } from "./repos";
import type { CacheMarks } from "./store";

export interface FetchDeps {
  online(): boolean;
  repo: Pick<CacheRepo, "put" | "get" | "putShared" | "getShared" | "remove">;
  marks: CacheMarks;
  /** False once this person has signed out: an answer that arrives late is not saved for them. */
  mayKeep?(userId: string): boolean;
}

const isNoConnection = (error: unknown) => isApiError(error) && (error.code === "NETWORK" || error.status === undefined);

/**
 * Loads from the API and saves what came back. With no connection – the phone says so, or the request found none – the
 * saved copy is returned instead, and `marks` records when it was saved so the screen can say so. Any other error (the
 * API said no, the server is having trouble) is passed on: a saved copy is not a stand-in for those.
 *
 * `userId` null means "don't save for this person" (clients, and nobody signed in): it then just loads.
 * `shared` saves under the same key for everyone (labels, checklist) instead of per person.
 */
export async function networkFirst<T>(
  deps: FetchDeps,
  options: { userId: string | null; id: string; load: () => Promise<T>; shared?: boolean },
): Promise<T> {
  const { userId, id, load, shared = false } = options;
  if (userId === null && !shared) return load();

  const save = async (value: T) => {
    if (!shared && deps.mayKeep?.(userId as string) === false) return;
    await (shared ? deps.repo.putShared(id, value) : deps.repo.put(userId as string, id, value)).catch(() => undefined);
  };
  const read = () => (shared ? deps.repo.getShared<T>(id) : deps.repo.get<T>(userId as string, id));

  let failure: unknown = new ApiError("NETWORK", NETWORK_MESSAGE);
  if (deps.online()) {
    try {
      const value = await load();
      deps.marks.clear(id);
      await save(value);
      return value;
    } catch (error) {
      // Gone, or no longer this person's to see: the saved copy (address, phone, care notes) goes too.
      if (!shared && isApiError(error) && error.code === "NOT_FOUND") {
        await deps.repo.remove(userId as string, id).catch(() => undefined);
      }
      if (!isNoConnection(error)) throw error;
      failure = error;
    }
  }

  const saved = await read().catch(() => null);
  if (saved) {
    deps.marks.set(id, saved.updatedAt);
    return saved.value;
  }
  throw failure;
}

/** Cache ids of the lists (the first page of each). */
export const listCacheId = (kind: "upcoming" | "past" | "today") => `list:${kind}`;

/** Services in these statuses are worth having ready for a visit without a signal. */
const ACTIVE = new Set(["ASSIGNED", "IN_PROGRESS", "ON_HOLD"]);

/** A saved service younger than this is not fetched again by the background top-up. */
export const FRESH_FOR_MS = 5 * 60_000;
/** The most services fetched in one top-up. */
export const PREFETCH_LIMIT = 10;

/**
 * After the Today list loads, quietly saves the services in it that the person might open without a signal and that
 * aren't saved recently. One at a time; any failure (including no signal) just ends the top-up. Returns how many were saved.
 */
export async function prefetchDetails(
  deps: Pick<FetchDeps, "repo"> & { now(): number },
  userId: string,
  items: readonly Pick<ServiceListItem, "id" | "status">[],
  load: (id: string) => Promise<unknown>,
): Promise<number> {
  let saved = 0;
  for (const item of items.filter((i) => ACTIVE.has(i.status)).slice(0, PREFETCH_LIMIT)) {
    const existing = await deps.repo.get(userId, item.id).catch(() => null);
    if (existing && deps.now() - Date.parse(existing.updatedAt) < FRESH_FOR_MS) continue;
    try {
      await deps.repo.put(userId, item.id, await load(item.id));
      saved++;
    } catch {
      return saved;
    }
  }
  return saved;
}
