// enqueueAction(): do a service-day action now if there is a connection, or keep it on the phone to send later
// (docs/PROMPTS.md M4 step 4). Pure TypeScript with everything passed in, so it is unit-tested in node.
import { ApiError } from "@/api/errors";
import type { ServiceDetail } from "@/types/api";
import { guardAction, projectService, type LocalUser } from "./localRules";
import type { OutboxRepo } from "./repos";
import { classifyError, type SyncEngine } from "./sync";
import { toStored, type ActionInput, type OutboxItem, type SendableAction } from "./types";

export interface EnqueueDeps {
  online(): boolean;
  /** Sends one action with its clientActionId; resolves with the updated service. */
  send(action: SendableAction): Promise<ServiceDetail>;
  repo: Pick<OutboxRepo, "insert" | "listForUser">;
  engine: Pick<SyncEngine, "noteFailure" | "flush">;
  /** The last copy of the service from the server (what is saved on the phone), if there is one. */
  getBase(serviceId: string): ServiceDetail | undefined;
  /** An action went through straight away: keep the screen and the saved copy in step. */
  onSent(service: ServiceDetail): Promise<void> | void;
  /** The waiting list changed. */
  onChange(): void;
  now(): Date;
  uuid(): string;
}

export type ActionResult = { kind: "sent"; service: ServiceDetail } | { kind: "queued"; item: OutboxItem };

/**
 * Does one service-day action.
 *  - Nothing waiting for this service and a connection: sent now. If the API says no, that error goes straight back to
 *    the screen (nothing is kept). If it can't be reached, or has a temporary problem, the action is kept instead.
 *  - No connection, or something already waiting for this service (order matters): kept, after a small local check that
 *    the action could work, and applied to the service on screen as "Waiting to sync".
 * Every action carries a new clientActionId, so sending it again later can never do it twice.
 */
export async function enqueueAction(deps: EnqueueDeps, user: LocalUser, serviceId: string, action: ActionInput): Promise<ActionResult> {
  const { type, payload } = toStored(action);
  const clientActionId = deps.uuid();
  // When the person tapped, by this phone's clock. Kept as the item's createdAt, and sent as occurredAt on start and complete.
  const occurredAt = deps.now().toISOString();
  const waiting = (await deps.repo.listForUser(user.id)).filter((item) => item.serviceId === serviceId);

  const stuck = waiting.find((item) => item.status === "failed");
  if (stuck) {
    throw new ApiError("SYNC_BLOCKED", "An earlier change on this service couldn't be synced. Please choose Retry or Discard on it first.");
  }

  let failedOnTheWay = false;
  if (waiting.length === 0 && deps.online()) {
    try {
      const service = await deps.send({ clientActionId, serviceId, type, payload, occurredAt });
      await deps.onSent(service);
      return { kind: "sent", service };
    } catch (error) {
      // The API said no (or the sign-in ended): that is the answer. Only "no answer" and trouble on the server are kept.
      if (classifyError(error).kind !== "retry") throw error;
      failedOnTheWay = true;
    }
  }

  // Keeping it: check against the service as the person sees it now (the saved copy plus what is already waiting).
  const base = deps.getBase(serviceId);
  if (base) {
    const seen = projectService(base, waiting, user, deps.now());
    const failure = guardAction(seen, { type, payload }, deps.now());
    if (failure) throw new ApiError(failure.code, failure.message);
  }

  const item = await deps.repo.insert({
    clientActionId,
    userId: user.id,
    serviceId,
    type,
    payload,
    createdAt: occurredAt,
    attempts: failedOnTheWay ? 1 : 0,
  });
  if (failedOnTheWay) deps.engine.noteFailure(item);
  deps.onChange();
  // Order behind what is already waiting: if there is a connection, let the engine send it all in order.
  if (!failedOnTheWay && deps.online()) void deps.engine.flush();
  return { kind: "queued", item };
}
