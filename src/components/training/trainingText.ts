// Plain-words text for the training and promotion screens. No react-native imports, so vitest can test them in node.
import type { PromotionStatus, TrainingAssignmentItem, TrainingStatus } from "@/types/api";
import { formatDateTime, formatDay } from "@/utils/time";

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

/** 45 → "45 minutes", 60 → "1 hour", 90 → "1 hour 30 minutes". */
export function durationText(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return plural(rest, "minute");
  return rest === 0 ? plural(hours, "hour") : `${plural(hours, "hour")} ${plural(rest, "minute")}`;
}

export const TRAINING_STATUS_LABELS: Record<TrainingStatus, string> = {
  SCHEDULED: "Scheduled",
  COMPLETED: "Completed",
};

/** When a training is (or was): "Tue 9 Dec, 14:00" for the schedule, "Completed Tue 2 Dec" for the history. */
export function trainingWhen(item: Pick<TrainingAssignmentItem, "status" | "scheduledFor" | "completedAt">): string {
  if (item.status === "COMPLETED") return `Completed ${formatDay(item.completedAt ?? item.scheduledFor)}`;
  return formatDateTime(item.scheduledFor);
}

/** The line a screen reader says for one training card. */
export function trainingSpoken(item: TrainingAssignmentItem): string {
  return [item.title, TRAINING_STATUS_LABELS[item.status], trainingWhen(item), durationText(item.durationMinutes)].join(", ");
}

export interface PromotionSummary {
  /** e.g. "Trainings 1 of 4 · Co-technician services 0 of 3" */
  counts: string;
  /** One line that says what is still needed, or that nothing is. */
  note: string;
}

export function promotionSummary(status: PromotionStatus): PromotionSummary {
  return {
    counts: `Trainings ${status.trainingsCompleted} of ${status.trainingsTotal} · Co-technician services ${status.coTechCompleted} of ${status.coTechNeeded}`,
    note: status.eligible
      ? "You've met both requirements for becoming a technician."
      : `To become a technician, finish all your trainings and at least ${status.coTechNeeded} services as a co-technician.`,
  };
}

/** How far along one requirement is, from 0 to 1. Nothing to do (0 of 0) counts as not started, never as done. */
export function progressFraction(done: number, total: number): number {
  if (!(total > 0)) return 0;
  return Math.min(1, Math.max(0, done / total));
}
