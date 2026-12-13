import type { PromotionStatus, TrainingPage, TrainingStatus } from "@/types/api";
import { request } from "./client";

/** The signed-in trainee's (or technician's) own training. `SCHEDULED` is soonest first; `COMPLETED` is newest first. */
export function listMyTraining(params: { status: TrainingStatus; cursor?: string }) {
  const query = new URLSearchParams({ status: params.status });
  if (params.cursor) query.set("cursor", params.cursor);
  return request<TrainingPage>(`/training/me?${query.toString()}`);
}

/** Where the trainee stands on the promotion rule. Trainees only. */
export const getPromotionStatus = () => request<PromotionStatus>("/users/me/promotion-status");
