/// <reference types="node" />
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ServiceDetail } from "@/types/api";
import { enqueueAction, type EnqueueDeps } from "../outbox";
import { createOutboxRepo } from "../repos";
import { runMigrations } from "../schema";
import { SyncEngine } from "../sync";
import { projectService } from "../localRules";
import { createFakeApi, networkError, refusal, serverError, signedOut } from "./fakeApi";
import { EARLY, NOW, USER, makeService, postCheck, preCheck } from "./fixtures";
import { openTestDb, type TestDb } from "./testDb";

const opened: TestDb[] = [];
afterEach(() => {
  for (const db of opened.splice(0)) {
    try {
      db.close();
    } catch {
      // already closed by the test
    }
  }
});

interface Options {
  online?: boolean;
  base?: ServiceDetail | null;
  now?: Date;
  db?: TestDb;
}

async function setup(options: Options = {}) {
  const db = options.db ?? openTestDb();
  opened.push(db);
  await runMigrations(db);
  const repo = createOutboxRepo(async () => db);
  const api = createFakeApi();
  const world = {
    online: options.online ?? true,
    now: options.now ?? NOW,
    bases: new Map<string, ServiceDetail>(),
  };
  if (options.base !== null) {
    const base = options.base ?? makeService();
    world.bases.set(base.id, base);
  }
  const engine = new SyncEngine({
    userId: () => USER.id,
    repo,
    send: api.send,
    now: () => world.now.getTime(),
    onSent: () => undefined,
    onChange: () => undefined,
  });
  const flush = vi.spyOn(engine, "flush");
  const noteFailure = vi.spyOn(engine, "noteFailure");
  const onSent = vi.fn<EnqueueDeps["onSent"]>();
  const onChange = vi.fn();
  let uuids = 0;
  const send = vi.fn(api.send);
  const deps: EnqueueDeps = {
    online: () => world.online,
    send,
    repo,
    engine,
    getBase: (id) => world.bases.get(id),
    onSent,
    onChange,
    now: () => world.now,
    uuid: () => `uuid-${++uuids}`,
  };
  const enqueue = (serviceId: string, action: Parameters<typeof enqueueAction>[3]) => enqueueAction(deps, USER, serviceId, action);
  const list = () => repo.listForUser(USER.id);
  return { db, repo, api, world, engine, flush, noteFailure, onSent, onChange, send, enqueue, list, uuidCount: () => uuids };
}

describe("enqueueAction: with a connection", () => {
  it("sends it straight away with a new clientActionId and keeps nothing", async () => {
    const t = await setup();
    const result = await t.enqueue("svc_1", { type: "start" });
    expect(result.kind).toBe("sent");
    expect(t.send).toHaveBeenCalledWith({ clientActionId: "uuid-1", serviceId: "svc_1", type: "start", payload: {}, occurredAt: NOW.toISOString() });
    expect(t.onSent).toHaveBeenCalledTimes(1);
    expect(await t.list()).toEqual([]);
  });

  it("sends a check's answers and a request's reason with it", async () => {
    const t = await setup({ base: makeService({ status: "IN_PROGRESS" }) });
    await t.enqueue("svc_1", { type: "pre-check", payload: preCheck });
    await t.enqueue("svc_1", { type: "hold-request", payload: { reason: "Client unwell" } });
    expect(t.send).toHaveBeenNthCalledWith(1, expect.objectContaining({ type: "pre-check", payload: preCheck }));
    expect(t.send).toHaveBeenNthCalledWith(2, expect.objectContaining({ type: "hold-request", payload: { reason: "Client unwell" } }));
  });

  it("gives the API's answer straight back when it says no, and keeps nothing", async () => {
    const t = await setup();
    t.api.state.plan = [refusal("You can start a service from 2 hours before its start time.")];
    await expect(t.enqueue("svc_1", { type: "start" })).rejects.toMatchObject({
      code: "INVALID_STATUS",
      message: "You can start a service from 2 hours before its start time.",
    });
    expect(await t.list()).toEqual([]);
    expect(t.onChange).not.toHaveBeenCalled();
  });

  it("gives an ended sign-in straight back too, instead of hiding the action in a queue", async () => {
    const t = await setup();
    t.api.state.plan = [signedOut()];
    await expect(t.enqueue("svc_1", { type: "start" })).rejects.toMatchObject({ status: 401 });
    expect(await t.list()).toEqual([]);
  });

  it("keeps the action when the request gets no answer, counts that try, and leaves the next one to the back-off", async () => {
    const t = await setup();
    t.api.state.plan = [networkError()];
    const result = await t.enqueue("svc_1", { type: "start" });
    expect(result.kind).toBe("queued");
    const [item] = await t.list();
    expect(item).toMatchObject({ clientActionId: "uuid-1", type: "start", status: "pending", attempts: 1 });
    expect(t.noteFailure).toHaveBeenCalledWith(expect.objectContaining({ id: item!.id }));
    expect(t.flush).not.toHaveBeenCalled();
    expect(t.onChange).toHaveBeenCalled();
  });

  it("keeps the action when the server is having trouble", async () => {
    const t = await setup();
    t.api.state.plan = [serverError()];
    expect((await t.enqueue("svc_1", { type: "start" })).kind).toBe("queued");
    expect(await t.list()).toHaveLength(1);
  });

  it("sends an action for one service now even when another service has actions waiting", async () => {
    const t = await setup();
    await t.repo.insert({ clientActionId: "old", userId: USER.id, serviceId: "svc_2", type: "start", payload: {}, createdAt: "2026-12-09T03:00:00.000Z" });
    expect((await t.enqueue("svc_1", { type: "start" })).kind).toBe("sent");
  });

  it("puts an action behind one already waiting for the same service, because order matters", async () => {
    const t = await setup({ online: false });
    await t.enqueue("svc_1", { type: "start" });
    t.world.online = true;
    const result = await t.enqueue("svc_1", { type: "pre-check", payload: preCheck });
    expect(result.kind).toBe("queued");
    expect(t.send).not.toHaveBeenCalled(); // not sent on its own: the engine sends it, after the start
    expect(t.flush).toHaveBeenCalledTimes(1);
    await t.flush.mock.results[0]?.value;
    expect(t.api.state.done.map((d) => d.type)).toEqual(["start", "pre-check"]);
    expect(await t.list()).toEqual([]);
  });
});

