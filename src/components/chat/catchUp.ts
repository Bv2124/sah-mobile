// Catching up on chat messages after the live connection came back. Pure TypeScript with the reads passed in, so it is
// tested in node.
//
// With a message already on screen, only the messages after the newest one are fetched (GET …/messages?after=<id>), page
// by page, and merged. With none – or when the API doesn't know that message (400 fields.after) – the newest page is
// fetched instead, which is the old behaviour.
import { isApiError } from "@/api/errors";
import type { ChatMessage, ChatPage } from "@/types/api";

/** More than this many pages of missed messages: stop paging and load the history again from the top. */
export const MAX_CATCH_UP_PAGES = 5;

export interface CatchUpDeps {
  /** The newest page (what a chat opens with). */
  fetchFirst(): Promise<ChatPage>;
  /** The messages newer than `afterId`, oldest first. */
  fetchAfter(afterId: string): Promise<ChatPage>;
}

export type CatchUp =
  /** Add these to what is on screen. */
  | { kind: "merge"; messages: ChatMessage[] }
  /** Too much was missed to patch: load the history again. */
  | { kind: "reload" };

/** True when the API refused the `after` id itself (it is not a message of this chat). */
const afterRefused = (error: unknown): boolean => isApiError(error) && error.status === 400 && error.fields?.after !== undefined;

/**
 * `newestId`: the newest message that is on screen, or null when there is none. `knownIds`: every message on screen
 * (used by the first-page fallback to tell whether the page reaches back to what is known).
 */
export async function catchUpMessages(deps: CatchUpDeps, newestId: string | null, knownIds: ReadonlySet<string>): Promise<CatchUp> {
  if (newestId !== null) {
    try {
      const messages: ChatMessage[] = [];
      let cursor: string = newestId;
      for (let pages = 0; pages < MAX_CATCH_UP_PAGES; pages++) {
        const page = await deps.fetchAfter(cursor);
        messages.push(...page.items);
        if (page.nextCursor === null) return { kind: "merge", messages };
        cursor = page.nextCursor;
      }
      return { kind: "reload" };
    } catch (error) {
      if (!afterRefused(error)) throw error;
      // Fall through to the first page.
    }
  }
  const page = await deps.fetchFirst();
  const overlaps = page.items.some((m) => knownIds.has(m.id));
  if (!overlaps && page.nextCursor !== null && knownIds.size > 0) return { kind: "reload" };
  return { kind: "merge", messages: page.items };
}
