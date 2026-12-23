/** The extra values a few API errors carry (docs/API.md): when live location opens, or how long to wait. */
export interface ApiErrorExtra {
  availableFrom?: string;
  retryAfterSeconds?: number;
}

/** An error from the API (or the network), shaped like docs/API.md: code, plain message, optional field messages. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
    readonly status?: number,
    readonly extra?: ApiErrorExtra,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const NETWORK_MESSAGE = "Can't reach S@H. Check your internet connection.";

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

/** A friendly message for any error, for screens that just show text. */
export function errorMessage(e: unknown): string {
  if (isApiError(e)) return e.message;
  return "Something went wrong. Please try again.";
}

/**
 * True for "nothing is wrong with the request – the server was busy": 503 TEMPORARILY_BUSY, or 409 ACTION_IN_PROGRESS (an earlier
 * try of the same action is still running). The message is shown as the API wrote it, with a Try again button.
 */
export const isTryAgainError = (e: unknown): boolean => isApiError(e) && (e.code === "TEMPORARILY_BUSY" || e.code === "ACTION_IN_PROGRESS");
