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

export function createCacheRepo(getDb: GetDb, now: () => Date = () => new Date()) {
  return {
    /** Saves (or replaces) one service or list for one person. */
    async put(userId: string, id: string, value: unknown): Promise<void> {
      const db = await getDb();
      await db.runAsync(
        "INSERT OR REPLACE INTO services_cache (user_id, id, json, updated_at) VALUES (?, ?, ?, ?)",
        userId,
        id,
        JSON.stringify(value),
        now().toISOString(),
      );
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
      return value === null ? null : { value, updatedAt: row.updated_at };
    },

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

export function createOutboxRepo(getDb: GetDb) {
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
    async markFailed(id: number, attempts: number, message: string): Promise<void> {
      const db = await getDb();
      await db.runAsync("UPDATE outbox SET status = 'failed', attempts = ?, last_error = ? WHERE id = ?", attempts, message, id);
    },

    /** Retry: back to pending with a clean count. */
    async reset(id: number): Promise<void> {
      const db = await getDb();
      await db.runAsync("UPDATE outbox SET status = 'pending', attempts = 0, last_error = NULL WHERE id = ?", id);
    },

    async clearUser(userId: string): Promise<void> {
      const db = await getDb();
      await db.runAsync("DELETE FROM outbox WHERE user_id = ?", userId);
    },
  };
}

export type OutboxRepo = ReturnType<typeof createOutboxRepo>;
