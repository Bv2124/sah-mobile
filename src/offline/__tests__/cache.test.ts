import { describe, expect, it, vi } from "vitest";
import { ApiError, NETWORK_MESSAGE } from "@/api/errors";
import type { ServiceDetail } from "@/types/api";
import { FRESH_FOR_MS, PREFETCH_LIMIT, listCacheId, networkFirst, prefetchDetails, type FetchDeps } from "../cache";
import { createCacheRepo } from "../repos";
import { runMigrations } from "../schema";
import { createCacheMarks } from "../store";
import { makeService } from "./fixtures";
import { networkError, refusal, serverError } from "./fakeApi";
import { openTestDb } from "./testDb";

async function setup(online = true) {
  const db = openTestDb();
  await runMigrations(db);
  const clock = { now: new Date("2026-12-09T08:00:00.000Z") };
  const repo = createCacheRepo(async () => db, () => clock.now);
  const marks = createCacheMarks();
  const world = { online };
  const deps: FetchDeps = { online: () => world.online, repo, marks };
  return { db, repo, marks, world, deps, clock };
}

describe("networkFirst", () => {
  it("loads from the API, saves what came back for this person, and shows no 'saved copy' mark", async () => {
    const t = await setup();
    const service = makeService();
    const value = await networkFirst(t.deps, { userId: "u1", id: service.id, load: async () => service });
    expect(value).toBe(service);
    expect((await t.repo.get("u1", service.id))?.value).toEqual(service);
    expect(t.marks.store.getSnapshot()).toEqual({});
    t.db.close();
  });

  it("answers from the saved copy, and says when it was saved, when the phone is offline – without asking the API", async () => {
    const t = await setup();
    await t.repo.put("u1", "svc_1", makeService());
    t.world.online = false;
    const load = vi.fn(async () => makeService({ careNotes: "fresh" }));
    const value = await networkFirst(t.deps, { userId: "u1", id: "svc_1", load });
    expect(load).not.toHaveBeenCalled();
    expect(value.careNotes).toBe("Please use the side gate.");
    expect(t.marks.store.getSnapshot()).toEqual({ svc_1: "2026-12-09T08:00:00.000Z" });
    t.db.close();
  });

  it("answers from the saved copy when the phone thinks it is online but the request finds no connection", async () => {
    const t = await setup();
    await t.repo.put("u1", "svc_1", makeService());
    const value = await networkFirst(t.deps, { userId: "u1", id: "svc_1", load: (): Promise<ServiceDetail> => Promise.reject(networkError()) });
    expect(value.id).toBe("svc_1");
    expect(t.marks.store.getSnapshot()).toHaveProperty("svc_1");
    t.db.close();
  });

  it("clears the mark as soon as fresh data arrives", async () => {
    const t = await setup(false);
    await t.repo.put("u1", "svc_1", makeService());
    await networkFirst(t.deps, { userId: "u1", id: "svc_1", load: async () => makeService() });
    expect(t.marks.store.getSnapshot()).toHaveProperty("svc_1");
    t.world.online = true;
    await networkFirst(t.deps, { userId: "u1", id: "svc_1", load: async () => makeService({ careNotes: "fresh" }) });
    expect(t.marks.store.getSnapshot()).toEqual({});
    expect((await t.repo.get<ServiceDetail>("u1", "svc_1"))?.value.careNotes).toBe("fresh");
    t.db.close();
  });

  it("gives the 'can't reach S@H' error when offline and nothing was ever saved", async () => {
    const t = await setup(false);
    await expect(networkFirst(t.deps, { userId: "u1", id: "svc_1", load: async () => makeService() })).rejects.toMatchObject({
      code: "NETWORK",
      message: NETWORK_MESSAGE,
    });
    t.db.close();
  });

  it("gives the original error when the request found no connection and nothing was saved", async () => {
    const t = await setup();
    const failure = new ApiError("NETWORK", "Custom words");
    await expect(networkFirst(t.deps, { userId: "u1", id: "x", load: () => Promise.reject(failure) })).rejects.toBe(failure);
    t.db.close();
  });

  it("does not hide the API's answer behind a saved copy: 'no' and 'server trouble' are passed on", async () => {
    const t = await setup();
    await t.repo.put("u1", "svc_1", makeService());
    await expect(networkFirst(t.deps, { userId: "u1", id: "svc_1", load: () => Promise.reject(refusal("Not yours.")) })).rejects.toMatchObject({ message: "Not yours." });
    await expect(networkFirst(t.deps, { userId: "u1", id: "svc_1", load: () => Promise.reject(serverError()) })).rejects.toMatchObject({ status: 503 });
    expect(t.marks.store.getSnapshot()).toEqual({});
    t.db.close();
  });

  it("keeps different people's saved copies apart", async () => {
    const t = await setup(false);
    await t.repo.put("u2", "svc_1", makeService({ careNotes: "someone else's copy" }));
    await expect(networkFirst(t.deps, { userId: "u1", id: "svc_1", load: async () => makeService() })).rejects.toMatchObject({ code: "NETWORK" });
    t.db.close();
  });

  it("just loads, saving nothing, when there is no person to save for (clients, or nobody signed in)", async () => {
    const t = await setup(false);
    const load = vi.fn(async () => makeService());
    await networkFirst(t.deps, { userId: null, id: "svc_1", load });
    expect(load).toHaveBeenCalledTimes(1); // even offline: the request decides
    expect(await t.repo.get("u1", "svc_1")).toBeNull();
    t.db.close();
  });

  it("saves shared data (labels and checklist) for everyone under one key", async () => {
    const t = await setup();
    await networkFirst(t.deps, { userId: null, shared: true, id: "meta", load: async () => ({ labels: 1 }) });
    expect((await t.repo.getShared("meta"))?.value).toEqual({ labels: 1 });
    t.world.online = false;
    expect(await networkFirst(t.deps, { userId: null, shared: true, id: "meta", load: async () => ({ labels: 2 }) })).toEqual({ labels: 1 });
    t.db.close();
  });

  it("still returns what it loaded when saving it fails", async () => {
    const t = await setup();
    const deps: FetchDeps = { ...t.deps, repo: { ...t.repo, put: () => Promise.reject(new Error("disk full")) } };
    expect(await networkFirst(deps, { userId: "u1", id: "svc_1", load: async () => makeService() })).toMatchObject({ id: "svc_1" });
    t.db.close();
  });

  it("treats a saved copy that can't be read as not saved", async () => {
    const t = await setup(false);
    const deps: FetchDeps = { ...t.deps, repo: { ...t.repo, get: () => Promise.reject(new Error("corrupt")) } };
    await expect(networkFirst(deps, { userId: "u1", id: "svc_1", load: async () => makeService() })).rejects.toMatchObject({ code: "NETWORK" });
    t.db.close();
  });
});

