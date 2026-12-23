// A single place for "something unexpected went wrong" to be reported from. Today it does nothing: crash reporting
// (for example Sentry, which needs a development build and an account) is not set up yet. When it is, call
// `setErrorReporter` once at start-up with a function that forwards to it – no other file has to change.
//
// Privacy: never put tokens, passwords, e-mail addresses, phone numbers, addresses or message text in `context`.
// Use short fixed labels ("root-layout", "sync-flush") and ids that are not personal (a service id is fine).

export type ErrorContext = Readonly<Record<string, string | number | boolean | null>>;
export type ErrorReporter = (error: unknown, context: ErrorContext) => void;

let reporter: ErrorReporter | null = null;

/** Plugs in a crash-reporting service. Pass null to unplug it (tests). */
export function setErrorReporter(next: ErrorReporter | null): void {
  reporter = next;
}

/** Reports an unexpected error. Never throws, never logs, and does nothing until a reporter is plugged in. */
export function reportError(error: unknown, context: ErrorContext = {}): void {
  if (reporter === null) return;
  try {
    reporter(error, context);
  } catch {
    // Reporting a problem must never cause another one.
  }
}
