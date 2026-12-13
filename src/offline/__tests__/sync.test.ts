import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import { createOutboxRepo, type NewOutboxItem } from "../repos";
import { runMigrations } from "../schema";
import { BACKOFF_MS, SyncEngine, backoffDelay, classifyError, type SyncDeps } from "../sync";
import { createFakeApi, networkError, refusal, serverError, signedOut } from "./fakeApi";
import { USER } from "./fixtures";
import { openTestDb, type TestDb } from "./testDb";

let db: TestDb | undefined;
afterEach(() => {
  db?.close();
  db = undefined;
});

async function setup() {
  const database = openTestDb();
  db = database;
  await runMigrations(database);
  const repo = createOutboxRepo(async () => database);
  const api = createFakeApi();
  const clock = { now: 1_000_000 };
  const ctx = { userId: USER.id as string | null };
  const onSent = vi.fn<SyncDeps["onSent"]>();
  const onChange = vi.fn();
  const engine = new SyncEngine({ userId: () => ctx.userId, repo, send: api.send, now: () => clock.now, onSent, onChange });
  let counter = 0;
  const add = (type: NewOutboxItem["type"], serviceId = "svc_1", clientActionId = `act-${++counter}`) =>
    repo.insert({ clientActionId, userId: USER.id, serviceId, type, payload: {}, createdAt: new Date(clock.now).toISOString() });
  const list = () => repo.listForUser(USER.id);
  return { repo, api, clock, ctx, engine, onSent, onChange, add, list };
}

describe("backoffDelay", () => {
  it("waits 5 seconds, then 15, then 60, and then 60 every time", () => {
    expect(BACKOFF_MS).toEqual([5_000, 15_000, 60_000]);
    expect([1, 2, 3, 4, 5, 20].map(backoffDelay)).toEqual([5_000, 15_000, 60_000, 60_000, 60_000, 60_000]);
  });
});

describe("classifyError", () => {
  const api = (status: number, message = "x", code = "SOMETHING") => new ApiError(code, message, undefined, status);

  it("keeps and retries when there was no answer at all", () => {
    expect(classifyError(networkError())).toMatchObject({ kind: "retry", offline: true });
    expect(classifyError(new ApiError("NETWORK", "x"))).toMatchObject({ kind: "retry", offline: true });
  });

  it("keeps and retries when the server is having trouble or asks for a pause", () => {
    expect(classifyError(serverError())).toMatchObject({ kind: "retry", offline: false });
    expect(classifyError(api(500))).toMatchObject({ kind: "retry", offline: false });
    expect(classifyError(api(429))).toMatchObject({ kind: "retry", offline: false });
  });

  it("retries when the API is still busy with an earlier try of the same action", () => {
    expect(classifyError(api(409, "That action is still being processed. Please try again in a moment.", "INVALID_STATUS")).kind).toBe("retry");
  });

  it("treats an ended sign-in as something that needs the person, not as a failed action", () => {
    expect(classifyError(signedOut()).kind).toBe("auth");
  });

  it("treats every other 4xx as the API saying no, and keeps its message", () => {
    for (const status of [400, 403, 404, 409, 422]) {
      expect(classifyError(api(status, "Plain words from the API."))).toEqual({ kind: "rejected", message: "Plain words from the API.", offline: false });
    }
  });

  it("retries on an error it does not know", () => {
    expect(classifyError(new Error("boom")).kind).toBe("retry");
    expect(classifyError("boom").kind).toBe("retry");
  });
});

describe("SyncEngine: sending", () => {
  it("sends what is waiting oldest first, removes each one once the API has it, and says so", async () => {
    const t = await setup();
    const a = await t.add("start", "svc_1");
    const b = await t.add("pre-check", "svc_1");
    const c = await t.add("start", "svc_2");
    const summary = await t.engine.flush();
    expect(summary).toEqual({ sent: 3, failed: 0, waiting: 0, stopped: "none" });
    expect(t.api.state.calls).toEqual([a.clientActionId, b.clientActionId, c.clientActionId]);
    expect(await t.list()).toEqual([]);
    expect(t.onChange).toHaveBeenCalled();
  });

  it("hands each answer on before the action leaves the list, so the screen never sees a gap", async () => {
    const t = await setup();
    const a = await t.add("start");
    let stillListed: boolean | null = null;
    t.onSent.mockImplementation(async (item) => {
      stillListed = (await t.list()).some((i) => i.id === item.id);
    });
    await t.engine.flush();
    expect(stillListed).toBe(true);
    expect(t.onSent).toHaveBeenCalledWith(expect.objectContaining({ id: a.id }), expect.objectContaining({ id: "svc_1" }));
    expect(await t.list()).toEqual([]);
  });

  it("still removes an action that went through when keeping the saved copy fresh fails", async () => {
    const t = await setup();
    await t.add("start");
    t.onSent.mockRejectedValue(new Error("disk full"));
    const summary = await t.engine.flush();
    expect(summary.sent).toBe(1);
    expect(await t.list()).toEqual([]);
  });

  it("sends nothing when nobody is signed in", async () => {
    const t = await setup();
    await t.add("start");
    t.ctx.userId = null;
    expect(await t.engine.flush()).toEqual({ sent: 0, failed: 0, waiting: 0, stopped: "none" });
    expect(t.api.state.calls).toEqual([]);
    expect(await t.list()).toHaveLength(1);
  });

  it("only sends the signed-in person's actions", async () => {
    const t = await setup();
    await t.repo.insert({ clientActionId: "theirs", userId: "someone_else", serviceId: "svc_9", type: "start", payload: {}, createdAt: "2026-12-09T04:00:00.000Z" });
    await t.add("start");
    await t.engine.flush();
    expect(t.api.state.calls).not.toContain("theirs");
    expect(await t.repo.listForUser("someone_else")).toHaveLength(1);
  });
});

