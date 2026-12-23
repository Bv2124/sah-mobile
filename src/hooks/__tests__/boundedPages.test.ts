import { describe, expect, it } from "vitest";
import { MAX_CHAT_PAGES, MAX_LIST_PAGES, hasDroppedHead } from "../boundedPages";

describe("hasDroppedHead", () => {
  it("is false for a list that still starts from the first page", () => {
    expect(hasDroppedHead(undefined)).toBe(false);
    expect(hasDroppedHead({ pageParams: [] })).toBe(false);
    expect(hasDroppedHead({ pageParams: [undefined] })).toBe(false);
    expect(hasDroppedHead({ pageParams: [undefined, "c1", "c2"] })).toBe(false);
  });

  it("is true once the first page was dropped (the first page held came from a cursor)", () => {
    expect(hasDroppedHead({ pageParams: ["c1", "c2"] })).toBe(true);
  });

  it("has sensible limits", () => {
    expect(MAX_LIST_PAGES).toBeGreaterThanOrEqual(5);
    expect(MAX_CHAT_PAGES).toBeGreaterThanOrEqual(MAX_LIST_PAGES);
  });
});
