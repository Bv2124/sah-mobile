// Small pure helpers for the rating stars. No react-native imports, so vitest can test them in node.

export const RATING_STARS = [1, 2, 3, 4, 5] as const;

const WORDS = ["Poor", "Fair", "Good", "Very good", "Excellent"] as const;

/** What a screen reader says for one star: "1 star", "2 stars" … */
export const starLabel = (stars: number): string => `${stars} star${stars === 1 ? "" : "s"}`;

/** The chosen rating in words, e.g. "4 stars: Very good". Anything that isn't 1–5 is "Tap a star to rate". */
export function ratingWords(value: number): string {
  const stars = Math.round(value);
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) return "Tap a star to rate";
  return `${starLabel(stars)}: ${WORDS[stars - 1]}`;
}
