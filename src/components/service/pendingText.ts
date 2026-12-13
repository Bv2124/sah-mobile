// The plain-words lines for requests that are waiting for an answer. Pure: no react-native, so it is unit-tested in node.
import type { PendingRequest } from "@/types/api";

/** A /meta reason label without its "(note required)" hint, so it reads well inside a sentence. */
export function plainReasonLabel(label: string): string {
  return label.replace(/\s*\(note required\)\s*$/i, "").trim();
}

/**
 * One line for a request that is still waiting. `viewerIsLead` is true for the technician who raised it ("You asked…");
 * anyone else watching the service (a co-technician, staff) is told who asked instead of being told "You".
 * `cancelReasonLabel` is the /meta label of the request's cancel reason ("" while /meta is loading or when there is none).
 */
export function waitingMessage(request: Pick<PendingRequest, "type" | "reason">, viewerIsLead: boolean, cancelReasonLabel: string): string {
  switch (request.type) {
    case "HOLD": {
      const asked = viewerIsLead ? "You asked" : "The technician asked";
      const reason = request.reason ? ` Reason: ${request.reason}` : "";
      return `${asked} to pause this service. Waiting for the client to answer.${reason}`;
    }
    case "CANCEL": {
      const label = plainReasonLabel(cancelReasonLabel);
      return `A request to cancel this service is waiting for a coordinator.${label ? ` Reason: ${label}.` : ""}`;
    }
    case "CO_TECH":
      return "A request for a co-technician is waiting for a coordinator.";
  }
}
