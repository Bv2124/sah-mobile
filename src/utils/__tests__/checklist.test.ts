import { describe, expect, it } from "vitest";
import { ApiError, NETWORK_MESSAGE } from "@/api/errors";
import {
  CHECK_DETAILS_ABOVE,
  EMPTY_DRAFT,
  HOME_NOTE_REQUIRED,
  ITEM_NOTE_REQUIRED,
  NO_ERRORS,
  fieldErrorsFromApi,
  formMessage,
  hasChecklistErrors,
  showsNoteField,
  toChecklistInput,
  validateChecklist,
  type ChecklistDraft,
} from "../checklist";

// The template from docs/SPEC.md §6 (served by GET /api/meta).
const template = [
  { key: "area_safe", label: "Work area is safe to work in" },
  { key: "home_condition", label: "Home condition checked (anything unusual noted)" },
  { key: "care_notes", label: "Care notes read and followed" },
  { key: "client_informed", label: "Client informed about the work" },
  { key: "area_tidy", label: "Tools put away and area left tidy" },
];
const keys = template.map((item) => item.key);

const draft = (changes: Partial<ChecklistDraft> = {}): ChecklistDraft => ({ ...EMPTY_DRAFT, ...changes });
const tick = (...ticked: string[]) => Object.fromEntries(ticked.map((key) => [key, true]));

describe("validateChecklist – pre-work check", () => {
  it("needs the home condition, with the plain message", () => {
    const errors = validateChecklist("PRE", template, draft());
    expect(errors.homeConditionNote).toBe("Please describe the home condition (at least 3 characters).");
    expect(errors.homeConditionNote).toBe(HOME_NOTE_REQUIRED);
  });
  it("counts the characters without the spaces around them", () => {
    expect(validateChecklist("PRE", template, draft({ homeConditionNote: "ab" })).homeConditionNote).toBe(HOME_NOTE_REQUIRED);
    expect(validateChecklist("PRE", template, draft({ homeConditionNote: "   ab   " })).homeConditionNote).toBe(HOME_NOTE_REQUIRED);
    expect(validateChecklist("PRE", template, draft({ homeConditionNote: "      " })).homeConditionNote).toBe(HOME_NOTE_REQUIRED);
    expect(validateChecklist("PRE", template, draft({ homeConditionNote: "abc" })).homeConditionNote).toBeUndefined();
    expect(validateChecklist("PRE", template, draft({ homeConditionNote: " a b " })).homeConditionNote).toBeUndefined();
  });
  it("does not ask for notes on items that are not ticked", () => {
    const errors = validateChecklist("PRE", template, draft({ homeConditionNote: "Tidy, dog in the garden." }));
    expect(errors.items).toEqual({});
    expect(hasChecklistErrors(errors)).toBe(false);
  });
});

describe("validateChecklist – post-work check", () => {
  it("asks for a note on every item that isn't ticked, with the plain message", () => {
    const errors = validateChecklist("POST", template, draft());
    expect(Object.keys(errors.items)).toEqual(keys);
    expect(Object.values(errors.items)).toEqual(Array(5).fill("Add a short note for anything you didn't tick."));
    expect(ITEM_NOTE_REQUIRED).toBe("Add a short note for anything you didn't tick.");
  });
  it("is happy when everything is ticked, without any notes", () => {
    const errors = validateChecklist("POST", template, draft({ checked: tick(...keys) }));
    expect(hasChecklistErrors(errors)).toBe(false);
  });
  it("accepts a note instead of a tick, and refuses a note made only of spaces", () => {
    const errors = validateChecklist(
      "POST",
      template,
      draft({ checked: tick("area_safe", "home_condition", "care_notes"), notes: { client_informed: "Client was out.", area_tidy: "   " } }),
    );
    expect(Object.keys(errors.items)).toEqual(["area_tidy"]);
  });
  it("does not ask for a home condition", () => {
    const errors = validateChecklist("POST", template, draft({ checked: tick(...keys), homeConditionNote: "" }));
    expect(errors.homeConditionNote).toBeUndefined();
  });
  it("treats an item that was never touched as not ticked", () => {
    const errors = validateChecklist("POST", template, draft({ checked: tick("area_safe") }));
    expect(Object.keys(errors.items)).toEqual(["home_condition", "care_notes", "client_informed", "area_tidy"]);
  });
  it("ticking an item that has a leftover note is fine", () => {
    const errors = validateChecklist("POST", template, draft({ checked: tick(...keys), notes: { area_safe: "Wet floor, mopped." } }));
    expect(hasChecklistErrors(errors)).toBe(false);
  });
});

