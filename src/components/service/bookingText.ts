// Plain words for parts of the booking screen. Pure TypeScript, tested in node.
import { durationText } from "@/components/training/trainingText";

/**
 * "30 minutes of this visit are at the overnight price", from the quote's `overnightMinutes`. Null when there are none
 * (or the API didn't send the field).
 */
export function overnightMinutesText(minutes: number | undefined): string | null {
  if (minutes === undefined || !Number.isFinite(minutes) || minutes <= 0) return null;
  const total = Math.round(minutes);
  return `${durationText(total)} of this visit ${total === 1 || total === 60 ? "is" : "are"} at the overnight price.`;
}
