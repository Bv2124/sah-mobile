import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChecklistDraft } from "@/utils/checklist";
import { DRAFT_SAVE_DELAY_MS, createDraftSaver, isEmptyDraft, parseDraft } from "../drafts";

const draft = (homeConditionNote = "tidy"): ChecklistDraft => ({ checked: { a: true }, notes: { b: "ran out of bleach" }, homeConditionNote });
const empty: ChecklistDraft = { checked: {}, notes: {}, homeConditionNote: "" };

describe("parseDraft", () => {
  it("accepts a draft the form saved", () => {
    expect(parseDraft(draft())).toEqual(draft());
    expect(parseDraft(empty)).toEqual(empty);
  });

  it("refuses anything that isn't the right shape, so a damaged or old draft never reaches the form", () => {
    for (const bad of [null, undefined, "x", 3, [], {}, { checked: {}, notes: {} }, { checked: { a: "yes" }, notes: {}, homeConditionNote: "" }, { checked: {}, notes: { a: 1 }, homeConditionNote: "" }, { checked: [], notes: {}, homeConditionNote: "" }]) {
      expect(parseDraft(bad)).toBeNull();
    }
  });
});

describe("isEmptyDraft", () => {
  it("is true only when nothing is ticked and nothing is written", () => {
    expect(isEmptyDraft(empty)).toBe(true);
    expect(isEmptyDraft({ checked: { a: false }, notes: { a: "" }, homeConditionNote: "" })).toBe(true);
    expect(isEmptyDraft({ ...empty, homeConditionNote: "x" })).toBe(false);
    expect(isEmptyDraft({ ...empty, checked: { a: true } })).toBe(false);
    expect(isEmptyDraft({ ...empty, notes: { a: "x" } })).toBe(false);
  });
});

describe("createDraftSaver", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const setup = () => {
    const save = vi.fn(async (_d: ChecklistDraft) => undefined);
    const remove = vi.fn(async () => undefined);
    return { save, remove, saver: createDraftSaver({ save, remove }) };
  };

  it("saves only the latest draft, half a second after the last change", () => {
    const { save, saver } = setup();
    saver.schedule(draft("t"));
    vi.advanceTimersByTime(DRAFT_SAVE_DELAY_MS - 1);
    saver.schedule(draft("ti"));
    vi.advanceTimersByTime(DRAFT_SAVE_DELAY_MS - 1);
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(draft("ti"));
  });

  it("removes the saved draft instead of saving an empty one", () => {
    const { save, remove, saver } = setup();
    saver.schedule(empty);
    vi.advanceTimersByTime(DRAFT_SAVE_DELAY_MS);
    expect(save).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("flush writes a waiting change at once (the screen is closing)", () => {
    const { save, saver } = setup();
    saver.schedule(draft());
    saver.flush();
    expect(save).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(DRAFT_SAVE_DELAY_MS * 2);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("flush with nothing waiting does nothing", () => {
    const { save, remove, saver } = setup();
    saver.flush();
    expect(save).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it("finish drops a waiting write, deletes the draft, and ignores later changes", async () => {
    const { save, remove, saver } = setup();
    saver.schedule(draft());
    await saver.finish();
    saver.schedule(draft("late"));
    saver.flush();
    vi.advanceTimersByTime(DRAFT_SAVE_DELAY_MS * 2);
    expect(save).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("never throws when the database fails", async () => {
    const save = vi.fn(async () => {
      throw new Error("disk full");
    });
    const remove = vi.fn(async () => {
      throw new Error("disk full");
    });
    const saver = createDraftSaver({ save, remove });
    saver.schedule(draft());
    vi.advanceTimersByTime(DRAFT_SAVE_DELAY_MS);
    await expect(saver.finish()).resolves.toBeUndefined();
  });
});
