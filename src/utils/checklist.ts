// Pure helpers for the pre-work and post-work check forms: what is wrong with what was typed, what to send to the API,
// and how to put the API's field messages back on the right field. No react-native, so they are unit-tested in node.
import { errorMessage, isApiError } from "@/api/errors";
import type { ChecklistItem, ChecklistPhase, SaveChecklistInput } from "@/types/api";

/** Limits the API accepts: a note on one item, and the home-condition note of the pre-work check. */
export const ITEM_NOTE_MAX = 300;
export const HOME_NOTE_MIN = 3;
export const HOME_NOTE_MAX = 500;

export const HOME_NOTE_REQUIRED = `Please describe the home condition (at least ${HOME_NOTE_MIN} characters).`;
export const ITEM_NOTE_REQUIRED = "Add a short note for anything you didn't tick.";
export const CHECK_DETAILS_ABOVE = "Please check the details marked above.";

/** An item of the checklist template from /meta. Only the key matters here. */
interface TemplateItem {
  key: string;
}

/** What has been entered so far. An item that was never touched is simply missing: not ticked, no note. */
export interface ChecklistDraft {
  checked: Record<string, boolean>;
  notes: Record<string, string>;
  homeConditionNote: string;
}

export const EMPTY_DRAFT: ChecklistDraft = { checked: {}, notes: {}, homeConditionNote: "" };

/** What is wrong, ready to show next to the field it belongs to. */
export interface ChecklistErrors {
  /** Under the home-condition box (pre-work check only). */
  homeConditionNote?: string;
  /** Under each item, by item key. */
  items: Record<string, string>;
  /** About the check as a whole (shown above the Save button). */
  form?: string;
}

export const NO_ERRORS: ChecklistErrors = { items: {} };

export const hasChecklistErrors = (errors: ChecklistErrors): boolean =>
  errors.form !== undefined || errors.homeConditionNote !== undefined || Object.keys(errors.items).length > 0;

/** An item's note without spaces around it ("" when there is none). */
const noteOf = (draft: ChecklistDraft, key: string): string => (draft.notes[key] ?? "").trim();

/**
 * Checks before saving, so people get a message at once. The API checks the same things and has the last word.
 * Pre-work check: the home condition needs a few words. Post-work check: every item that isn't ticked needs a note.
 */
export function validateChecklist(phase: ChecklistPhase, template: readonly TemplateItem[], draft: ChecklistDraft): ChecklistErrors {
  const errors: ChecklistErrors = { items: {} };
  if (phase === "PRE") {
    if (draft.homeConditionNote.trim().length < HOME_NOTE_MIN) errors.homeConditionNote = HOME_NOTE_REQUIRED;
    return errors;
  }
  for (const { key } of template) {
    if (draft.checked[key] !== true && noteOf(draft, key) === "") errors.items[key] = ITEM_NOTE_REQUIRED;
  }
  return errors;
}

/**
 * The text above the Save button. Field messages can be scrolled out of view, so when any field is marked
 * this also tells people to look for it.
 */
export function formMessage(errors: ChecklistErrors): string | undefined {
  const fieldMarked = errors.homeConditionNote !== undefined || Object.keys(errors.items).length > 0;
  const parts = [errors.form, fieldMarked ? CHECK_DETAILS_ABOVE : undefined].filter((part): part is string => part !== undefined);
  return parts.length > 0 ? parts.join(" ") : undefined;
}

/**
 * The body for POST /services/:id/checklists. Lists every item of the template exactly once, in the template's order,
 * trims the notes and leaves out empty ones. The home-condition note is sent for the pre-work check only.
 */
export function toChecklistInput(phase: ChecklistPhase, template: readonly TemplateItem[], draft: ChecklistDraft): SaveChecklistInput {
  const items: ChecklistItem[] = template.map(({ key }) => {
    const note = noteOf(draft, key);
    return { key, checked: draft.checked[key] === true, ...(note === "" ? {} : { note }) };
  });
  return phase === "PRE" ? { phase, items, homeConditionNote: draft.homeConditionNote.trim() } : { phase, items };
}

const ITEM_FIELD_PREFIX = "items.";

/**
 * Puts a failed save back on the form. The API names fields as `homeConditionNote` and `items.<key>`; those go next to
 * their fields. Anything else (`items`, a field we don't show) and errors with no fields at all (for example
 * "That checklist is already saved" or no internet) go to the message above the button.
 */
export function fieldErrorsFromApi(error: unknown, itemKeys: readonly string[]): ChecklistErrors {
  const fields = isApiError(error) ? error.fields : undefined;
  if (!fields || Object.keys(fields).length === 0) return { items: {}, form: errorMessage(error) };

  const errors: ChecklistErrors = { items: {} };
  const unplaced = new Set<string>();
  for (const [field, message] of Object.entries(fields)) {
    const itemKey = field.startsWith(ITEM_FIELD_PREFIX) ? field.slice(ITEM_FIELD_PREFIX.length) : undefined;
    if (field === "homeConditionNote") errors.homeConditionNote = message;
    else if (itemKey !== undefined && itemKeys.includes(itemKey)) errors.items[itemKey] = message;
    else unplaced.add(message);
  }
  if (unplaced.size > 0) errors.form = [...unplaced].join(" ");
  return errors;
}

/**
 * Whether an item shows its note box: when it isn't ticked, already has text, has a message to show,
 * or the person tapped "Add a note".
 */
export function showsNoteField(item: { checked: boolean; note: string; asked: boolean; hasError: boolean }): boolean {
  return !item.checked || item.note.length > 0 || item.asked || item.hasError;
}
