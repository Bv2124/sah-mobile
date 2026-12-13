import type { DecideRequestInput, DecideRequestResult } from "@/types/api";
import { request } from "./client";

const path = (id: string, action: "approve" | "decline") => `/requests/${encodeURIComponent(id)}/${action}`;

/** The client answers a pause (hold) request. Approving puts the service On hold. */
export const approveRequest = (requestId: string, input: DecideRequestInput = {}) =>
  request<DecideRequestResult>(path(requestId, "approve"), { method: "POST", body: input });

export const declineRequest = (requestId: string, input: DecideRequestInput = {}) =>
  request<DecideRequestResult>(path(requestId, "decline"), { method: "POST", body: input });
