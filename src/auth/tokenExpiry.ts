// Reads when an access token runs out, from the token itself. This only decides *when to ask for a new one* – it checks
// nothing about the token; the server does that on every request and on every socket connection.

/** Ask for a new token when the current one has less than this left, so a request never starts with a token about to expire. */
export const REFRESH_MARGIN_MS = 60_000;

const base64UrlToText = (value: string): string | null => {
  if (typeof atob !== "function") return null;
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
    return atob(padded);
  } catch {
    return null;
  }
};

/** When the token expires (ms since 1970), or null if it can't be read. */
export function tokenExpiresAt(token: string | null | undefined): number | null {
  if (!token) return null;
  const payload = token.split(".")[1];
  if (!payload) return null;
  const text = base64UrlToText(payload);
  if (text === null) return null;
  try {
    const exp = (JSON.parse(text) as { exp?: unknown }).exp;
    return typeof exp === "number" && Number.isFinite(exp) ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/** True when the token is good for at least another `marginMs`. An unreadable token counts as not fresh. */
export function isFresh(token: string | null | undefined, now: number, marginMs: number = REFRESH_MARGIN_MS): boolean {
  const expiresAt = tokenExpiresAt(token);
  return expiresAt !== null && expiresAt - now > marginMs;
}