describe("hasChecklistErrors and formMessage", () => {
  it("knows when there is nothing wrong", () => {
    expect(hasChecklistErrors(NO_ERRORS)).toBe(false);
    expect(formMessage(NO_ERRORS)).toBeUndefined();
  });
  it("sees an error on any of the three places", () => {
    expect(hasChecklistErrors({ items: {}, homeConditionNote: "x" })).toBe(true);
    expect(hasChecklistErrors({ items: { area_safe: "x" } })).toBe(true);
    expect(hasChecklistErrors({ items: {}, form: "x" })).toBe(true);
  });
  it("tells people to look at the marked details when a field has a message", () => {
    expect(formMessage({ items: { area_safe: "x" } })).toBe("Please check the details marked above.");
    expect(formMessage({ items: {}, homeConditionNote: "x" })).toBe(CHECK_DETAILS_ABOVE);
  });
  it("shows the message about the whole check, then the pointer to the marked details", () => {
    expect(formMessage({ items: {}, form: "That checklist is already saved." })).toBe("That checklist is already saved.");
    expect(formMessage({ items: { area_safe: "x" }, form: "Please include every item." })).toBe(
      "Please include every item. Please check the details marked above.",
    );
  });
});

describe("toChecklistInput", () => {
  it("lists every template item exactly once, in the template's order", () => {
    const input = toChecklistInput("POST", template, draft({ checked: tick("area_tidy", "area_safe") }));
    expect(input.items.map((item) => item.key)).toEqual(keys);
    expect(input.items.map((item) => item.checked)).toEqual([true, false, false, false, true]);
  });
  it("leaves out empty notes and trims the others", () => {
    const input = toChecklistInput(
      "POST",
      template,
      draft({ checked: tick("area_safe"), notes: { home_condition: "  Fridge was left open.  ", care_notes: "   ", area_safe: "Wet floor." } }),
    );
    expect(input.items).toStrictEqual([
      { key: "area_safe", checked: true, note: "Wet floor." },
      { key: "home_condition", checked: false, note: "Fridge was left open." },
      { key: "care_notes", checked: false },
      { key: "client_informed", checked: false },
      { key: "area_tidy", checked: false },
    ]);
  });
  it("sends the trimmed home condition with the pre-work check", () => {
    const input = toChecklistInput("PRE", template, draft({ checked: tick(...keys), homeConditionNote: "  Tidy. Dog barks.  " }));
    expect(input.phase).toBe("PRE");
    expect(input.homeConditionNote).toBe("Tidy. Dog barks.");
  });
  it("does not send a home condition with the post-work check", () => {
    const input = toChecklistInput("POST", template, draft({ checked: tick(...keys), homeConditionNote: "left over from typing" }));
    expect(input.phase).toBe("POST");
    expect("homeConditionNote" in input).toBe(false);
  });
  it("ignores notes and ticks for items that are not in the template", () => {
    const input = toChecklistInput("POST", template, draft({ checked: { ...tick(...keys), old_item: true }, notes: { old_item: "x" } }));
    expect(input.items).toHaveLength(5);
    expect(input.items.some((item) => item.key === "old_item")).toBe(false);
  });
  it("does not change the draft", () => {
    const before = draft({ checked: tick("area_safe"), notes: { area_tidy: " note " }, homeConditionNote: " home " });
    const copy = structuredClone(before);
    toChecklistInput("PRE", template, before);
    expect(before).toEqual(copy);
  });
  it("an empty draft gives five unticked items", () => {
    const input = toChecklistInput("POST", template, EMPTY_DRAFT);
    expect(input.items).toStrictEqual(keys.map((key) => ({ key, checked: false })));
  });
});

