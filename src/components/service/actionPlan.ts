// Which buttons the service-day action bar shows. Pure: no react-native, so it is unit-tested in node.
// The app never decides what is allowed – the buttons come from the API's `allowedActions`. The one deliberate
// exception is Start work (see planActions).
import type { ServiceAction, ServiceDetail } from "@/types/api";

/** The main steps of the day, each a button of its own. */
export type PrimaryAction = "start" | "pre-check" | "post-check" | "complete" | "resume";

/** Things the technician may ask a coordinator or the client for. */
export type SecondaryAction = "request-hold" | "request-cancel" | "request-co-tech";

export interface ActionPlan {
  /** The step buttons, in the order they are shown. */
  primary: PrimaryAction[];
  /** The "Need something else?" requests, in the order they are shown. */
  secondary: SecondaryAction[];
}

const PRIMARY_ORDER: readonly PrimaryAction[] = ["start", "pre-check", "post-check", "complete", "resume"];
const SECONDARY_ORDER: readonly SecondaryAction[] = ["request-hold", "request-cancel", "request-co-tech"];

/**
 * Only the person leading the service gets buttons. Each one is shown when the API lists it in `allowedActions`.
 *
 * Exception, on purpose: Start work is also shown while the service is ASSIGNED even when the API does not list it
 * (for example, too early). Pressing it makes the API answer with its own plain reason, such as "You can start a
 * service from 2 hours before its start time.", so the app never has to know that rule itself.
 */
export function planActions(service: Pick<ServiceDetail, "myRole" | "status" | "allowedActions">): ActionPlan {
  if (service.myRole !== "PRIMARY") return { primary: [], secondary: [] };
  const allowed = new Set<ServiceAction>(service.allowedActions);
  return {
    primary: PRIMARY_ORDER.filter((action) =>
      action === "start" ? allowed.has("start") || service.status === "ASSIGNED" : allowed.has(action),
    ),
    secondary: SECONDARY_ORDER.filter((action) => allowed.has(action)),
  };
}

/** True when there is at least one button to show. */
export function hasActions(plan: ActionPlan): boolean {
  return plan.primary.length > 0 || plan.secondary.length > 0;
}
