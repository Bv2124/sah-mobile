import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { errorMessage, isApiError } from "@/api/errors";

/**
 * Shows an API error on a form: field messages next to the matching fields,
 * and anything else (like "Email or password is wrong.") as one message for the whole form.
 * Returns the form-level message, or null if every message was placed on a field.
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  knownFields: readonly string[],
): string | null {
  if (isApiError(error) && error.fields && Object.keys(error.fields).length > 0) {
    let leftover = false;
    for (const [field, message] of Object.entries(error.fields)) {
      if (knownFields.includes(field)) setError(field as Path<T>, { type: "server", message });
      else leftover = true;
    }
    return leftover ? error.message : null;
  }
  return errorMessage(error);
}
