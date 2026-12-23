// What goes into the body of a service-day request besides the action's own fields. Pure TypeScript, tested in node.
import { SEND_OCCURRED_AT } from "@/constants/features";
import type { ActionBase } from "@/types/api";
import type { SendableAction } from "./types";

/** The actions whose endpoints take `occurredAt` (docs/API.md): the API refuses it on every other one. */
const TIMED_TYPES: readonly SendableAction["type"][] = ["start", "complete"];

/**
 * An action that went out within this long of the tap was sent live, so the server's own clock is the right time. Only an
 * action that had to wait (no signal) carries the tap time. This also keeps a phone with a fast clock from being refused
 * on an ordinary online tap: the API rejects a time more than 2 minutes in the future.
 */
export const LIVE_SEND_WINDOW_MS = 2 * 60_000;

/**
 * `clientActionId` always; `occurredAt` (the phone's clock when the person tapped) only on start and complete, only
 * while SEND_OCCURRED_AT is on, only when the action waited longer than LIVE_SEND_WINDOW_MS, and only when it has a time
 * (an action sent again with "Retry without time" has none). `enabled` and `nowMs` are parameters so the tests can check
 * both settings and any wait.
 */
export function actionBase(
  action: Pick<SendableAction, "clientActionId" | "occurredAt" | "type">,
  enabled: boolean = SEND_OCCURRED_AT,
  nowMs: number = Date.now(),
): ActionBase {
  const waited = action.occurredAt ? nowMs - new Date(action.occurredAt).getTime() > LIVE_SEND_WINDOW_MS : false;
  return {
    clientActionId: action.clientActionId,
    ...(enabled && waited && action.occurredAt && TIMED_TYPES.includes(action.type) ? { occurredAt: action.occurredAt } : {}),
  };
}
