// Shared test data for the offline tests. Not a test file itself (no ".test" in the name).
import type { ChecklistItem, ServiceDetail, ServiceListItem } from "@/types/api";
import type { ChecklistPayload } from "../types";

/** 10:00 on 9 Dec 2026, India time: the visit starts then and ends at 12:00. */
export const START_AT = "2026-12-09T04:30:00.000Z";
export const END_AT = "2026-12-09T06:30:00.000Z";
/** Half an hour before the start: inside the 2-hour window for starting. */
export const NOW = new Date("2026-12-09T04:00:00.000Z");
/** Three hours before the start: too early to start. */
export const EARLY = new Date("2026-12-09T01:30:00.000Z");

export const USER = { id: "user_tech", name: "Demo Technician" };

export function makeService(overrides: Partial<ServiceDetail> = {}): ServiceDetail {
  return {
    id: "svc_1",
    code: "SAH-000001",
    number: 1,
    type: "HOUSEHOLD",
    status: "ASSIGNED",
    region: { id: "reg_1", name: "Chennai" },
    address: "12 Lake View Road",
    lat: 13.08,
    lng: 80.27,
    priority: "MEDIUM",
    careNotes: "Please use the side gate.",
    paymentMode: "PAY_AFTER",
    startAt: START_AT,
    endAt: END_AT,
    overnight: false,
    extensionApproved: false,
    isSample: false,
    amountPaise: 150000,
    createdAt: "2026-12-01T05:00:00.000Z",
    startedAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelReason: null,
    cancelNote: null,
    client: { id: "user_client", name: "Demo Client", phone: "9000000000" },
    primary: { id: USER.id, name: USER.name, phone: "9000000001", assignedAt: "2026-12-02T05:00:00.000Z" },
    coTechs: [],
    checklists: [],
    payment: null,
    review: null,
    pendingRequests: [],
    locationWindow: { open: false, availableFrom: "2026-12-09T02:30:00.000Z" },
    myRole: "PRIMARY",
    allowedActions: ["start", "request-cancel", "request-co-tech"],
    ...overrides,
  };
}

export function makeListItem(overrides: Partial<ServiceListItem> = {}): ServiceListItem {
  return {
    id: "svc_1",
    code: "SAH-000001",
    type: "HOUSEHOLD",
    status: "ASSIGNED",
    startAt: START_AT,
    endAt: END_AT,
    overnight: false,
    isSample: false,
    priority: "MEDIUM",
    address: "12 Lake View Road",
    amountPaise: 150000,
    paymentStatus: null,
    client: { id: "user_client", name: "Demo Client" },
    primary: { id: USER.id, name: USER.name },
    myRole: "PRIMARY",
    ...overrides,
  };
}

export const ITEMS: ChecklistItem[] = [
  { key: "arrived", checked: true },
  { key: "area_safe", checked: true },
];

export const preCheck: ChecklistPayload = { phase: "PRE", items: ITEMS, homeConditionNote: "Tidy" };
export const postCheck: ChecklistPayload = { phase: "POST", items: ITEMS };
