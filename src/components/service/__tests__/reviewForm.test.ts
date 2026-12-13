import { describe, expect, it } from "vitest";
import { RATING_REQUIRED, REVIEW_COMMENT_MAX, checkReview, commentCounter } from "../reviewForm";

describe("checkReview", () => {
  it("needs a rating from 1 to 5", () => {
    for (const rating of [0, 6, -1, 2.5, Number.NaN]) {
      expect(checkReview(rating, "Lovely"), String(rating)).toEqual({ ok: false, errors: { rating: RATING_REQUIRED } });
    }
  });

  it("sends the rating alone when no comment was written", () => {
    expect(checkReview(5, "")).toEqual({ ok: true, input: { rating: 5 } });
    expect(checkReview(5, "    \n ")).toEqual({ ok: true, input: { rating: 5 } });
  });

  it("trims the comment", () => {
    expect(checkReview(4, "  Kind and on time.  ")).toEqual({ ok: true, input: { rating: 4, comment: "Kind and on time." } });
  });

  it("accepts a comment of exactly the longest length, and refuses one more", () => {
    expect(checkReview(3, "x".repeat(REVIEW_COMMENT_MAX)).ok).toBe(true);
    expect(checkReview(3, "x".repeat(REVIEW_COMMENT_MAX + 1))).toEqual({
      ok: false,
      errors: { comment: `Use ${REVIEW_COMMENT_MAX} characters or fewer.` },
    });
  });

  it("reports both problems together", () => {
    const result = checkReview(0, "x".repeat(REVIEW_COMMENT_MAX + 1));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(["comment", "rating"]);
  });
});

describe("commentCounter", () => {
  it("counts what is typed against the limit", () => {
    expect(commentCounter("")).toBe("0 of 500");
    expect(commentCounter("Lovely")).toBe("6 of 500");
  });
});
