// A pretend S@H server for the sync tests. It behaves the way the real API does for repeated actions (docs/SPEC.md §6):
// the first time it sees a clientActionId it does the action and keeps the answer; every later time it returns that same
// answer without doing anything. Not a test file itself (no ".test" in the name).
import { ApiError, NETWORK_MESSAGE } from "@/api/errors";
import type { ServiceDetail } from "@/types/api";
import type { OutboxType, SendableAction } from "../types";
import { makeService } from "./fixtures";

/** What happens to one send: it works, it works but the answer is lost on the way back, or the API answers with an error. */
export type Step = "ok" | "lost" | ApiError;

export interface Done {
  clientActionId: string;
  serviceId: string;
  type: OutboxType;
}

export const networkError = () => new ApiError("NETWORK", NETWORK_MESSAGE);
export const serverError = () => new ApiError("SERVER_ERROR", "Something went wrong on our side. Please try again.", undefined, 503);
export const refusal = (message = "This service is cancelled, so you can't start it now.") => new ApiError("INVALID_STATUS", message, undefined, 409);
export const signedOut = () => new ApiError("UNAUTHENTICATED", "Please sign in again.", undefined, 401);

export function createFakeApi() {
  const answers = new Map<string, ServiceDetail>();
  const state = {
    /** What the next sends do, one entry each. When it runs out, sends work. */
    plan: [] as Step[],
    /** Every actually-done action (a repeat of the same clientActionId is not done again). */
    done: [] as Done[],
    /** The clientActionId of every send that arrived, in order, repeats included. */
    calls: [] as string[],
    active: 0,
    maxActive: 0,
    /** When set, a send waits for this before it answers. */
    gate: null as Promise<void> | null,
  };

  async function send(action: SendableAction): Promise<ServiceDetail> {
    state.calls.push(action.clientActionId);
    state.active++;
    state.maxActive = Math.max(state.maxActive, state.active);
    try {
      if (state.gate) await state.gate;
      await Promise.resolve();
      const step = state.plan.shift() ?? "ok";
      if (step instanceof ApiError) throw step;
      let answer = answers.get(action.clientActionId);
      if (!answer) {
        state.done.push({ clientActionId: action.clientActionId, serviceId: action.serviceId, type: action.type });
        answer = makeService({ id: action.serviceId, number: state.done.length });
        answers.set(action.clientActionId, answer);
      }
      if (step === "lost") throw networkError();
      return answer;
    } finally {
      state.active--;
    }
  }

  return { send, state };
}

export type FakeApi = ReturnType<typeof createFakeApi>;
