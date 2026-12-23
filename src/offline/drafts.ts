// Half-filled checks survive the app closing or the phone dying mid-visit. Pure TypeScript (the database and the timer
// are passed in), so it is unit-tested in node. The form uses it through src/hooks/useChecklistDraft.ts.
import { EMPTY_DRAFT, type ChecklistDraft } from "@/utils/checklist";

/** Typing is saved this long after the last change, so the database isn't written on every key press. */
export const DRAFT_SAVE_DELAY_MS = 500;

const isStringMap = (value: unknown): value is Record<string, string> =>
  typeof value === "object" && value !== null && !Array.isArray(value) && Object.values(value).every((v) => typeof v === "string");
const isBoolMap = (value: unknown): value is Record<string, boolean> =>
  typeof value === "object" && value !== null && !Array.isArray(value) && Object.values(value).every((v) => typeof v === "boolean");

/** A saved draft read back from the database, or null when it isn't in the shape the form expects (damaged, or from an older version). */
export function parseDraft(value: unknown): ChecklistDraft | null {
  if (typeof value !== "object" || value === null) return null;
  const { checked, notes, homeConditionNote } = value as Record<string, unknown>;
  if (!isBoolMap(checked) || !isStringMap(notes) || typeof homeConditionNote !== "string") return null;
  return { checked, notes, homeConditionNote };
}

/** True when nothing has been entered – there is nothing worth saving. */
export const isEmptyDraft = (draft: ChecklistDraft): boolean =>
  Object.values(draft.checked).every((v) => !v) &&
  Object.values(draft.notes).every((v) => v.length === 0) &&
  draft.homeConditionNote.length === 0;

export interface DraftSaverDeps {
  save(draft: ChecklistDraft): Promise<void>;
  remove(): Promise<void>;
  delayMs?: number;
}

/** Saves the latest draft a moment after the last change. A draft with nothing in it is removed instead of saved. */
export function createDraftSaver({ save, remove, delayMs = DRAFT_SAVE_DELAY_MS }: DraftSaverDeps) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let latest: ChecklistDraft | null = null;
  let closed = false;

  const write = () => {
    timer = null;
    const draft = latest;
    latest = null;
    if (draft === null || closed) return;
    // A draft that can't be saved is not worth interrupting the person for.
    void (isEmptyDraft(draft) ? remove() : save(draft)).catch(() => undefined);
  };

  return {
    /** The form changed. */
    schedule(draft: ChecklistDraft): void {
      if (closed) return;
      latest = draft;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(write, delayMs);
    },
    /** Write what is waiting now (the screen is closing). */
    flush(): void {
      if (timer !== null) clearTimeout(timer);
      write();
    },
    /** The check was saved for real: drop the waiting write and delete the draft, and ignore anything scheduled afterwards. */
    async finish(): Promise<void> {
      closed = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      latest = null;
      await remove().catch(() => undefined);
    },
  };
}

export { EMPTY_DRAFT };
