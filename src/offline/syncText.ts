// The plain-language sentences about syncing, kept apart from the screens so they can be tested. Pure TypeScript.
import type { FlushSummary } from "./sync";

const changes = (n: number): string => (n === 1 ? "1 change" : `${n} changes`);

/** The Sync row on Profile: what is waiting and what the API refused. */
export function syncStatusText(waiting: number, failed: number): string {
  if (waiting === 0 && failed === 0) return "Everything is synced with S@H.";
  const parts: string[] = [];
  if (waiting > 0) parts.push(`${changes(waiting)} waiting to sync.`);
  if (failed > 0) parts.push(`${changes(failed)} couldn't sync. Open the service to retry or discard ${failed === 1 ? "it" : "them"}.`);
  return parts.join(" ");
}

/** The badge on a service row: what is still on this phone for that service, in words (or null when nothing is). */
export function syncLabelFor(sync: { waiting: readonly unknown[]; failed: readonly unknown[] } | undefined): string | null {
  if (!sync) return null;
  if (sync.failed.length > 0) return "Couldn't sync";
  return sync.waiting.length > 0 ? "Waiting to sync" : null;
}

/** What to say after "Sync now". */
export function syncResultText(result: { kind: "offline" } | { kind: "done"; summary: FlushSummary }): string {
  if (result.kind === "offline") return "There's no connection right now. Your changes are saved on this phone and will be sent when you're back online.";
  const { summary } = result;
  if (summary.stopped === "auth") return "Please sign in again to finish syncing. Your changes are still saved on this phone.";
  if (summary.stopped === "offline") return "Couldn't reach S@H. Your changes are saved on this phone and we'll try again shortly.";
  if (summary.failed > 0) return `${changes(summary.failed)} couldn't sync. Open the service to retry or discard ${summary.failed === 1 ? "it" : "them"}.`;
  if (summary.waiting > 0) return `${changes(summary.waiting)} still waiting. We'll try again shortly.`;
  return summary.sent > 0 ? `Synced ${changes(summary.sent)}.` : "Everything is synced with S@H.";
}

/** The warning before signing out, or null when nothing would be lost. */
export function signOutWarning(waiting: number, failed: number): { title: string; message: string } | null {
  const total = waiting + failed;
  if (total === 0) return null;
  return {
    title: "Sign out with unsynced changes?",
    message: `${changes(total)} on this phone ${total === 1 ? "hasn't" : "haven't"} reached S@H yet. If you sign out now, ${total === 1 ? "it" : "they"} will be lost. Connect to the internet and tap Sync now first.`,
  };
}
