import { afterEach, describe, expect, it } from "vitest";
import { MIGRATIONS, runMigrations, type Migration } from "../schema";
import { openTestDb, type TestDb } from "./testDb";

let db: TestDb;
afterEach(() => db.close());

const version = async () => (await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version"))?.user_version;
const tables = async () =>
  (await db.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")).map((t) => t.name);

describe("runMigrations", () => {
  it("creates the tables on a new phone and records the version", async () => {
    db = openTestDb();
    expect(await version()).toBe(0);
    await runMigrations(db);
    expect(await tables()).toEqual(["app_cache", "checklist_drafts", "outbox", "services_cache"]);
    expect(await version()).toBe(MIGRATIONS[MIGRATIONS.length - 1]!.version);
  });

  it("is safe to run on every start: nothing is repeated and nothing saved is lost", async () => {
    db = openTestDb();
    await runMigrations(db);
    await db.runAsync("INSERT INTO app_cache (key, json, updated_at) VALUES ('meta', '{}', '2026-12-09T00:00:00.000Z')");
    await runMigrations(db);
    await runMigrations(db);
    expect((await db.getAllAsync("SELECT * FROM app_cache")).length).toBe(1);
  });

  it("applies only the newer migrations on a phone that already has the first", async () => {
    db = openTestDb();
    await runMigrations(db);
    await db.runAsync(
      "INSERT INTO outbox (client_action_id, user_id, service_id, type, payload_json, created_at) VALUES ('a', 'u', 's', 'start', '{}', '2026-12-09T00:00:00.000Z')",
    );
    const next: Migration = { version: MIGRATIONS.length + 1, sql: "ALTER TABLE outbox ADD COLUMN note TEXT;" };
    await runMigrations(db, [...MIGRATIONS, next]);
    expect(await version()).toBe(next.version);
    const row = await db.getFirstAsync<{ client_action_id: string; note: string | null }>("SELECT client_action_id, note FROM outbox");
    expect(row).toMatchObject({ client_action_id: "a", note: null });
  });

  it("upgrades a phone that has version 1 without losing what it saved", async () => {
    db = openTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 1));
    await db.runAsync("INSERT INTO services_cache (user_id, id, json, updated_at) VALUES ('u', 's', '{}', '2026-12-09T00:00:00.000Z')");
    await db.runAsync(
      "INSERT INTO outbox (client_action_id, user_id, service_id, type, payload_json, created_at) VALUES ('a', 'u', 's', 'start', '{}', '2026-12-09T00:00:00.000Z')",
    );
    await runMigrations(db);
    expect(await version()).toBe(MIGRATIONS[MIGRATIONS.length - 1]!.version);
    expect(await db.getFirstAsync("SELECT json, content_hash, accessed_at FROM services_cache")).toMatchObject({ json: "{}", content_hash: null, accessed_at: null });
    expect(await db.getFirstAsync("SELECT client_action_id, retried_at FROM outbox")).toMatchObject({ client_action_id: "a", retried_at: null });
    expect(await db.getFirstAsync("SELECT time_rejected, skip_time FROM outbox")).toMatchObject({ time_rejected: 0, skip_time: 0 });
  });

  it("runs migrations in version order whatever order they are listed in", async () => {
    db = openTestDb();
    const first: Migration = { version: 1, sql: "CREATE TABLE one (id INTEGER);" };
    const second: Migration = { version: 2, sql: "INSERT INTO one (id) VALUES (1);" };
    await runMigrations(db, [second, first]);
    expect(await version()).toBe(2);
    expect((await db.getAllAsync("SELECT * FROM one")).length).toBe(1);
  });

  it("undoes a migration that fails halfway and keeps the version, so the next start can try again", async () => {
    db = openTestDb();
    await runMigrations(db);
    const latest = MIGRATIONS[MIGRATIONS.length - 1]!.version;
    const broken: Migration = { version: latest + 1, sql: "CREATE TABLE half_done (id INTEGER); THIS IS NOT SQL;" };
    await expect(runMigrations(db, [...MIGRATIONS, broken])).rejects.toThrow();
    expect(await version()).toBe(latest);
    expect(await tables()).not.toContain("half_done");
  });
});

describe("the tables", () => {
  const insertAction = (clientActionId: string, status = "pending") =>
    db.runAsync(
      "INSERT INTO outbox (client_action_id, user_id, service_id, type, payload_json, status, created_at) VALUES (?, 'u', 's', 'start', '{}', ?, '2026-12-09T00:00:00.000Z')",
      clientActionId,
      status,
    );

  it("refuses the same clientActionId twice, so one action can never be stored twice", async () => {
    db = openTestDb();
    await runMigrations(db);
    await insertAction("same");
    await expect(insertAction("same")).rejects.toThrow();
  });

  it("only allows the statuses pending and failed", async () => {
    db = openTestDb();
    await runMigrations(db);
    await insertAction("ok", "failed");
    await expect(insertAction("bad", "done")).rejects.toThrow();
  });

  it("numbers actions in the order they were stored", async () => {
    db = openTestDb();
    await runMigrations(db);
    await insertAction("a");
    await insertAction("b");
    const ids = (await db.getAllAsync<{ id: number }>("SELECT id FROM outbox ORDER BY id")).map((r) => r.id);
    expect(ids[1]).toBeGreaterThan(ids[0]!);
  });

  it("keeps one saved copy per person and id, so two people on one phone never overwrite each other", async () => {
    db = openTestDb();
    await runMigrations(db);
    const put = (user: string, id: string) =>
      db.runAsync("INSERT INTO services_cache (user_id, id, json, updated_at) VALUES (?, ?, '{}', '2026-12-09T00:00:00.000Z')", user, id);
    await put("u1", "svc");
    await put("u2", "svc");
    await expect(put("u1", "svc")).rejects.toThrow();
  });
});
