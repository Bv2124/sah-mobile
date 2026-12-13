// Brand colours and design tokens (CLAUDE.md). Heart red is for accents and warnings only.
export const colors = {
  ink: "#34503F",
  teal: "#4F6F5D",
  sage: "#769382",
  lightSage: "#C0C3B9",
  beige: "#E9DEC8",
  paper: "#F3EFE3",
  heart: "#D93A48",
  white: "#FFFFFF",
  // Text colours chosen to stay readable (WCAG AA) on paper and white
  text: "#34503F",
  textMuted: "#55655B",
  errorText: "#A82633",
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 6, md: 10, lg: 16, pill: 999 } as const;

// Smallest text is 14 (accessibility rule in mobile/CLAUDE.md)
export const fontSize = { small: 14, body: 16, title: 20, heading: 24, display: 32 } as const;

/** Minimum touch target in points (mobile/CLAUDE.md). */
export const MIN_TOUCH = 48;
