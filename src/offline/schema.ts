// The phone's offline database: the minimal SQL interface we use, and the versioned migrations. Pure TypeScript – the
// real database comes from expo-sqlite (db.ts); the tests run the same SQL on node:sqlite.

export type SqlValue = string | number | null;

/** The subset of expo-sqlite's async database that the offline code uses. */
export interface SqlDb {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, ...params: SqlValue[]): Promise<{ changes: number; lastInsertRowId: number }>;
  getAllAsync<T>(source: string, ...params: SqlValue[]): Promise<T[]>;
  getFirstAsync<T>(source: string, ...params: SqlValue[]): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

export interface Migration {
  version: number;
  sql: string;
}

/**
 * Versioned migrations. Never edit one that has shipped: add the next number. `PRAGMA user_version` records how many
 * have run on this phone.
 *
 * services_cache – one row per saved service or list, kept per signed-in person (user_id): two people can use one phone
 *                  and a service can be on both their lists. Lists are stored under ids like "list:upcoming".
 * outbox         – actions waiting to be sent, in creation order (id). client_action_id is the id the API uses to
 *                  recognise a repeat of the same action.
 * app_cache      – data that is the same for everyone (the labels and checklist from /meta).
 *
 * Version 2 – services_cache.content_hash (skip rewriting a copy that hasn't changed) and accessed_at (drop the least
 *             recently opened copies when there are too many); outbox.retried_at (when a person pressed Retry, so the
 *             "older than 7 days" rule counts from then); checklist_drafts (a half-filled check survives the app closing).
 * Version 3 – outbox.time_rejected (the API refused the action's `occurredAt`, so "Retry without time" is offered) and
 *             outbox.skip_time (send it without `occurredAt`).
 */
export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE services_cache (
        user_id TEXT NOT NULL,
        id TEXT NOT NULL,
        json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, id)
      );
      CREATE TABLE outbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_action_id TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        service_id TEXT NOT NULL,
        type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'failed')),
        attempts INTEGER NOT NULL DEFAULT 0,
        last_error TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX outbox_user_idx ON outbox (user_id, id);
      CREATE TABLE app_cache (
        key TEXT PRIMARY KEY,
        json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    sql: `
      ALTER TABLE services_cache ADD COLUMN content_hash TEXT;
      ALTER TABLE services_cache ADD COLUMN accessed_at TEXT;
      ALTER TABLE outbox ADD COLUMN retried_at TEXT;
      CREATE TABLE checklist_drafts (
        user_id TEXT NOT NULL,
        service_id TEXT NOT NULL,
        phase TEXT NOT NULL,
        json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, service_id, phase)
      );
    `,
  },
  {
    version: 3,
    sql: `
      ALTER TABLE outbox ADD COLUMN time_rejected INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE outbox ADD COLUMN skip_time INTEGER NOT NULL DEFAULT 0;
    `,
  },
];

/** Runs every migration this phone hasn't had yet, each in its own transaction. Safe to call on every start. */
export async function runMigrations(db: SqlDb, migrations: readonly Migration[] = MIGRATIONS): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
  let current = row?.user_version ?? 0;
  for (const migration of [...migrations].sort((a, b) => a.version - b.version)) {
    if (migration.version <= current) continue;
    await db.withTransactionAsync(async () => {
      await db.execAsync(migration.sql);
      await db.execAsync(`PRAGMA user_version = ${Math.trunc(migration.version)}`);
    });
    current = migration.version;
  }
}
