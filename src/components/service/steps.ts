// The six steps of a technician's service day, worked out from the service's own data (never guessed).
// Pure: no react-native, so it is unit-tested in node.
import type { ServiceDetail } from "@/types/api";

export type StepState = "done" | "current" | "upcoming";
export type StepNumber = 1 | 2 | 3 | 4 | 5 | 6;

export interface StepInfo {
  number: StepNumber;
  label: string;
  state: StepState;
  /** A short line in words shown under the label, when there is something useful to say. */
  note?: string;
}

export const STEP_COUNT = 6;

const NUMBERS: readonly StepNumber[] = [1, 2, 3, 4, 5, 6];

const LABELS: Record<StepNumber, string> = {
  1: "Start work",
  2: "Pre-work check",
  3: "Do the service",
  4: "Post-work check",
  5: "Client review",
  6: "Complete",
};

/** What each state is called on screen and when read out, so a step is never told apart by its mark or colour alone. */
export const STEP_STATE_WORDS: Record<StepState, string> = {
  done: "Done",
  current: "Current step",
  upcoming: "Not yet",
};

/** A mark for each state: ticked, filled and empty. Always shown together with the words above. */
export const STEP_MARKS: Record<StepState, string> = { done: "✓", current: "●", upcoming: "○" };

/** The words under a step's label. Only a few steps have something to say. */
function noteFor(number: StepNumber, state: StepState, service: ServiceDetail): string | undefined {
  // A paused service says so on whichever step it is waiting at.
  if (state === "current" && service.status === "ON_HOLD") return "On hold – waiting to resume.";
  switch (number) {
    case 1:
      if (state !== "current") return undefined;
      if (service.status === "ASSIGNED") {
        return service.paymentRequiredToStart
          ? "Payment needed before starting. The client can pay in their app."
          : "Tap Start work when you arrive.";
      }
      if (service.status === "UNASSIGNED") return "Waiting for a coordinator to assign this service.";
      return undefined;
    case 3:
      return state === "current" ? "Do the work, then save the post-work check." : undefined;
    case 5:
      if (state === "current") return "Ask the client to leave a review in their app.";
      // Here the step is either done (so a review exists) or not reached / never reached.
      return service.review ? `Reviewed: ${service.review.rating} out of 5.` : "No review yet.";
    default:
      return undefined;
  }
}

/**
 * The six steps with their state. A step is done when the service's data says so: started, a PRE check saved,
 * a POST check saved (this finishes both "Do the service" and "Post-work check"), a review given, completed.
 * The current step is the first one not done; once the service is completed or cancelled nothing is current.
 */
export function stepsFor(service: ServiceDetail): StepInfo[] {
  const { status } = service;
  const done: Record<StepNumber, boolean> = {
    1: status === "IN_PROGRESS" || status === "ON_HOLD" || status === "COMPLETED" || service.startedAt != null,
    2: service.checklists.some((c) => c.phase === "PRE"),
    3: service.checklists.some((c) => c.phase === "POST"),
    4: service.checklists.some((c) => c.phase === "POST"),
    5: service.review != null,
    6: status === "COMPLETED",
  };
  const over = status === "COMPLETED" || status === "CANCELLED";
  const current = over ? undefined : NUMBERS.find((n) => !done[n]);

  return NUMBERS.map((number): StepInfo => {
    const state: StepState = done[number] ? "done" : number === current ? "current" : "upcoming";
    const note = noteFor(number, state, service);
    return { number, label: LABELS[number], state, ...(note === undefined ? {} : { note }) };
  });
}

/** What a screen reader says for a step, e.g. "Step 2 of 6: Pre-work check, done". The note follows when there is one. */
export function stepAccessibilityLabel(step: StepInfo): string {
  const text = `Step ${step.number} of ${STEP_COUNT}: ${step.label}, ${STEP_STATE_WORDS[step.state].toLowerCase()}`;
  return step.note ? `${text}. ${step.note}` : text;
}
