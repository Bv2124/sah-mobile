import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import { createOutboxRepo, type NewOutboxItem } from "../repos";
import { runMigrations } from "../schema";
import {
  BACKOFF_MS,
  MAX_AGE_MS,
  MAX_ATTEMPTS,
  SyncEngine,
  TOO_MANY_TRIES_MESSAGE,
  TOO_OLD_MESSAGE,
  backoffDelay,
  classifyError,
  withJitter,
  type SyncDeps,
} from "../sync";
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
  const engine = new SyncEngine({ userId: () => ctx.userId, repo, send: api.send, now: () => clock.now, onSent, onChange, random: () => 0.5 }); // 0.5 = no jitter
  let counter = 0;
  const add = (type: NewOutboxItem["type"], serviceId = "svc_1", clientActionId = `act-${++counter}`, createdAt = new Date(clock.now).toISOString()) =>
    repo.insert({ clientActionId, userId: USER.id, serviceId, type, payload: {}, createdAt });
  const list = () => repo.listForUser(USER.id);
  return { repo, api, clock, ctx, engine, onSent, onChange, add, list };
}

describe("backoffDelay", () => {
  it("waits 5 seconds, 15, 1 minute, 5 minutes, and then 15 minutes every time", () => {
    expect(BACKOFF_MS).toEqual([5_000, 15_000, 60_000, 300_000, 900_000]);
    expect([1, 2, 3, 4, 5, 6, 20].map((n) => backoffDelay(n))).toEqual([5_000, 15_000, 60_000, 300_000, 900_000, 900_000, 900_000]);
  });
});

