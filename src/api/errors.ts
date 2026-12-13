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
