import type {
  ActionBase,
  CancelServiceInput,
  CreateServiceInput,
  QuoteInput,
  QuoteResult,
  RequestCancelInput,
  RequestCoTechInput,
  RequestHoldInput,
  SaveChecklistInput,
  ServiceDetail,
  ServiceListPage,
} from "@/types/api";
import { request } from "./client";

export type ServiceScope = "upcoming" | "past";

const path = (id: string, rest = "") => `/services/${encodeURIComponent(id)}${rest}`;
const post = <T>(url: string, body: unknown = {}) => request<T>(url, { method: "POST", body });

export const quoteService = (input: QuoteInput) => post<QuoteResult>("/services/quote", input);

export const createService = (input: CreateServiceInput) => post<ServiceDetail>("/services", input);

/** `to` (an ISO time) keeps only services that start on or before it – used by the technician's Today list. */
export function listServices(params: { scope: ServiceScope; to?: string; cursor?: string }) {
  const query = new URLSearchParams({ scope: params.scope });
  if (params.to) query.set("to", params.to);
  if (params.cursor) query.set("cursor", params.cursor);
  return request<ServiceListPage>(`/services?${query.toString()}`);
}

/** The newest services first (no scope): used to check whether a booking that got no answer was made. */
export const listLatestServices = (limit: number) => request<ServiceListPage>(`/services?limit=${encodeURIComponent(String(limit))}`);

export const getService = (id: string) => request<ServiceDetail>(path(id));

export const cancelService = (id: string, input: CancelServiceInput) => post<ServiceDetail>(path(id, "/cancel"), input);

// ─── Service day (the technician leading the service) ─────────────────
export const startService = (id: string, input: ActionBase = {}) => post<ServiceDetail>(path(id, "/start"), input);

export const saveChecklist = (id: string, input: SaveChecklistInput) => post<ServiceDetail>(path(id, "/checklists"), input);

export const requestHold = (id: string, input: RequestHoldInput) => post<ServiceDetail>(path(id, "/hold-request"), input);

export const resumeService = (id: string, input: ActionBase = {}) => post<ServiceDetail>(path(id, "/resume"), input);

export const completeService = (id: string, input: ActionBase = {}) => post<ServiceDetail>(path(id, "/complete"), input);

export const requestCancel = (id: string, input: RequestCancelInput) => post<ServiceDetail>(path(id, "/cancel-request"), input);

export const requestCoTech = (id: string, input: RequestCoTechInput = {}) => post<ServiceDetail>(path(id, "/co-tech-request"), input);