describe("withJitter", () => {
  it("spreads a wait by up to 20 % either way and leaves it alone at the middle", () => {
    expect(withJitter(10_000, () => 0.5)).toBe(10_000);
    expect(withJitter(10_000, () => 0)).toBe(8_000);
    expect(withJitter(10_000, () => 1)).toBe(12_000);
  });

  it("is random by default, but always inside the range", () => {
    for (let i = 0; i < 50; i++) expect(withJitter(60_000)).toBeGreaterThanOrEqual(48_000);
    for (let i = 0; i < 50; i++) expect(withJitter(60_000)).toBeLessThanOrEqual(72_000);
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
    expect(classifyError(api(409, "Anything at all.", "ACTION_IN_PROGRESS")).kind).toBe("retry");
    // The wording is never read: the same sentence under another code is a refusal.
    expect(classifyError(api(409, "That action is still being processed. Please try again in a moment.", "INVALID_STATUS")).kind).toBe("rejected");
    expect(classifyError(api(409, "That action is still being processed.", "ALREADY_SAVED")).kind).toBe("rejected");
  });

  it("retries when the API is temporarily busy (503 TEMPORARILY_BUSY)", () => {
    expect(classifyError(api(503, "We're busy right now. Please try again in a moment.", "TEMPORARILY_BUSY"))).toMatchObject({ kind: "retry", offline: false });
  });

  it("marks an action the API refused because of its time, with the API's own words", () => {
    const refused = new ApiError("VALIDATION_ERROR", "Please check the form.", { occurredAt: "That time is more than 48 hours ago." }, 400);
    expect(classifyError(refused)).toEqual({ kind: "rejected", message: "That time is more than 48 hours ago.", offline: false, timeRejected: true });
    expect(classifyError(api(400, "Other 400.", "VALIDATION_ERROR")).timeRejected).toBeUndefined();
  });

  it("retries on 'try later' statuses by status alone, whatever the words", () => {
    for (const status of [408, 425, 429, 502, 503, 504]) expect(classifyError(api(status, "Whatever.")).kind).toBe("retry");
  });

  it("does not turn a wrong-status answer into a retry because of its wording", () => {
    expect(classifyError(api(409, "This service is cancelled, so you can't start it now.", "INVALID_STATUS")).kind).toBe("rejected");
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

  it("waits 5 s, 15 s, 60 s, 5 min and then 15 min between tries, and a normal flush respects the wait", async () => {
    const t = await setup();
    await t.add("start");
    t.api.state.plan = [networkError(), networkError(), networkError(), networkError(), networkError(), networkError()];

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
    expect(t.engine.nextRetryIn()).toBe(300_000);

    t.clock.now += 300_000;
    await t.engine.flush();
    expect(t.api.state.calls).toHaveLength(5);
    expect(t.engine.nextRetryIn()).toBe(900_000);

    t.clock.now += 900_000;
    await t.engine.flush();
    expect(t.api.state.calls).toHaveLength(6);
    expect(t.engine.nextRetryIn()).toBe(900_000); // and it stays at 15 min

    t.clock.now += 900_000;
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
    t.api.state.plan = [new ApiError("ACTION_IN_PROGRESS", "That action is still being processed. Please check the service and try again in a moment.", undefined, 409)];
    const summary = await t.engine.flush();
    expect(summary).toMatchObject({ failed: 0, waiting: 1 });
    expect((await t.list())[0]).toMatchObject({ status: "pending", attempts: 1 });
  });

  it("keeps the API's message and offers 'without time' when the time of the tap was refused", async () => {
    const t = await setup();
    const item = await t.add("start");
    t.api.state.plan = [new ApiError("VALIDATION_ERROR", "Please check the form.", { occurredAt: "That time is more than 48 hours ago." }, 400)];
    const summary = await t.engine.flush();
    expect(summary).toMatchObject({ failed: 1, waiting: 0 });
    expect((await t.list())[0]).toMatchObject({ status: "failed", lastError: "That time is more than 48 hours ago.", timeRejected: true, skipTime: false });
    await t.repo.reset(item.id, { skipTime: true }); // what "Retry without time" does
    expect((await t.list())[0]).toMatchObject({ status: "pending", lastError: null, timeRejected: false, skipTime: true });
    await t.repo.reset(item.id); // a plain Retry sends the time again
    expect((await t.list())[0]).toMatchObject({ skipTime: false });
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

describe("SyncEngine: back-off jitter", () => {
  it("spreads the wait so phones that came back together don't all retry at the same moment", async () => {
    const database = openTestDb();
    db = database;
    await runMigrations(database);
    const repo = createOutboxRepo(async () => database);
    const api = createFakeApi();
    api.state.plan = [networkError()];
    const clock = { now: 1_000_000 };
    const make = (random: () => number) =>
      new SyncEngine({ userId: () => USER.id, repo, send: api.send, now: () => clock.now, onSent: () => undefined, onChange: () => undefined, random });
    await repo.insert({ clientActionId: "a", userId: USER.id, serviceId: "svc_1", type: "start", payload: {}, createdAt: new Date(clock.now).toISOString() });
    const low = make(() => 0);
    await low.flush();
    expect(low.nextRetryIn()).toBe(4_000);
    const high = make(() => 1);
    high.noteFailure({ id: 99, attempts: 1 });
    expect(high.nextRetryIn()).toBe(6_000);
  });
});

describe("SyncEngine: giving up", () => {
  it(`marks an action failed, with plain words, after ${MAX_ATTEMPTS} tries that got no answer`, async () => {
    const t = await setup();
    await t.add("start");
    t.api.state.plan = Array.from({ length: MAX_ATTEMPTS }, () => serverError());
    let summary = await t.engine.flush();
    for (let i = 1; i < MAX_ATTEMPTS; i++) summary = await t.engine.flush({ force: true });
    expect(summary).toMatchObject({ failed: 1, waiting: 0 });
    const [item] = await t.list();
    expect(item).toMatchObject({ status: "failed", attempts: MAX_ATTEMPTS, lastError: TOO_MANY_TRIES_MESSAGE });
    expect(t.engine.nextRetryIn()).toBeNull();
    const calls = t.api.state.calls.length;
    await t.engine.flush({ force: true });
    expect(t.api.state.calls).toHaveLength(calls); // it waits for a person now
  });

  it("keeps trying up to the limit and no further", async () => {
    const t = await setup();
    await t.add("start");
    t.api.state.plan = Array.from({ length: MAX_ATTEMPTS - 1 }, () => networkError());
    for (let i = 0; i < MAX_ATTEMPTS - 1; i++) await t.engine.flush({ force: true });
    expect((await t.list())[0]).toMatchObject({ status: "pending", attempts: MAX_ATTEMPTS - 1 });
  });

  it("marks an action that has waited more than 7 days failed instead of sending it", async () => {
    const t = await setup();
    const old = await t.add("start", "svc_1", "old", new Date(t.clock.now - MAX_AGE_MS - 1).toISOString());
    const fresh = await t.add("start", "svc_2");
    const summary = await t.engine.flush();
    expect(summary).toMatchObject({ sent: 1, failed: 1, waiting: 0 });
    expect(t.api.state.calls).toEqual([fresh.clientActionId]);
    expect((await t.list())[0]).toMatchObject({ id: old.id, status: "failed", lastError: TOO_OLD_MESSAGE });
  });

  it("holds the same service's later actions behind one that was too old", async () => {
    const t = await setup();
    await t.add("start", "svc_1", "old", new Date(t.clock.now - MAX_AGE_MS - 1).toISOString());
    await t.add("pre-check", "svc_1");
    await t.engine.flush();
    expect(t.api.state.calls).toEqual([]);
    expect((await t.list()).map((i) => i.status)).toEqual(["failed", "pending"]);
  });

  it("sends an old action again after the person pressed Retry (the 7 days count from then)", async () => {
    const t = await setup();
    const old = await t.add("start", "svc_1", "old", new Date(t.clock.now - MAX_AGE_MS - 1).toISOString());
    await t.engine.flush();
    expect((await t.list())[0]?.status).toBe("failed");
    await t.repo.reset(old.id); // Retry
    expect((await t.engine.flush({ force: true })).sent).toBe(1);
    expect(await t.list()).toEqual([]);
  });

  it("still sends an action that is just inside 7 days", async () => {
    const t = await setup();
    await t.add("start", "svc_1", "edge", new Date(t.clock.now - MAX_AGE_MS + 60_000).toISOString());
    expect((await t.engine.flush()).sent).toBe(1);
  });
});

describe("signing out while sending", () => {
  it("sends nothing more for the person who signed out", async () => {
    const t = await setup();
    await t.add("start", "svc_1");
    await t.add("start", "svc_2");
    t.onSent.mockImplementationOnce(() => {
      t.ctx.userId = null;
    });
    const summary = await t.engine.flush({ force: true });
    expect(summary.sent).toBe(1);
    expect(await t.list()).toHaveLength(1);
  });
});
