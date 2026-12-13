// Words shown to people for roles and statuses. GET /api/meta serves the same labels;
// these are used where the app needs them before /meta has loaded (e.g. the profile).
import type { Role, ServiceStatus } from "@/types/api";

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrator",
  COORDINATOR: "Coordinator",
  TECHNICIAN: "Technician",
  TRAINEE: "Trainee",
  CLIENT: "Client",
};

export const STATUS_LABELS: Record<ServiceStatus, string> = {
  UNASSIGNED: "Unassigned",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In progress",
  ON_HOLD: "On hold",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};
