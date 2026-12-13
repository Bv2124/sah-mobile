import type { ReviewInput, ServiceDetail } from "@/types/api";
import { request } from "./client";

/** The client's review of a service. Returns the updated service (with `review` filled in). */
export const createReview = (serviceId: string, input: ReviewInput) =>
  request<ServiceDetail>(`/services/${encodeURIComponent(serviceId)}/review`, { method: "POST", body: input });