describe("SyncEngine: never two flushes at once", () => {
  it("runs one flush at a time and sends each action once, even when asked again while running", async () => {
    const t = await setup();
    await t.add("start", "svc_1");
    let release = () => {};
    t.api.state.gate = new Promise<void>((resolve) => (release = resolve));

    const first = t.engine.flush();
    await vi.waitFor(() => expect(t.api.state.calls).toHaveLength(1));
    expect(t.engine.isFlushing).toBe(true);
    await t.add("pre-check", "svc_1"); // stored while the first is still running
    const second = t.engine.flush();
    expect(second).toBe(first); // asking again shares the running flush
    t.api.state.gate = null;
    release();
    const summary = await second;

    expect(summary.sent).toBe(2);
    expect(t.api.state.maxActive).toBe(1);
    expect(t.api.state.done).toHaveLength(2);
    expect(new Set(t.api.state.calls).size).toBe(2);
    expect(await t.list()).toEqual([]);
    expect(t.engine.isFlushing).toBe(false);
  });

  it("can flush again once the last one has finished", async () => {
    const t = await setup();
    await t.add("start");
    await t.engine.flush();
    await t.add("start", "svc_2");
    expect((await t.engine.flush()).sent).toBe(1);
  });
});

describe("SyncEngine: no connection or trouble on the server", () => {
  it("stops at the first try that got no answer, keeps everything, and counts the try", async () => {
    const t = await setup();
    await t.add("start", "svc_1");
    await t.add("start", "svc_2");
    t.api.state.plan = [networkError()];
    const summary = await t.engine.flush();
    expect(summary).toEqual({ sent: 0, failed: 0, waiting: 2, stopped: "offline" });
    expect(t.api.state.calls).toHaveLength(1); // nothing else would get through either
    const [first, second] = await t.list();
    expect(first).toMatchObject({ status: "pending", attempts: 1 });
    expect(second).toMatchObject({ status: "pending", attempts: 0 });
  });

  it("waits 5 s, 15 s, 60 s and then 60 s between tries, and a normal flush respects the wait", async () => {
    const t = await setup();
    await t.add("start");
    t.api.state.plan = [networkError(), networkError(), networkError(), networkError()];

    await t.engine.flush();
    expect(t.engine.nextRetryIn()).toBe(5_000);
    await t.engine.flush(); // too soon
    expect(t.api.state.calls).toHaveLength(1);

    t.clock.now += 4_999;
    await t.engine.flush();
    expect(t.api.state.calls).toHaveLength(1);

    t.clock.now += 1;
    await t.engine.flush();
    expect(t.api.state.calls).toHaveLength(2);
    expect(t.engine.nextRetryIn()).toBe(15_000);

    t.clock.now += 15_000;
    await t.engine.flush();
    expect(t.api.state.calls).toHaveLength(3);
    expect(t.engine.nextRetryIn()).toBe(60_000);

    t.clock.now += 60_000;
    await t.engine.flush();
    expect(t.api.state.calls).toHaveLength(4);
    expect(t.engine.nextRetryIn()).toBe(60_000); // and it stays at 60 s

    t.clock.now += 60_000;
    const summary = await t.engine.flush(); // the plan has run out: it works
    expect(summary.sent).toBe(1);
    expect(t.engine.nextRetryIn()).toBeNull();
    expect(await t.list()).toEqual([]);
  });

  it("ignores the wait when forced (connection back, app reopened, Sync now)", async () => {
    const t = await setup();
    await t.add("start");
    t.api.state.plan = [networkError()];
    await t.engine.flush();
    const summary = await t.engine.flush({ force: true });
    expect(summary.sent).toBe(1);
    expect(t.api.state.calls).toHaveLength(2);
  });

  it("keeps an action after a server error, moves on to other services, and holds back that service's later actions", async () => {
    const t = await setup();
    await t.add("start", "svc_1");
    await t.add("pre-check", "svc_1");
    await t.add("start", "svc_2");
    t.api.state.plan = [serverError()];
    const summary = await t.engine.flush();
    expect(summary).toEqual({ sent: 1, failed: 0, waiting: 2, stopped: "none" });
    expect(t.api.state.done.map((d) => d.serviceId)).toEqual(["svc_2"]);
    const rest = await t.list();
    expect(rest.map((i) => [i.serviceId, i.type, i.status])).toEqual([
      ["svc_1", "start", "pending"],
      ["svc_1", "pre-check", "pending"],
    ]);
    expect(rest[0]!.attempts).toBe(1);
    expect(rest[1]!.attempts).toBe(0); // never tried: it had to wait for the one before it
  });

  it("sends an action again with the same clientActionId, so a lost answer can never make it happen twice", async () => {
    const t = await setup();
    const item = await t.add("start");
    t.api.state.plan = ["lost"]; // the API did it, but the answer never reached the phone
    expect((await t.engine.flush()).stopped).toBe("offline");
    expect(t.api.state.done).toHaveLength(1);
    expect(await t.list()).toHaveLength(1);

    const summary = await t.engine.flush({ force: true });
    expect(summary.sent).toBe(1);
    expect(t.api.state.calls).toEqual([item.clientActionId, item.clientActionId]);
    expect(t.api.state.done).toHaveLength(1); // still exactly one
    expect(await t.list()).toEqual([]);
  });
});

