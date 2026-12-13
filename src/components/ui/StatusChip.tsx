import { STATUS_LABELS } from "@/constants/labels";
import type { ServiceStatus } from "@/types/api";
import { Badge, type BadgeTone } from "./Badge";

const tones: Record<ServiceStatus, BadgeTone> = {
  UNASSIGNED: "warning",
  ASSIGNED: "info",
  IN_PROGRESS: "success",
  ON_HOLD: "warning",
  COMPLETED: "success",
  CANCELLED: "danger",
};

/** The service status as a word plus a colour (never colour alone). */
export function StatusChip({ status }: { status: ServiceStatus }) {
  return <Badge label={STATUS_LABELS[status]} tone={tones[status]} />;
}
