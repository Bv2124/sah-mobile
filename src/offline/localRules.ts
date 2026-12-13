// The small local rules for the offline service day. The API stays the judge of everything: these only stop an action
// that could never work from being stored, and show the service as the person left it while changes wait to sync.
// They repeat a few rules from the API's statusFlow on purpose (mobile/CLAUDE.md allows "small offline guards in
// src/offline/"), with the API's own wording. Pure TypeScript, unit-tested in node.
import { STATUS_LABELS } from "@/constants/labels";
import type { ChecklistEntry, PendingRequest, ServiceAction, ServiceDetail, ServiceListItem } from "@/types/api";
import type { ChecklistPayload, OutboxItem, OutboxPayload, OutboxType } from "./types";

/** A service can be started from this long before its start time (docs/SPEC.md §16, assumption 3). */
export const EARLY_START_MINUTES = 120;

export interface GuardFailure {
  /** An API error code, so the screen treats it like the API's own answer. */
  code: string;
  message: string;
}

/** The part of an action the rules need. `payload` is missing when only "could this be done now?" is asked. */
export interface GuardableAction {
  type: OutboxType;
  payload?: OutboxPayload;
}

export interface LocalUser {
  id: string;
  name: string;
}

const VERBS: Record<OutboxType, string> = {
  start: "start it",
  "pre-check": "save the pre-work check",
  "post-check": "save the post-work check",
  "hold-request": "ask to pause it",
  resume: "resume it",
  complete: "complete it",
  "cancel-request": "ask to cancel it",
};

const NOT_LEADER: GuardFailure = { code: "FORBIDDEN", message: "Only the technician leading this service can do that." };

const wrongStatus = (service: ServiceDetail, type: OutboxType): GuardFailure => ({
  code: "INVALID_STATUS",
  message: `This service is ${STATUS_LABELS[service.status].toLowerCase()}, so you can't ${VERBS[type]} now.`,
});

const hasCheck = (service: ServiceDetail, phase: "PRE" | "POST") => service.checklists.some((c) => c.phase === phase);
const hasPending = (service: ServiceDetail, type: PendingRequest["type"]) => service.pendingRequests.some((r) => r.type === type);

interface GuardOptions {
  /** Skip the "too early" and payment checks. Used when showing an action that was already accepted and stored. */
  skipStartChecks?: boolean;
}

/**
 * Could this person do this action on this service right now? Null means yes. Otherwise the same plain sentence the API
 * would give, so a screen can show it as it is.
 */
export function guardAction(service: ServiceDetail, action: GuardableAction, now: Date, options: GuardOptions = {}): GuardFailure | null {
  if (service.myRole !== "PRIMARY") return NOT_LEADER;
  const { status } = service;

  switch (action.type) {
    case "start": {
      if (status !== "ASSIGNED") return wrongStatus(service, "start");
      if (options.skipStartChecks) return null;
      if (now.getTime() < Date.parse(service.startAt) - EARLY_START_MINUTES * 60_000) {
        return { code: "TOO_EARLY", message: "You can start a service from 2 hours before its start time." };
      }
      // Technicians don't see the payment itself, only whether it blocks the start. Copies saved before the API sent
      // `paymentRequiredToStart` still carry the payment, so fall back to it for those.
      const paymentRequired =
        service.paymentRequiredToStart ?? (service.paymentMode === "PAY_BEFORE" && service.payment?.status !== "PAID");
      if (paymentRequired) {
        return { code: "PAYMENT_REQUIRED", message: "Payment needed before starting." };
      }
      return null;
    }
    case "pre-check":
      if (status !== "IN_PROGRESS") return wrongStatus(service, "pre-check");
      if (hasCheck(service, "PRE")) return { code: "ALREADY_SAVED", message: "The pre-work check is already saved." };
      return null;
    case "post-check": {
      if (status !== "IN_PROGRESS") return wrongStatus(service, "post-check");
      if (!hasCheck(service, "PRE")) return { code: "PRE_CHECK_MISSING", message: "Please save the pre-work check first." };
      if (hasCheck(service, "POST")) return { code: "ALREADY_SAVED", message: "The post-work check is already saved." };
      const items = (action.payload as ChecklistPayload | undefined)?.items ?? [];
      if (items.some((item) => !item.checked && !item.note)) {
        return { code: "NOTE_REQUIRED", message: "Please add a note for every item you didn't tick." };
      }
      return null;
    }
    case "hold-request":
      if (status !== "IN_PROGRESS") return wrongStatus(service, "hold-request");
      return hasPending(service, "HOLD") ? { code: "REQUEST_PENDING", message: "You've already asked to pause this service." } : null;
    case "resume":
      if (status !== "ON_HOLD") return wrongStatus(service, "resume");
      // A hold staff put on is taken off by staff, not by the technician (docs/SPEC.md §5).
      return service.hold?.byStaff
        ? { code: "FORBIDDEN", message: "Staff put this service on hold, so only staff can take it off hold." }
        : null;
    case "complete":
      if (status !== "IN_PROGRESS") return wrongStatus(service, "complete");
      return hasCheck(service, "PRE") && hasCheck(service, "POST")
        ? null
        : { code: "CHECKLISTS_MISSING", message: "Please save both the pre-work and post-work checks before completing." };
    case "cancel-request":
      if (status !== "ASSIGNED" && status !== "IN_PROGRESS" && status !== "ON_HOLD") return wrongStatus(service, "cancel-request");
      return hasPending(service, "CANCEL") ? { code: "REQUEST_PENDING", message: "You've already asked to cancel this service." } : null;
  }
}

