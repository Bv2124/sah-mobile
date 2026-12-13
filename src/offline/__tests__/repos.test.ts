import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCacheRepo, createOutboxRepo, type NewOutboxItem } from "../repos";
import { runMigrations } from "../schema";
import { makeService, preCheck } from "./fixtures";
import { openTestDb, type TestDb } from "./testDb";

let db: TestDb;
let clock = new Date("2026-12-09T08:00:00.000Z");

beforeEach(async () => {
  db = openTestDb();
  await runMigrations(db);
  clock = new Date("2026-12-09T08:00:00.000Z");
});
afterEach(() => db.close());

const cache = () => createCacheRepo(async () => db, () => clock);
const outbox = () => createOutboxRepo(async () => db);

describe("cache repo", () => {
  it("saves a service and gives it back with when it was saved", async () => {
    const service = makeService();
    await cache().put("u1", service.id, service);
    expect(await cache().get("u1", service.id)).toEqual({ value: service, updatedAt: "2026-12-09T08:00:00.000Z" });
  });

  it("replaces the old copy and updates the time", async () => {
    await cache().put("u1", "svc", { n: 1 });
    clock = new Date("2026-12-09T09:30:00.000Z");
    await cache().put("u1", "svc", { n: 2 });
    expect(await cache().get("u1", "svc")).toEqual({ value: { n: 2 }, updatedAt: "2026-12-09T09:30:00.000Z" });
  });

  it("returns null for something never saved", async () => {
    expect(await cache().get("u1", "nothing")).toBeNull();
  });

  it("keeps each person's copies apart", async () => {
    await cache().put("u1", "svc", { who: "one" });
    await cache().put("u2", "svc", { who: "two" });
    expect((await cache().get("u1", "svc"))?.value).toEqual({ who: "one" });
    expect((await cache().get("u2", "svc"))?.value).toEqual({ who: "two" });
  });

  it("clears only the given person's copies", async () => {
    await cache().put("u1", "a", 1);
    await cache().put("u1", "list:today", 2);
    await cache().put("u2", "a", 3);
    await cache().clearUser("u1");
    expect(await cache().get("u1", "a")).toBeNull();
    expect(await cache().get("u1", "list:today")).toBeNull();
    expect((await cache().get("u2", "a"))?.value).toBe(3);
  });

  it("forgets old copies of one person and keeps the recent ones", async () => {
    clock = new Date("2026-10-01T00:00:00.000Z");
    await cache().put("u1", "old", 1);
    await cache().put("u2", "old", 1);
    clock = new Date("2026-12-08T00:00:00.000Z");
    await cache().put("u1", "recent", 2);
    const removed = await cache().pruneUser("u1", "2026-11-09T00:00:00.000Z");
    expect(removed).toBe(1);
    expect(await cache().get("u1", "old")).toBeNull();
    expect((await cache().get("u1", "recent"))?.value).toBe(2);
    expect((await cache().get("u2", "old"))?.value).toBe(1); // someone else's is left alone
  });

  it("treats a damaged row as not saved instead of crashing", async () => {
    await db.runAsync("INSERT INTO services_cache (user_id, id, json, updated_at) VALUES ('u1', 'bad', '{not json', '2026-12-09T08:00:00.000Z')");
    expect(await cache().get("u1", "bad")).toBeNull();
  });

  it("saves data that is the same for everyone under one key", async () => {
    await cache().putShared("meta", { labels: ["a"] });
    expect((await cache().getShared("meta"))?.value).toEqual({ labels: ["a"] });
    expect(await cache().getShared("other")).toBeNull();
  });
});

const newItem = (overrides: Partial<NewOutboxItem> = {}): NewOutboxItem => ({
  clientActionId: "act-1",
  userId: "u1",
  serviceId: "svc_1",
  type: "start",
  payload: {},
  createdAt: "2026-12-09T04:00:00.000Z",
  ...overrides,
});

describe("outbox repo", () => {
  it("stores an action as pending with no tries yet and gives it back whole", async () => {
    const item = await outbox().insert(newItem({ type: "pre-check", payload: preCheck }));
    expect(item).toMatchObject({
      clientActionId: "act-1",
      userId: "u1",
      serviceId: "svc_1",
      type: "pre-check",
      payload: preCheck,
      status: "pending",
      attempts: 0,
      lastError: null,
      createdAt: "2026-12-09T04:00:00.000Z",
    });
    expect(typeof item.id).toBe("number");
  });

  it("lists a person's actions in the order they were stored, whatever their times say", async () => {
    await outbox().insert(newItem({ clientActionId: "first", createdAt: "2026-12-09T05:00:00.000Z" }));
    await outbox().insert(newItem({ clientActionId: "second", type: "pre-check", payload: preCheck, createdAt: "2026-12-09T04:00:00.000Z" }));
    await outbox().insert(newItem({ clientActionId: "someone-else", userId: "u2" }));
    const list = await outbox().listForUser("u1");
    expect(list.map((i) => i.clientActionId)).toEqual(["first", "second"]);
  });

  it("refuses to store the same action twice", async () => {
    await outbox().insert(newItem());
    await expect(outbox().insert(newItem())).rejects.toThrow();
    expect(await outbox().listForUser("u1")).toHaveLength(1);
  });

  it("can store an action that was already tried once on the way", async () => {
    const item = await outbox().insert(newItem({ attempts: 1, lastError: "Can't reach S@H." }));
    expect(item).toMatchObject({ attempts: 1, lastError: "Can't reach S@H.", status: "pending" });
  });

  it("records a try that got no answer and keeps the action pending", async () => {
    const { id } = await outbox().insert(newItem());
    await outbox().recordAttempt(id, 2, "Can't reach S@H.");
    expect((await outbox().listForUser("u1"))[0]).toMatchObject({ status: "pending", attempts: 2, lastError: "Can't reach S@H." });
  });

  it("marks an action failed with the API's message, and Retry puts it back to pending with a clean count", async () => {
    const { id } = await outbox().insert(newItem());
    await outbox().markFailed(id, 1, "This service is cancelled, so you can't start it now.");
    expect((await outbox().listForUser("u1"))[0]).toMatchObject({
      status: "failed",
      attempts: 1,
      lastError: "This service is cancelled, so you can't start it now.",
    });
    await outbox().reset(id);
    expect((await outbox().listForUser("u1"))[0]).toMatchObject({ status: "pending", attempts: 0, lastError: null });
  });

  it("removes one action (sent, or discarded) and leaves the rest", async () => {
    const a = await outbox().insert(newItem({ clientActionId: "a" }));
    await outbox().insert(newItem({ clientActionId: "b" }));
    await outbox().remove(a.id);
    expect((await outbox().listForUser("u1")).map((i) => i.clientActionId)).toEqual(["b"]);
  });

  it("clears only one person's actions, for sign-out", async () => {
    await outbox().insert(newItem({ clientActionId: "mine" }));
    await outbox().insert(newItem({ clientActionId: "theirs", userId: "u2" }));
    await outbox().clearUser("u1");
    expect(await outbox().listForUser("u1")).toEqual([]);
    expect(await outbox().listForUser("u2")).toHaveLength(1);
  });
});