describe("listCacheId", () => {
  it("names each list's saved copy", () => {
    expect([listCacheId("upcoming"), listCacheId("past"), listCacheId("today")]).toEqual(["list:upcoming", "list:past", "list:today"]);
  });
});

describe("prefetchDetails", () => {
  const items = (statuses: string[]) => statuses.map((status, i) => ({ id: `svc_${i}`, status })) as { id: string; status: "ASSIGNED" }[];

  it("saves the services a technician could open without a signal, and only those", async () => {
    const t = await setup();
    const load = vi.fn(async (id: string) => makeService({ id }));
    const saved = await prefetchDetails({ repo: t.repo, now: () => t.clock.now.getTime() }, "u1", items(["ASSIGNED", "COMPLETED", "IN_PROGRESS", "CANCELLED", "ON_HOLD", "UNASSIGNED"]), load);
    expect(saved).toBe(3);
    expect(load.mock.calls.map(([id]) => id)).toEqual(["svc_0", "svc_2", "svc_4"]);
    expect(await t.repo.get("u1", "svc_2")).not.toBeNull();
    expect(await t.repo.get("u1", "svc_1")).toBeNull();
    t.db.close();
  });

  it("skips what was saved in the last 5 minutes and refreshes what is older", async () => {
    const t = await setup();
    const now = t.clock.now.getTime();
    await t.repo.put("u1", "svc_0", makeService()); // saved just now
    t.clock.now = new Date(now - FRESH_FOR_MS - 1_000);
    await t.repo.put("u1", "svc_1", makeService()); // saved a bit more than 5 minutes ago
    t.clock.now = new Date(now);
    const load = vi.fn(async (id: string) => makeService({ id }));
    const saved = await prefetchDetails({ repo: t.repo, now: () => now }, "u1", items(["ASSIGNED", "ASSIGNED"]), load);
    expect(saved).toBe(1);
    expect(load.mock.calls.map(([id]) => id)).toEqual(["svc_1"]);
    t.db.close();
  });

  it("stops at the first failure, keeps what it saved, and does not throw", async () => {
    const t = await setup();
    const load = vi.fn(async (id: string) => {
      if (id === "svc_1") throw networkError();
      return makeService({ id });
    });
    const saved = await prefetchDetails({ repo: t.repo, now: () => t.clock.now.getTime() }, "u1", items(["ASSIGNED", "ASSIGNED", "ASSIGNED"]), load);
    expect(saved).toBe(1);
    expect(load).toHaveBeenCalledTimes(2);
    expect(await t.repo.get("u1", "svc_0")).not.toBeNull();
    t.db.close();
  });

  it("saves at most 10 services in one go", async () => {
    const t = await setup();
    const load = vi.fn(async (id: string) => makeService({ id }));
    const saved = await prefetchDetails({ repo: t.repo, now: () => t.clock.now.getTime() }, "u1", items(Array.from({ length: 15 }, () => "ASSIGNED")), load);
    expect(PREFETCH_LIMIT).toBe(10);
    expect(saved).toBe(10);
    expect(load).toHaveBeenCalledTimes(10);
    t.db.close();
  });
});

describe("saved copies that must go", () => {
  it("removes the saved copy when the API says the service is no longer there", async () => {
    const t = await setup();
    await t.repo.put("u1", "svc_1", makeService());
    const gone = (): Promise<ServiceDetail> => Promise.reject(new ApiError("NOT_FOUND", "Not found.", undefined, 404));
    await expect(networkFirst(t.deps, { userId: "u1", id: "svc_1", load: gone })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await t.repo.get("u1", "svc_1")).toBeNull();
    t.db.close();
  });

  it("does not save an answer that arrives after the person signed out", async () => {
    const t = await setup();
    await networkFirst({ ...t.deps, mayKeep: () => false }, { userId: "u1", id: "svc_1", load: async () => makeService() });
    expect(await t.repo.get("u1", "svc_1")).toBeNull();
    t.db.close();
  });
});
