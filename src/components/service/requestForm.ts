// What the "Ask to pause / cancel / for a co-technician" sheet checks and sends. Pure: no react-native, so it is
// unit-tested in node. The app only checks that required inputs are not empty; lengths and every other rule are the
// API's, and its messages are shown as they come (see requestErrors).
import { errorMessage, isApiError } from "@/api/errors";
import type { RequestCancelInput, RequestCoTechInput, RequestHoldInput } from "@/types/api";

export type RequestKind = "hold" | "cancel" | "co-tech";

/** The longest texts the API accepts. They limit what can be typed, so "too long" can't happen. */
export const HOLD_REASON_MAX = 300;
export const REQUEST_NOTE_MAX = 500;

/** Everything the sheet can ask for; each kind uses only some of it. */
export interface RequestValues {
  /** Why the technician wants to pause (hold). */
  reason: string;
  /** The chosen cancel reason (cancel). */
  cancelReason: string;
  /** A note: required for some cancel reasons, optional for cancel and co-technician requests. */
  note: string;
}

export interface RequestFieldErrors {
  reason?: string;
  cancelReason?: string;
  note?: string;
}

export const EMPTY_REQUEST_VALUES: RequestValues = { reason: "", cancelReason: "", note: "" };

/** The part of a /meta cancel reason this file needs. */
interface CancelReasonOption {
  value: string;
  noteRequired: boolean;
}

export const hasFieldErrors = (errors: RequestFieldErrors): boolean => Object.values(errors).some(Boolean);

/** The same errors without the given fields, e.g. once the person edits that field. */
export function withoutErrors(errors: RequestFieldErrors, ...fields: (keyof RequestFieldErrors)[]): RequestFieldErrors {
  const rest = { ...errors };
  for (const field of fields) delete rest[field];
  return rest;
}

/** Checks only for required inputs that are empty. Anything else is for the API to answer. */
export function validateRequest(kind: RequestKind, values: RequestValues, cancelReasons: readonly CancelReasonOption[]): RequestFieldErrors {
  const errors: RequestFieldErrors = {};
  if (kind === "hold" && !values.reason.trim()) {
    errors.reason = "Please tell your client why you need to pause.";
  }
  if (kind === "cancel") {
    const chosen = cancelReasons.find((reason) => reason.value === values.cancelReason);
    if (!values.cancelReason) errors.cancelReason = "Please choose a reason.";
    else if (chosen?.noteRequired && !values.note.trim()) errors.note = "Please add a short note for this reason.";
  }
  return errors;
}

export const holdInput = (values: RequestValues): RequestHoldInput => ({ reason: values.reason.trim() });

export function cancelInput(values: RequestValues): RequestCancelInput {
  const note = values.note.trim();
  return { cancelReason: values.cancelReason, ...(note ? { note } : {}) };
}

export function coTechInput(values: RequestValues): RequestCoTechInput {
  const note = values.note.trim();
  return note ? { note } : {};
}

export interface RequestFailure {
  /** The API's messages for the fields this kind of request has, to show next to those fields. */
  fieldErrors: RequestFieldErrors;
  /** The API's message for the whole request, to show above the button. Null when it would only repeat a field's message. */
  message: string | null;
}

/** Turns an API (or network) error into what the sheet shows. */
export function requestErrors(kind: RequestKind, error: unknown): RequestFailure {
  const message = errorMessage(error);
  const fields = isApiError(error) ? (error.fields ?? {}) : {};
  const fieldErrors: RequestFieldErrors = {};
  if (kind === "hold" && fields.reason) fieldErrors.reason = fields.reason;
  if (kind === "cancel" && fields.cancelReason) fieldErrors.cancelReason = fields.cancelReason;
  if (kind !== "hold" && fields.note) fieldErrors.note = fields.note;
  return { fieldErrors, message: Object.values(fieldErrors).includes(message) ? null : message };
}
