// The phone's offline database, opened once with expo-sqlite's async API and migrated to the latest version.
// The SQL itself lives in schema.ts and repos.ts (pure, tested in node).
import * as SQLite from "expo-sqlite";
import { Platform } from "react-native";
import { createCacheRepo, createDraftRepo, createOutboxRepo } from "./repos";
import { runMigrations, type SqlDb } from "./schema";

const DB_NAME = "sah-offline.db";

/** expo-sqlite needs extra set-up on the web; the app is for phones, so the web preview just works online. */
export const OFFLINE_SUPPORTED = Platform.OS !== "web";

let opening: Promise<SqlDb> | null = null;

export function getDb(): Promise<SqlDb> {
  if (!OFFLINE_SUPPORTED) return Promise.reject(new Error("Offline storage isn't available on the web."));
  opening ??= (async () => {
    const db = await SQLite.openDatabaseAsync(DB_NAME);
    await db.execAsync("PRAGMA journal_mode = WAL;");
    await runMigrations(db);
    return db;
  })().catch((error) => {
    opening = null; // try again next time rather than stay broken
    throw error;
  });
  return opening;
}

export const cacheRepo = createCacheRepo(getDb);
export const outboxRepo = createOutboxRepo(getDb);
export const draftRepo = createDraftRepo(getDb);