describe("fieldErrorsFromApi", () => {
  it("puts a home condition message on the home condition field", () => {
    const error = new ApiError("VALIDATION_ERROR", "Please check what you entered.", { homeConditionNote: "Describe the home in 3 to 500 characters." }, 400);
    const errors = fieldErrorsFromApi(error, keys);
    expect(errors.homeConditionNote).toBe("Describe the home in 3 to 500 characters.");
    expect(errors.items).toEqual({});
    expect(errors.form).toBeUndefined();
  });
  it("puts a missing-note message on each item it names", () => {
    const error = new ApiError(
      "NOTE_REQUIRED",
      "Some items need a note.",
      { "items.area_safe": "Say why this wasn't ticked.", "items.area_tidy": "Say why this wasn't ticked too." },
      422,
    );
    const errors = fieldErrorsFromApi(error, keys);
    expect(errors.items).toEqual({ area_safe: "Say why this wasn't ticked.", area_tidy: "Say why this wasn't ticked too." });
    expect(errors.form).toBeUndefined();
    expect(formMessage(errors)).toBe(CHECK_DETAILS_ABOVE);
  });
  it("sends a message about the item list as a whole to the message above the button", () => {
    const error = new ApiError("VALIDATION_ERROR", "Please check what you entered.", { items: "Every checklist item must be included once." }, 400);
    expect(fieldErrorsFromApi(error, keys)).toEqual({ items: {}, form: "Every checklist item must be included once." });
  });
  it("does the same for an item the form doesn't have, or a field it doesn't know", () => {
    const error = new ApiError("VALIDATION_ERROR", "Please check what you entered.", { "items.unknown_key": "Not a known item.", phase: "Choose PRE or POST." }, 400);
    const errors = fieldErrorsFromApi(error, keys);
    expect(errors.items).toEqual({});
    expect(errors.form).toBe("Not a known item. Choose PRE or POST.");
  });
  it("places what it can and sends the rest above the button", () => {
    const error = new ApiError("VALIDATION_ERROR", "Please check what you entered.", { homeConditionNote: "Too short.", items: "Include every item." }, 400);
    const errors = fieldErrorsFromApi(error, keys);
    expect(errors.homeConditionNote).toBe("Too short.");
    expect(errors.form).toBe("Include every item.");
  });
  it("says each message above the button once", () => {
    const error = new ApiError("VALIDATION_ERROR", "Please check what you entered.", { a: "Same words.", b: "Same words." }, 400);
    expect(fieldErrorsFromApi(error, keys).form).toBe("Same words.");
  });
  it("shows the API's own message when there are no fields", () => {
    expect(fieldErrorsFromApi(new ApiError("ALREADY_SAVED", "That checklist is already saved.", undefined, 409), keys)).toEqual({
      items: {},
      form: "That checklist is already saved.",
    });
    expect(fieldErrorsFromApi(new ApiError("PRE_CHECK_MISSING", "Please save the pre-work check first.", {}, 422), keys).form).toBe(
      "Please save the pre-work check first.",
    );
  });
  it("shows the no-internet message and a friendly fallback for anything else", () => {
    expect(fieldErrorsFromApi(new ApiError("NETWORK", NETWORK_MESSAGE), keys).form).toBe(NETWORK_MESSAGE);
    expect(fieldErrorsFromApi(new Error("boom"), keys).form).toBe("Something went wrong. Please try again.");
  });
});

describe("showsNoteField", () => {
  const base = { checked: true, note: "", asked: false, hasError: false };
  it("shows the box for an item that isn't ticked", () => {
    expect(showsNoteField({ ...base, checked: false })).toBe(true);
  });
  it("hides it for a ticked item with nothing to show", () => {
    expect(showsNoteField(base)).toBe(false);
  });
  it("keeps it for a ticked item that already has text", () => {
    expect(showsNoteField({ ...base, note: "Wet floor." })).toBe(true);
  });
  it("shows it once the person taps 'Add a note'", () => {
    expect(showsNoteField({ ...base, asked: true })).toBe(true);
  });
  it("shows it when there is a message for it, so the message is never lost", () => {
    expect(showsNoteField({ ...base, hasError: true })).toBe(true);
  });
});
