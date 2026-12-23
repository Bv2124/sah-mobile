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

export const radius = { sm: 6, md: 10, lg: 16, xl: 22, pill: 999 } as const;

/** Heading font (Lora, loaded in app/_layout.tsx). Body text keeps the phone's own font. Falls back to the system serif. */
export const fonts = { serifBold: "Lora_700Bold", serifSemiBold: "Lora_600SemiBold" } as const;

/**
 * Soft banner / toast tones. Every one pairs a light brand-toned fill with ink text (all well above 4.5:1), and the
 * icon colour is only decoration: the words and the icon shape say what it is. Heart red is for the border/icon only.
 */
export const tones = {
  success: { bg: "#E3EADF", border: "#769382", icon: "#34503F" },
  info: { bg: "#E9DEC8", border: "#C0C3B9", icon: "#4F6F5D" },
  warning: { bg: "#F6E8C8", border: "#C79A3B", icon: "#7A5410" },
  error: { bg: "#F9E1E3", border: "#D93A48", icon: "#A82633" },
} as const;

/** A soft lift for cards and primary buttons (React Native shadow + Android elevation). */
export const shadow = {
  shadowColor: "#34503F",
  shadowOpacity: 0.12,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
} as const;

// Smallest text is 14 (accessibility rule in mobile/CLAUDE.md)
export const fontSize = { small: 14, body: 16, title: 20, heading: 24, display: 32 } as const;

/** Minimum touch target in points (mobile/CLAUDE.md). */
export const MIN_TOUCH = 48;