/** The buttons for the person leading the service, in the API's order. Co-technicians and everyone else get none. */
const ACTION_TYPES: readonly [ServiceAction, OutboxType | null][] = [
  ["start", "start"],
  ["pre-check", "pre-check"],
  ["post-check", "post-check"],
  ["request-hold", "hold-request"],
  ["resume", "resume"],
  ["complete", "complete"],
  ["request-cancel", "cancel-request"],
  ["request-co-tech", null],
];

/**
 * `allowedActions` worked out on the phone, for a service that has changes waiting to sync. Only the person leading the
 * service gets any. Asking for a co-technician is not an offline action, but it stays offered (it says "can't reach S@H"
 * if pressed without a signal), because hiding it would be a guess about the connection.
 */
export function localAllowedActions(service: ServiceDetail, now: Date): ServiceAction[] {
  if (service.myRole !== "PRIMARY") return [];
  const actions = ACTION_TYPES.filter(([, type]) => {
    if (type === null) {
      return (service.status === "ASSIGNED" || service.status === "IN_PROGRESS") && !hasPending(service, "CO_TECH");
    }
    return guardAction(service, { type }, now) === null;
  }).map(([action]) => action);
  // Chat needs the live connection and isn't decided on the phone: keep what S@H last said, for as long as the status
  // (as it would be once the waiting changes are sent) still has the chat open. Without this the Chat button would
  // vanish whenever something is waiting to sync.
  const chatOpen = service.status === "ASSIGNED" || service.status === "IN_PROGRESS" || service.status === "ON_HOLD";
  if (chatOpen && service.allowedActions.includes("chat")) actions.push("chat");
  return actions;
}

/** Puts one stored action on top of a service, as the server would have done it. Assumes the guard already passed. */
function apply(service: ServiceDetail, item: Pick<OutboxItem, "type" | "payload" | "clientActionId" | "createdAt">, user: LocalUser): ServiceDetail {
  switch (item.type) {
    case "start":
      return { ...service, status: "IN_PROGRESS", startedAt: item.createdAt };
    case "resume":
      return { ...service, status: "IN_PROGRESS", hold: null };
    case "complete":
      return { ...service, status: "COMPLETED", completedAt: item.createdAt };
    case "pre-check":
    case "post-check": {
      const payload = item.payload as ChecklistPayload;
      const entry: ChecklistEntry = {
        phase: payload.phase,
        items: payload.items,
        homeConditionNote: payload.homeConditionNote ?? null,
        recordedAt: item.createdAt,
        recordedByName: user.name,
      };
      return { ...service, checklists: [...service.checklists, entry] };
    }
    case "hold-request": {
      const payload = item.payload as { reason: string };
      const request: PendingRequest = {
        id: `local-${item.clientActionId}`,
        type: "HOLD",
        reason: payload.reason,
        cancelReason: null,
        requestedById: user.id,
        createdAt: item.createdAt,
      };
      return { ...service, pendingRequests: [...service.pendingRequests, request] };
    }
    case "cancel-request": {
      const payload = item.payload as { cancelReason: string; note?: string };
      const request: PendingRequest = {
        id: `local-${item.clientActionId}`,
        type: "CANCEL",
        reason: payload.note ?? null,
        cancelReason: payload.cancelReason,
        requestedById: user.id,
        createdAt: item.createdAt,
      };
      return { ...service, pendingRequests: [...service.pendingRequests, request] };
    }
  }
}

/**
 * The service as the person left it: the last copy from the server with their waiting actions (oldest first) put on top.
 * The saved copy is never changed. An action that no longer fits – the server's copy already has it, or has moved on –
 * is skipped, so showing it twice is harmless. With nothing to put on top the server's copy is returned as it is.
 */
export function projectService(
  base: ServiceDetail,
  waiting: readonly Pick<OutboxItem, "type" | "payload" | "clientActionId" | "createdAt" | "status">[],
  user: LocalUser,
  now: Date = new Date(),
): ServiceDetail {
  let current = base;
  let changed = false;
  for (const item of waiting) {
    if (item.status !== "pending") continue;
    if (guardAction(current, item, now, { skipStartChecks: true }) !== null) continue;
    current = apply(current, item, user);
    changed = true;
  }
  return changed ? { ...current, allowedActions: localAllowedActions(current, now) } : base;
}

/** A row of a list with the waiting actions' effect on its status (start, resume, complete). */
export function projectListItem(item: ServiceListItem, waiting: readonly Pick<OutboxItem, "type" | "status">[]): ServiceListItem {
  let status = item.status;
  for (const action of waiting) {
    if (action.status !== "pending") continue;
    if (action.type === "start" && status === "ASSIGNED") status = "IN_PROGRESS";
    else if (action.type === "resume" && status === "ON_HOLD") status = "IN_PROGRESS";
    else if (action.type === "complete" && status === "IN_PROGRESS") status = "COMPLETED";
  }
  return status === item.status ? item : { ...item, status };
}

export interface ServiceSync {
  waiting: OutboxItem[];
  failed: OutboxItem[];
}

/** The waiting and failed actions of each service, in creation order. */
export function groupByService(items: readonly OutboxItem[]): Map<string, ServiceSync> {
  const groups = new Map<string, ServiceSync>();
  for (const item of items) {
    const group = groups.get(item.serviceId) ?? { waiting: [], failed: [] };
    (item.status === "failed" ? group.failed : group.waiting).push(item);
    groups.set(item.serviceId, group);
  }
  return groups;
}
