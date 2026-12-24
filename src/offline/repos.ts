// Reading and writing the offline database: the saved services (cache) and the waiting actions (outbox).
// Pure TypeScript over the small SqlDb interface, so the same SQL is tested on node:sqlite.
import type { SqlDb } from "./schema";
import type { OutboxItem, OutboxPayload, OutboxStatus, OutboxType } from "./types";

type GetDb = () => Promise<SqlDb>;

function parse<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null; // a damaged row is treated as "not saved"
  }
}

// ─── Saved services and lists ───────────────────────────────────────

export interface CachedValue<T> {
  value: T;
  /** When it was saved, an ISO time. */
  updatedAt: string;
}

/** At most this many saved services per person (lists don't count). The least recently opened ones are forgotten first. */
export const MAX_SAVED_SERVICES = 200;

/** A fast 53-bit fingerprint of a text (cyrb53). Only used to notice "nothing changed"; it is not security. */
export function fingerprint(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${text.length}:${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)}`;
}

const isList = (id: string) => id.startsWith("list:");

export function createCacheRepo(getDb: GetDb, now: () => Date = () => new Date(), maxServices = MAX_SAVED_SERVICES) {
  /** Forgets the least recently used saved services beyond the limit. Returns how many were forgotten. */
  async function trim(userId: string, keep: number = maxServices): Promise<number> {
    const db = await getDb();
    const result = await db.runAsync(
      `DELETE FROM services_cache WHERE user_id = ? AND id NOT LIKE 'list:%' AND id NOT IN (
         SELECT id FROM services_cache WHERE user_id = ? AND id NOT LIKE 'list:%'
         ORDER BY COALESCE(accessed_at, updated_at) DESC, id LIMIT ?
       )`,
      userId,
      userId,
      keep,
    );
    return result.changes;
  }

  return {
    /**
     * Saves one service or list for one person. When what is saved is already the same, only its "saved at" time is
     * refreshed (a tiny write) instead of rewriting the whole copy. Afterwards the least recently opened services
     * beyond the limit are forgotten.
     */
    async put(userId: string, id: string, value: unknown): Promise<void> {
      const db = await getDb();
      const json = JSON.stringify(value);
      const hash = fingerprint(json);
      const stamp = now().toISOString();
      const existing = await db.getFirstAsync<{ content_hash: string | null }>(
        "SELECT content_hash FROM services_cache WHERE user_id = ? AND id = ?",
        userId,
        id,
      );
      if (existing && existing.content_hash === hash) {
        await db.runAsync("UPDATE services_cache SET updated_at = ?, accessed_at = ? WHERE user_id = ? AND id = ?", stamp, stamp, userId, id);
        return;
      }
      await db.runAsync(
        "INSERT OR REPLACE INTO services_cache (user_id, id, json, updated_at, content_hash, accessed_at) VALUES (?, ?, ?, ?, ?, ?)",
        userId,
        id,
        json,
        stamp,
        hash,
        stamp,
      );
      if (!isList(id)) await trim(userId);
    },

    /** Forgets one saved service or list. */
    async remove(userId: string, id: string): Promise<void> {
      const db = await getDb();
      await db.runAsync("DELETE FROM services_cache WHERE user_id = ? AND id = ?", userId, id);
    },

    async get<T>(userId: string, id: string): Promise<CachedValue<T> | null> {
      const db = await getDb();
      const row = await db.getFirstAsync<{ json: string; updated_at: string }>(
        "SELECT json, updated_at FROM services_cache WHERE user_id = ? AND id = ?",
        userId,
        id,
      );
      if (!row) return null;
      const value = parse<T>(row.json);
      if (value === null) return null;
      // Remember that it was used, so it is the last to be forgotten. Not worth failing a read for.
      void db.runAsync("UPDATE services_cache SET accessed_at = ? WHERE user_id = ? AND id = ?", now().toISOString(), userId, id).catch(() => undefined);
      return { value, updatedAt: row.updated_at };
    },

    trim,

    /** Saved data that is the same for everyone (labels, checklist). */
    async putShared(key: string, value: unknown): Promise<void> {
      const db = await getDb();
      await db.runAsync("INSERT OR REPLACE INTO app_cache (key, json, updated_at) VALUES (?, ?, ?)", key, JSON.stringify(value), now().toISOString());
    },

    async getShared<T>(key: string): Promise<CachedValue<T> | null> {
      const db = await getDb();
      const row = await db.getFirstAsync<{ json: string; updated_at: string }>("SELECT json, updated_at FROM app_cache WHERE key = ?", key);
      if (!row) return null;
      const value = parse<T>(row.json);
      return value === null ? null : { value, updatedAt: row.updated_at };
    },

    /** Forgets everything saved for one person. */
    async clearUser(userId: string): Promise<void> {
      const db = await getDb();
      await db.runAsync("DELETE FROM services_cache WHERE user_id = ?", userId);
    },

    /** Forgets what was saved for this person before `cutoff` (an ISO time), so old services don't pile up. */
    async pruneUser(userId: string, cutoff: string): Promise<number> {
      const db = await getDb();
      const result = await db.runAsync("DELETE FROM services_cache WHERE user_id = ? AND updated_at < ?", userId, cutoff);
      return result.changes;
    },
  };
}

export type CacheRepo = ReturnType<typeof createCacheRepo>;

// ─── Waiting actions ────────────────────────────────────────────────

interface OutboxRow {
  id: number;
  client_action_id: string;
  user_id: string;
  service_id: string;
  type: string;
  payload_json: string;
  status: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
  retried_at: string | null;
  time_rejected: number;
  skip_time: number;
}

function toItem(row: OutboxRow): OutboxItem {
  return {
    id: row.id,
    clientActionId: row.client_action_id,
    userId: row.user_id,
    serviceId: row.service_id,
    type: row.type as OutboxType,
    payload: parse<OutboxPayload>(row.payload_json) ?? {},
    status: row.status as OutboxStatus,
    attempts: row.attempts,
    lastError: row.last_error,
    createdAt: row.created_at,
    retriedAt: row.retried_at,
    timeRejected: row.time_rejected === 1,
    skipTime: row.skip_time === 1,
  };
}

export interface NewOutboxItem {
  clientActionId: string;
  userId: string;
  serviceId: string;
  type: OutboxType;
  payload: OutboxPayload;
  createdAt: string;
  /** For an action that was already tried once and failed on the way (not at all when it never left the phone). */
  attempts?: number;
  lastError?: string | null;
}

export function createOutboxRepo(getDb: GetDb, now: () => Date = () => new Date()) {
  return {
    async insert(item: NewOutboxItem): Promise<OutboxItem> {
      const db = await getDb();
      const result = await db.runAsync(
        "INSERT INTO outbox (client_action_id, user_id, service_id, type, payload_json, status, attempts, last_error, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)",
        item.clientActionId,
        item.userId,
        item.serviceId,
        item.type,
        JSON.stringify(item.payload),
        item.attempts ?? 0,
        item.lastError ?? null,
        item.createdAt,
      );
      const row = await db.getFirstAsync<OutboxRow>("SELECT * FROM outbox WHERE id = ?", result.lastInsertRowId);
      if (!row) throw new Error("The waiting action could not be saved.");
      return toItem(row);
    },

    /** Everything waiting or failed for one person, in the order it was created. */
    async listForUser(userId: string): Promise<OutboxItem[]> {
      const db = await getDb();
      const rows = await db.getAllAsync<OutboxRow>("SELECT * FROM outbox WHERE user_id = ? ORDER BY id ASC", userId);
      return rows.map(toItem);
    },

    async remove(id: number): Promise<void> {
      const db = await getDb();
      await db.runAsync("DELETE FROM outbox WHERE id = ?", id);
    },

    /** A try that didn't get an answer (no signal, server trouble): it stays pending. */
    async recordAttempt(id: number, attempts: number, lastError: string | null): Promise<void> {
      const db = await getDb();
      await db.runAsync("UPDATE outbox SET attempts = ?, last_error = ? WHERE id = ?", attempts, lastError, id);
    },

    /** The API said no. The message is kept and shown on the service until the person retries or discards it. */
    async markFailed(id: number, attempts: number, message: string, timeRejected = false): Promise<void> {
      const db = await getDb();
      await db.runAsync(
        "UPDATE outbox SET status = 'failed', attempts = ?, last_error = ?, time_rejected = ? WHERE id = ?",
        attempts,
        message,
        timeRejected ? 1 : 0,
        id,
      );
    },

    /** Retry: back to pending with a clean count, and the "too old" clock starts again from now. `skipTime`: send it without `occurredAt`. */
    async reset(id: number, options: { skipTime?: boolean } = {}): Promise<void> {
      const db = await getDb();
      await db.runAsync(
        "UPDATE outbox SET status = 'pending', attempts = 0, last_error = NULL, retried_at = ?, time_rejected = 0, skip_time = ? WHERE id = ?",
        now().toISOString(),
        options.skipTime ? 1 : 0,
        id,
      );
    },

    async clearUser(userId: string): Promise<void> {
      const db = await getDb();
      await db.runAsync("DELETE FROM outbox WHERE user_id = ?", userId);
    },
  };
}

export type OutboxRepo = ReturnType<typeof createOutboxRepo>;

// ─── Half-filled checks ─────────────────────────────────────────────

export function createDraftRepo(getDb: GetDb, now: () => Date = () => new Date()) {
  return {
    /** Saves (or replaces) the draft of one check on one service. */
    async put(userId: string, serviceId: string, phase: string, value: unknown): Promise<void> {
      const db = await getDb();
      await db.runAsync(
        "INSERT OR REPLACE INTO checklist_drafts (user_id, service_id, phase, json, updated_at) VALUES (?, ?, ?, ?, ?)",
        userId,
        serviceId,
        phase,
        JSON.stringify(value),
        now().toISOString(),
      );
    },

    async get<T>(userId: string, serviceId: string, phase: string): Promise<T | null> {
      const db = await getDb();
      const row = await db.getFirstAsync<{ json: string }>(
        "SELECT json FROM checklist_drafts WHERE user_id = ? AND service_id = ? AND phase = ?",
        userId,
        serviceId,
        phase,
      );
      return row ? parse<T>(row.json) : null;
    },

    async remove(userId: string, serviceId: string, phase: string): Promise<void> {
      const db = await getDb();
      await db.runAsync("DELETE FROM checklist_drafts WHERE user_id = ? AND service_id = ? AND phase = ?", userId, serviceId, phase);
    },

    async clearUser(userId: string): Promise<void> {
      const db = await getDb();
      await db.runAsync("DELETE FROM checklist_drafts WHERE user_id = ?", userId);
    },

    /** Forgets drafts not touched since `cutoff` (an ISO time), so abandoned ones don't pile up. */
    async pruneUser(userId: string, cutoff: string): Promise<number> {
      const db = await getDb();
      const result = await db.runAsync("DELETE FROM checklist_drafts WHERE user_id = ? AND updated_at < ?", userId, cutoff);
      return result.changes;
    },
  };
}

export type DraftRepo = ReturnType<typeof createDraftRepo>;
