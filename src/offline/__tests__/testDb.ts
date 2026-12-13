// A stand-in for expo-sqlite in the tests: the same SqlDb interface over node's built-in SQLite, so the real SQL of the
// migrations and repositories runs here. Not a test file itself (no ".test" in the name).
/// <reference types="node" />
import { DatabaseSync } from "node:sqlite";
import type { SqlDb, SqlValue } from "../schema";

export interface TestDb extends SqlDb {
  close(): void;
}

/** An in-memory database, or the file at `path` (to test that data survives closing and reopening). */
export function openTestDb(path = ":memory:"): TestDb {
  const db = new DatabaseSync(path);
  const run = (source: string, params: SqlValue[]) => db.prepare(source).run(...params);
  return {
    async execAsync(source) {
      db.exec(source);
    },
    async runAsync(source, ...params) {
      const result = run(source, params);
      return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
    },
    async getAllAsync<T>(source: string, ...params: SqlValue[]) {
      return db.prepare(source).all(...params) as unknown as T[];
    },
    async getFirstAsync<T>(source: string, ...params: SqlValue[]) {
      return (db.prepare(source).get(...params) as unknown as T | undefined) ?? null;
    },
    async withTransactionAsync(task) {
      db.exec("BEGIN");
      try {
        await task();
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    close() {
      db.close();
    },
  };
}