describe("enqueueAction: with no connection", () => {
  it("keeps the action on the phone and does not try the network", async () => {
    const t = await setup({ online: false });
    const result = await t.enqueue("svc_1", { type: "start" });
    expect(result.kind).toBe("queued");
    if (result.kind === "queued") {
      expect(result.item).toMatchObject({ userId: USER.id, serviceId: "svc_1", type: "start", payload: {}, status: "pending", attempts: 0, createdAt: NOW.toISOString() });
    }
    expect(t.send).not.toHaveBeenCalled();
    expect(t.flush).not.toHaveBeenCalled();
    expect(t.onChange).toHaveBeenCalledTimes(1);
  });

  it("gives every action its own clientActionId", async () => {
    const t = await setup({ online: false });
    await t.enqueue("svc_1", { type: "start" });
    await t.enqueue("svc_1", { type: "pre-check", payload: preCheck });
    const ids = (await t.list()).map((i) => i.clientActionId);
    expect(ids).toEqual(["uuid-1", "uuid-2"]);
  });

  it("refuses an action that could never work, in the API's words, and stores nothing", async () => {
    const t = await setup({ online: false, base: makeService({ status: "IN_PROGRESS" }) });
    await expect(t.enqueue("svc_1", { type: "post-check", payload: postCheck })).rejects.toMatchObject({
      code: "PRE_CHECK_MISSING",
      message: "Please save the pre-work check first.",
    });
    await expect(t.enqueue("svc_1", { type: "complete" })).rejects.toMatchObject({ code: "CHECKLISTS_MISSING" });
    expect(await t.list()).toEqual([]);
    expect(t.onChange).not.toHaveBeenCalled();
  });

  it("refuses a start that is too early", async () => {
    const t = await setup({ online: false, now: EARLY });
    await expect(t.enqueue("svc_1", { type: "start" })).rejects.toMatchObject({
      code: "TOO_EARLY",
      message: "You can start a service from 2 hours before its start time.",
    });
    expect(await t.list()).toEqual([]);
  });

  it("refuses an action for a service someone else leads", async () => {
    const t = await setup({ online: false, base: makeService({ myRole: "CO_TECH" }) });
    await expect(t.enqueue("svc_1", { type: "start" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("checks each action against the service as it will be once the waiting ones are done", async () => {
    const t = await setup({ online: false });
    await t.enqueue("svc_1", { type: "start" });
    await expect(t.enqueue("svc_1", { type: "start" })).rejects.toMatchObject({
      code: "INVALID_STATUS",
      message: "This service is in progress, so you can't start it now.",
    });
    expect(await t.list()).toHaveLength(1);
  });

  it("keeps the action without a check when there is no saved copy of the service to check against", async () => {
    const t = await setup({ online: false, base: null });
    expect((await t.enqueue("svc_9", { type: "start" })).kind).toBe("queued");
  });

  it("refuses new actions on a service whose earlier action the API refused, until Retry or Discard", async () => {
    const t = await setup({ online: false });
    const first = await t.enqueue("svc_1", { type: "start" });
    if (first.kind !== "queued") throw new Error("expected the action to be queued");
    await t.repo.markFailed(first.item.id, 1, "This service is cancelled, so you can't start it now.");
    await expect(t.enqueue("svc_1", { type: "pre-check", payload: preCheck })).rejects.toMatchObject({ code: "SYNC_BLOCKED" });
    // another service is not affected
    expect((await t.enqueue("svc_2", { type: "start" })).kind).toBe("queued");
  });
});

describe("the offline service day, end to end", () => {
  it("every step of the day is kept as 'waiting' with the next step on offer, and syncs once, in order, when the connection returns", async () => {
    const t = await setup({ online: false });
    const base = makeService();

    // In flight mode: Start, Pre-work check, Post-work check, Complete.
    const steps = [
      { type: "start" },
      { type: "pre-check", payload: preCheck },
      { type: "post-check", payload: postCheck },
      { type: "complete" },
    ] as const;
    const shownAfter: string[] = [];
    for (const step of steps) {
      expect((await t.enqueue("svc_1", step)).kind).toBe("queued");
      const waiting = await t.list();
      shownAfter.push(projectService(base, waiting, USER, NOW).status);
    }
    expect(shownAfter).toEqual(["IN_PROGRESS", "IN_PROGRESS", "IN_PROGRESS", "COMPLETED"]);
    expect((await t.list()).map((i) => i.type)).toEqual(["start", "pre-check", "post-check", "complete"]);
    expect(t.api.state.calls).toEqual([]); // nothing left the phone

    // Flight mode off.
    t.world.online = true;
    const summary = await t.engine.flush({ force: true });
    expect(summary).toEqual({ sent: 4, failed: 0, waiting: 0, stopped: "none" });
    expect(t.api.state.done.map((d) => d.type)).toEqual(["start", "pre-check", "post-check", "complete"]);
    expect(await t.list()).toEqual([]);
  });

  it("does each action exactly once even when answers get lost on the way back", async () => {
    const t = await setup({ online: false });
    for (const step of [{ type: "start" }, { type: "pre-check", payload: preCheck }, { type: "post-check", payload: postCheck }, { type: "complete" }] as const) {
      await t.enqueue("svc_1", step);
    }
    t.world.online = true;
    // The API does the first action but its answer is lost on the way back – and again on the second try.
    t.api.state.plan = ["lost", "lost"];
    await t.engine.flush({ force: true });
    await t.engine.flush({ force: true });
    await t.engine.flush({ force: true });
    await t.engine.flush({ force: true });

    expect(t.api.state.done.map((d) => d.type)).toEqual(["start", "pre-check", "post-check", "complete"]); // one of each
    expect(new Set(t.api.state.done.map((d) => d.clientActionId)).size).toBe(4);
    expect(t.api.state.calls.length).toBeGreaterThan(4); // some were sent more than once
    expect(await t.list()).toEqual([]);
  });

  it("keeps the waiting actions when the app is killed and opened again", async () => {
    const dir = mkdtempSync(join(tmpdir(), "sah-offline-test-"));
    const file = join(dir, "offline.db");
    let reopened: TestDb | null = null;
    try {
      const before = await setup({ online: false, db: openTestDb(file) });
      await before.enqueue("svc_1", { type: "start" });
      await before.enqueue("svc_1", { type: "pre-check", payload: preCheck });
      before.db.close(); // the app is killed

      reopened = openTestDb(file);
      const after = await setup({ online: true, db: reopened }); // opened again: migrations run again, safely
      const waiting = await after.list();
      expect(waiting.map((i) => [i.type, i.status])).toEqual([
        ["start", "pending"],
        ["pre-check", "pending"],
      ]);
      expect(waiting[1]!.payload).toEqual(preCheck);
      const summary = await after.engine.flush({ force: true });
      expect(summary.sent).toBe(2);
      expect(after.api.state.done.map((d) => d.clientActionId)).toEqual(waiting.map((i) => i.clientActionId));
    } finally {
      try {
        reopened?.close(); // Windows won't delete a file that is still open
      } catch {
        // already closed
      }
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("when the API refuses a waiting action (a coordinator cancelled meanwhile), shows its message and lets the person discard it", async () => {
    const t = await setup({ online: false });
    await t.enqueue("svc_1", { type: "start" });
    await t.enqueue("svc_1", { type: "pre-check", payload: preCheck });
    t.world.online = true;
    t.api.state.plan = [refusal("This service is cancelled, so you can't start it now.")];
    const summary = await t.engine.flush({ force: true });
    expect(summary).toMatchObject({ sent: 0, failed: 1, waiting: 1 });
    const [failed, behind] = await t.list();
    expect(failed).toMatchObject({ status: "failed", lastError: "This service is cancelled, so you can't start it now." });
    expect(behind).toMatchObject({ type: "pre-check", status: "pending" });
    // The failed action is not shown as done: the service shows what S@H has.
    expect(projectService(makeService({ status: "CANCELLED", allowedActions: [] }), [failed!, behind!], USER, NOW).status).toBe("CANCELLED");
  });
});
