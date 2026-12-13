// Sends the waiting actions to the API (docs/PROMPTS.md M4 step 5). Pure TypeScript with everything it needs passed in,
// so the rules – order, one flush at a time, what counts as "the API said no", back-off – are unit-tested in node.
import { isApiError } from "@/api/errors";
import type { ServiceDetail } from "@/types/api";
import type { OutboxRepo } from "./repos";
import type { OutboxItem } from "./types";

/** How long to wait after a try that got no answer: 5 s, 15 s, 60 s, and then 60 s every time. */
export const BACKOFF_MS = [5_000, 15_000, 60_000] as const;

/** While online, waiting actions are also tried this often. */
export const REGULAR_FLUSH_MS = 60_000;

/** The wait before the next try, after `attempts` tries (1 = the first try just failed). */
export function backoffDelay(attempts: number): number {
  const index = Math.min(Math.max(attempts, 1), BACKOFF_MS.length) - 1;
  return BACKOFF_MS[index]!;
}

export interface Classified {
  /** retry: no answer or a temporary problem – keep it and try later. auth: the session needs a new sign-in – stop for now. rejected: the API said no. */
  kind: "retry" | "auth" | "rejected";
  message: string;
  /** True when there was no connection at all: nothing else would get through either, so the flush stops. */
  offline: boolean;
}

/** Decides what an error from sending an action means for the action. */
export function classifyError(error: unknown): Classified {
  if (!isApiError(error)) return { kind: "retry", message: "Something went wrong. We'll try again.", offline: false };
  // No answer at all: no signal, the server is unreachable, or the request timed out.
  if (error.code === "NETWORK" || error.status === undefined) return { kind: "retry", message: error.message, offline: true };
  if (error.status >= 500) return { kind: "retry", message: error.message, offline: false };
  // The sign-in ended (the client already tried to refresh it once). The action itself is fine; it waits for the next sign-in.
  if (error.status === 401) return { kind: "auth", message: error.message, offline: false };
  if (error.status === 429) return { kind: "retry", message: error.message, offline: false };
  // The API is still busy with an earlier try of this same action (the first answer was lost on the way).
  if (error.status === 409 && /still being processed/i.test(error.message)) return { kind: "retry", message: error.message, offline: false };
  return { kind: "rejected", message: error.message, offline: false };
}

export interface SyncDeps {
  /** Whose actions to send. Null when nobody is signed in. */
  userId(): string | null;
  repo: Pick<OutboxRepo, "listForUser" | "remove" | "recordAttempt" | "markFailed">;
  /** Sends one action with its clientActionId and returns the updated service. */
  send(item: OutboxItem): Promise<ServiceDetail>;
  now(): number;
  /** Called with the answer of a sent action, before the action is removed (keeps the saved copy in step). */
  onSent(item: OutboxItem, service: ServiceDetail): Promise<void> | void;
  /** Called after a flush changed the waiting list. */
  onChange(): void;
}

export interface FlushSummary {
  sent: number;
  /** Actions the API refused in this flush. */
  failed: number;
  /** Actions still waiting after this flush. */
  waiting: number;
  stopped: "none" | "offline" | "auth";
}

const merge = (a: FlushSummary, b: FlushSummary): FlushSummary => ({
  sent: a.sent + b.sent,
  failed: a.failed + b.failed,
  waiting: b.waiting,
  stopped: b.stopped === "none" ? a.stopped : b.stopped,
});

export class SyncEngine {
  private running: Promise<FlushSummary> | null = null;
  private rerun = false;
  private rerunForce = false;
  /** Item id → the earliest time to try it again (only for tries that got no answer). Lost on restart, which is fine. */
  private readonly retryAt = new Map<number, number>();

  constructor(private readonly deps: SyncDeps) {}

  get isFlushing(): boolean {
    return this.running !== null;
  }

  /**
   * Sends what is waiting, oldest first. Never two at once: a call while one is running asks for another pass when it
   * ends, and shares its result. `force` ignores the back-off (the connection came back, the app was reopened, or the
   * person pressed "Sync now").
   */
  flush(options: { force?: boolean } = {}): Promise<FlushSummary> {
    if (this.running) {
      this.rerun = true;
      this.rerunForce ||= options.force === true;
      return this.running;
    }
    this.running = this.loop(options.force === true).finally(() => {
      this.running = null;
    });
    return this.running;
  }

  /** Remembers that a try just failed, so the next one waits as long as the back-off says. */
  noteFailure(item: Pick<OutboxItem, "id" | "attempts">): void {
    this.retryAt.set(item.id, this.deps.now() + backoffDelay(Math.max(item.attempts, 1)));
  }

  forget(id: number): void {
    this.retryAt.delete(id);
  }

  /** Milliseconds until the first back-off ends, or null when nothing is backing off. */
  nextRetryIn(): number | null {
    let soonest: number | null = null;
    for (const at of this.retryAt.values()) soonest = soonest === null ? at : Math.min(soonest, at);
    return soonest === null ? null : Math.max(soonest - this.deps.now(), 0);
  }

  private async loop(force: boolean): Promise<FlushSummary> {
    let total: FlushSummary = { sent: 0, failed: 0, waiting: 0, stopped: "none" };
    let nextForce = force;
    do {
      this.rerun = false;
      this.rerunForce = false;
      const pass = await this.pass(nextForce);
      total = merge(total, pass);
      nextForce = this.rerunForce;
      if (pass.stopped !== "none") break;
    } while (this.rerun);
    return total;
  }

  private async pass(force: boolean): Promise<FlushSummary> {
    const summary: FlushSummary = { sent: 0, failed: 0, waiting: 0, stopped: "none" };
    const userId = this.deps.userId();
    if (userId === null) return summary;

    const items = await this.deps.repo.listForUser(userId);
    // A service whose earlier action failed or is backing off keeps its later actions behind it: they only make sense in order.
    const held = new Set(items.filter((item) => item.status === "failed").map((item) => item.serviceId));

    for (const item of items) {
      if (item.status !== "pending") continue;
      if (held.has(item.serviceId)) {
        continue;
      }
      const at = this.retryAt.get(item.id);
      if (!force && at !== undefined && at > this.deps.now()) {
        held.add(item.serviceId);
        continue;
      }

      try {
        const service = await this.deps.send(item);
        try {
          await this.deps.onSent(item, service);
        } catch {
          // Keeping the saved copy fresh is a convenience; the action itself went through.
        }
        await this.deps.repo.remove(item.id);
        this.retryAt.delete(item.id);
        summary.sent++;
      } catch (error) {
        const result = classifyError(error);
        if (result.kind === "auth") {
          summary.stopped = "auth";
          break;
        }
        if (result.kind === "rejected") {
          await this.deps.repo.markFailed(item.id, item.attempts + 1, result.message);
          this.retryAt.delete(item.id);
          held.add(item.serviceId);
          summary.failed++;
          continue;
        }
        const attempts = item.attempts + 1;
        await this.deps.repo.recordAttempt(item.id, attempts, result.message);
        this.retryAt.set(item.id, this.deps.now() + backoffDelay(attempts));
        held.add(item.serviceId);
        if (result.offline) {
          summary.stopped = "offline";
          break;
        }
      }
    }

    summary.waiting = items.filter((item) => item.status === "pending").length - summary.sent - summary.failed;
    this.deps.onChange();
    return summary;
  }
}
