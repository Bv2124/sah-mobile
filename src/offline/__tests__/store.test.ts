import { describe, expect, it, vi } from "vitest";
import { createCacheMarks, createStore } from "../store";

describe("createStore", () => {
  it("holds a value and tells every subscriber when it changes", () => {
    const store = createStore(1);
    const a = vi.fn();
    const b = vi.fn();
    store.subscribe(a);
    store.subscribe(b);
    store.set(2);
    expect(store.getSnapshot()).toBe(2);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it("says nothing when the value is the same", () => {
    const store = createStore("x");
    const listener = vi.fn();
    store.subscribe(listener);
    store.set("x");
    expect(listener).not.toHaveBeenCalled();
  });

  it("stops telling a subscriber that has unsubscribed", () => {
    const store = createStore(0);
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    stop();
    store.set(1);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("createCacheMarks", () => {
  it("records which saved copies are on show, and when each was saved", () => {
    const marks = createCacheMarks();
    marks.set("svc_1", "2026-12-09T08:00:00.000Z");
    marks.set("list:today", "2026-12-09T07:00:00.000Z");
    expect(marks.store.getSnapshot()).toEqual({ svc_1: "2026-12-09T08:00:00.000Z", "list:today": "2026-12-09T07:00:00.000Z" });
  });

  it("removes one mark when fresh data arrives, leaving the others", () => {
    const marks = createCacheMarks();
    marks.set("a", "t1");
    marks.set("b", "t2");
    marks.clear("a");
    expect(marks.store.getSnapshot()).toEqual({ b: "t2" });
  });

  it("does not wake the screens when nothing changed", () => {
    const marks = createCacheMarks();
    const listener = vi.fn();
    marks.set("a", "t1");
    marks.store.subscribe(listener);
    marks.set("a", "t1");
    marks.clear("never-set");
    expect(listener).not.toHaveBeenCalled();
  });

  it("gives screens a new object each time something changes, so they notice", () => {
    const marks = createCacheMarks();
    const before = marks.store.getSnapshot();
    marks.set("a", "t1");
    expect(marks.store.getSnapshot()).not.toBe(before);
  });
});
