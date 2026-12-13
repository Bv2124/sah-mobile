// The review form's small rules, kept out of the screen so they can be tested in node. The API checks the same things
// again (docs/API.md, POST /api/services/:id/review); this only saves a round trip for the obvious mistakes.
import type { ReviewInput } from "@/types/api";

export const REVIEW_COMMENT_MAX = 500;

export const RATING_REQUIRED = "Choose a rating from 1 to 5 stars.";

/** "12 of 500", shown under the comment box. */
export const commentCounter = (text: string): string => `${text.length} of ${REVIEW_COMMENT_MAX}`;

export type ReviewCheck = { ok: true; input: ReviewInput } | { ok: false; errors: { rating?: string; comment?: string } };

/** Turns what is on the form into what the API takes: a rating, and a comment only when something was written. */
export function checkReview(rating: number, comment: string): ReviewCheck {
  const errors: { rating?: string; comment?: string } = {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.rating = RATING_REQUIRED;
  const trimmed = comment.trim();
  if (trimmed.length > REVIEW_COMMENT_MAX) errors.comment = `Use ${REVIEW_COMMENT_MAX} characters or fewer.`;
  if (errors.rating || errors.comment) return { ok: false, errors };
  return { ok: true, input: { rating, ...(trimmed ? { comment: trimmed } : {}) } };
}
