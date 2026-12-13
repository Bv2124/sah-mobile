import { describe, expect, it } from "vitest";
import { RATING_STARS, ratingWords, starLabel } from "../ratingStars";

describe("starLabel", () => {
  it("is '1 star' for one and 'N stars' for the rest, as a screen reader should say it", () => {
    expect(RATING_STARS.map(starLabel)).toEqual(["1 star", "2 stars", "3 stars", "4 stars", "5 stars"]);
  });
});

describe("ratingWords", () => {
  it("says the choice in words, not just stars", () => {
    expect(ratingWords(1)).toBe("1 star: Poor");
    expect(ratingWords(2)).toBe("2 stars: Fair");
    expect(ratingWords(3)).toBe("3 stars: Good");
    expect(ratingWords(4)).toBe("4 stars: Very good");
    expect(ratingWords(5)).toBe("5 stars: Excellent");
  });

  it("asks for a choice until there is one", () => {
    for (const value of [0, -1, 6, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(ratingWords(value), String(value)).toBe("Tap a star to rate");
    }
  });
});
