// Decides which of the technician's positions are sent, and what to do when the server says no. No React Native or
// socket imports: the sender is injected, so this is tested in node (see __tests__/LocationSharer.test.ts).
import { isApiError } from "@/api/errors";
import { shouldSend, type Fix } from "@/utils/geo";

export type SendOutcome = { ok: true } | { ok: false; code: string; message: string; retryAfterSeconds?: number };

/** Answers that mean sharing is over for this service: the window closed (the service ended), or it is no longer theirs. */
const ENDING_CODES: readonly string[] = ["LOCATION_WINDOW_CLOSED", "FORBIDDEN", "NOT_FOUND"];

/** If the server asks us to wait but doesn't say how long. */
const DEFAULT_HOLD_S = 30;

/** Turns whatever a send threw into an outcome (no connection and slow answers become code "NETWORK"). */
export function toSendOutcome(error: unknown): SendOutcome {
  if (isApiError(error)) {
    const retry = error.extra?.retryAfterSeconds;
    return { ok: false, code: error.code, message: error.message, ...(retry !== undefined ? { retryAfterSeconds: retry } : {}) };
  }
  return { ok: false, code: "NETWORK", message: "Couldn't send your location." };
}

export interface SharerDeps {
  send: (fix: Fix) => Promise<SendOutcome>;
  /** A position was accepted by the server. */
  onSent: (at: number) => void;
  /** The server ended sharing. Nothing more is sent. */
  onEnded: (message: string, code: string) => void;
}

export class LocationSharer {
  private last: Fix | null = null;
  private busy = false;
  private holdUntil = 0;
  private ended = false;

  constructor(private readonly deps: SharerDeps) {}

  /**
   * A new position was read. It is sent if it is worth sending (`shouldSend`), nothing else is on its way, and the
   * server hasn't asked us to wait. Failures never throw: a send that didn't get through is tried again with the next position.
   */
  async offer(fix: Fix, force = false): Promise<void> {
    if (this.ended || this.busy || fix.at < this.holdUntil || !shouldSend(this.last, fix, force)) return;

    this.busy = true;
    let outcome: SendOutcome;
    try {
      outcome = await this.deps.send(fix);
    } catch (error) {
      outcome = toSendOutcome(error);
    } finally {
      this.busy = false;
    }
    if (this.ended) return; // stopped while the answer was on its way

    if (outcome.ok) {
      this.last = fix;
      this.deps.onSent(fix.at);
    } else if (ENDING_CODES.includes(outcome.code)) {
      this.ended = true;
      this.deps.onEnded(outcome.message, outcome.code);
    } else if (outcome.code === "RATE_LIMITED") {
      this.holdUntil = fix.at + (outcome.retryAfterSeconds ?? DEFAULT_HOLD_S) * 1000;
    }
  }

  /** Sharing was stopped (screen closed, person tapped Stop, service done): any answer still on its way is ignored. */
  stop(): void {
    this.ended = true;
  }
}