describe("SyncEngine: the API says no", () => {
  it("marks the action failed with the API's own message and goes on with other services", async () => {
    const t = await setup();
    await t.add("start", "svc_1");
    await t.add("start", "svc_2");
    t.api.state.plan = [refusal("This service is cancelled, so you can't start it now.")];
    const summary = await t.engine.flush();
    expect(summary).toEqual({ sent: 1, failed: 1, waiting: 0, stopped: "none" });
    const [left] = await t.list();
    expect(left).toMatchObject({
      serviceId: "svc_1",
      status: "failed",
      attempts: 1,
      lastError: "This service is cancelled, so you can't start it now.",
    });
    expect(t.engine.nextRetryIn()).toBeNull(); // not a back-off: it waits for a person
  });

  it("holds the same service's later actions behind a failed one, because they only make sense in order", async () => {
    const t = await setup();
    await t.add("start", "svc_1");
    await t.add("pre-check", "svc_1");
    await t.add("complete", "svc_1");
    t.api.state.plan = [refusal()];
    await t.engine.flush();
    await t.engine.flush({ force: true });
    expect(t.api.state.calls).toHaveLength(1); // the others were never sent
    const list = await t.list();
    expect(list.map((i) => i.status)).toEqual(["failed", "pending", "pending"]);
  });

  it("sends the action again after Retry, and the ones behind it follow in order", async () => {
    const t = await setup();
    const a = await t.add("start", "svc_1");
    const b = await t.add("pre-check", "svc_1");
    t.api.state.plan = [refusal()];
    await t.engine.flush();
    await t.repo.reset(a.id); // what Retry does
    const summary = await t.engine.flush({ force: true });
    expect(summary).toMatchObject({ sent: 2, failed: 0 });
    expect(t.api.state.done.map((d) => d.clientActionId)).toEqual([a.clientActionId, b.clientActionId]);
    expect(await t.list()).toEqual([]);
  });

  it("lets the later actions go once the failed one is discarded", async () => {
    const t = await setup();
    const a = await t.add("start", "svc_1");
    const b = await t.add("pre-check", "svc_1");
    t.api.state.plan = [refusal()];
    await t.engine.flush();
    await t.repo.remove(a.id); // what Discard does
    await t.engine.flush();
    expect(t.api.state.done.map((d) => d.clientActionId)).toEqual([b.clientActionId]);
  });

  it("does not count a busy API as a refusal", async () => {
    const t = await setup();
    await t.add("start");
    t.api.state.plan = [new ApiError("INVALID_STATUS", "That action is still being processed. Please try again in a moment.", undefined, 409)];
    const summary = await t.engine.flush();
    expect(summary).toMatchObject({ failed: 0, waiting: 1 });
    expect((await t.list())[0]).toMatchObject({ status: "pending", attempts: 1 });
  });

  it("stops without touching anything when the sign-in has ended", async () => {
    const t = await setup();
    await t.add("start", "svc_1");
    await t.add("start", "svc_2");
    t.api.state.plan = [signedOut()];
    const summary = await t.engine.flush();
    expect(summary).toEqual({ sent: 0, failed: 0, waiting: 2, stopped: "auth" });
    expect(t.api.state.calls).toHaveLength(1);
    expect((await t.list()).map((i) => [i.status, i.attempts])).toEqual([
      ["pending", 0],
      ["pending", 0],
    ]);
  });
});

describe("SyncEngine: the order across flushes", () => {
  it("always keeps creation order, however many flushes it takes", async () => {
    const t = await setup();
    const items = [];
    for (const type of ["start", "pre-check", "post-check", "complete"] as const) items.push(await t.add(type, "svc_1"));
    t.api.state.plan = ["ok", networkError()]; // the first goes, the second gets no answer
    await t.engine.flush();
    await t.engine.flush({ force: true });
    expect(t.api.state.done.map((d) => d.type)).toEqual(["start", "pre-check", "post-check", "complete"]);
    expect(t.api.state.done.map((d) => d.clientActionId)).toEqual(items.map((i) => i.clientActionId));
  });
});
