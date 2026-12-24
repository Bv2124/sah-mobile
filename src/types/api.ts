// Types matching docs/API.md. Keep in step with the API contract.
export type Role = "ADMIN" | "COORDINATOR" | "TECHNICIAN" | "TRAINEE" | "CLIENT";

export type ServiceStatus =
  | "UNASSIGNED"
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "ON_HOLD"
  | "COMPLETED"
  | "CANCELLED";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  regionId: string | null;
  region: { id: string; name: string } | null;
  /** Present (true) only while they are still on the temporary password staff gave them. */
  mustChangePassword?: boolean;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  password: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

/**
 * The API's error body: { error: { code, message, fields? } }. A few errors carry one extra value:
 * `availableFrom` (LOCATION_WINDOW_CLOSED: when live location opens) and `retryAfterSeconds` (RATE_LIMITED).
 */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
    availableFrom?: string;
    retryAfterSeconds?: number;
  };
}

// ─── Meta (GET /api/meta) ────────────────────────────────────────────
export interface Option {
  value: string;
  label: string;
}

export interface Meta {
  roles: Option[];
  serviceTypes: Option[];
  priorities: Option[];
  paymentModes: Option[];
  serviceStatuses: Option[];
  paymentStatuses: Option[];
  payoutStatuses: Option[];
  requestTypes: Option[];
  cancelReasons: (Option & { noteRequired: boolean })[];
  checklistTemplate: { key: string; label: string }[];
  bookingWindow: {
    start: string;
    end: string;
    minDurationMinutes: number;
    standardMaxDurationMinutes: number;
    minLeadMinutes: number;
  };
  timezone: string;
  regions: { id: string; name: string }[];
}

// ─── Services (M2) ───────────────────────────────────────────────────
export type ServiceType = "HOUSEHOLD" | "MEAL_PREP" | "GARDENING" | "ELDER_CARE" | "OTHER";
export type Priority = "LOW" | "MEDIUM" | "HIGH";
export type PaymentMode = "PAY_BEFORE" | "PAY_AFTER";
export type PaymentStatus = "PENDING" | "PAID" | "REFUND_PENDING" | "REFUNDED";
export type MyRole = "CLIENT" | "PRIMARY" | "CO_TECH" | "STAFF";

export interface ServiceListItem {
  id: string;
  code: string;
  type: ServiceType;
  status: ServiceStatus;
  startAt: string;
  endAt: string;
  overnight: boolean;
  isSample: boolean;
  priority: Priority;
  address: string;
  /** Null for technicians and trainees: only the client and staff see what the client pays. */
  amountPaise: number | null;
  /** Null for technicians and trainees: only the client and staff see the client's payment. */
  paymentStatus: PaymentStatus | null;
  /** True while a pay-before service can't start because it isn't paid. (Optional: older saved copies lack it.) */
  paymentRequiredToStart?: boolean;
  client: { id: string; name: string };
  primary: { id: string; name: string } | null;
  myRole: MyRole | null;
}

export interface ServiceListPage {
  items: ServiceListItem[];
  nextCursor: string | null;
}

export interface ServiceDetail {
  id: string;
  code: string;
  number: number;
  type: ServiceType;
  status: ServiceStatus;
  region: { id: string; name: string };
  address: string;
  lat: number;
  lng: number;
  priority: Priority;
  careNotes: string;
  paymentMode: PaymentMode;
  startAt: string;
  endAt: string;
  overnight: boolean;
  extensionApproved: boolean;
  isSample: boolean;
  /** Null for technicians and trainees: only the client and staff see what the client pays. */
  amountPaise: number | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  cancelNote: string | null;
  /** While ON_HOLD: whether staff put it on hold (then only staff take it off) and what it goes back to. Optional: older saved copies lack it. */
  hold?: { byStaff: boolean; fromStatus: "ASSIGNED" | "IN_PROGRESS" } | null;
  client: { id: string; name: string; phone: string };
  primary: { id: string; name: string; phone: string; assignedAt: string } | null;
  coTechs: { id: string; name: string; phone: string }[];
  /** The pre-work and post-work checks that have been saved (none, one or both). */
  checklists: ChecklistEntry[];
  /** Only for the client and staff – null for technicians and trainees (docs/SPEC.md §11). */
  payment: {
    status: PaymentStatus;
    amountPaise: number;
    method: "RAZORPAY" | "CASH" | null;
    paidAt: string | null;
    /** After a cancellation: the fee (0 = none) and what goes back to the client. Optional: older saved copies lack them. */
    cancellationFeePaise?: number;
    refundAmountPaise?: number | null;
  } | null;
  /** True while a pay-before service can't start because it isn't paid. (Optional: older saved copies lack it.) */
  paymentRequiredToStart?: boolean;
  review: { rating: number; comment: string | null; createdAt: string } | null;
  /** Staff and the person leading the service see all; the client only pause requests; a co-technician none (docs/SPEC.md §6). */
  pendingRequests: PendingRequest[];
  /** Whether the technician's live position may be shown yet (M6). `availableFrom` is 2 hours before the start. */
  locationWindow: { open: boolean; availableFrom: string };
  myRole: MyRole | null;
  /** The buttons this person may use right now. Screens only show what is listed here. */
  allowedActions: ServiceAction[];
}

// ─── Service day, requests and assignment (M3) ────────────────────────
export type ServiceAction =
  | "assign"
  | "unassign"
  | "add-co-tech"
  | "change-times"
  | "start"
  | "pre-check"
  | "post-check"
  | "request-hold"
  | "approve-hold"
  | "decline-hold"
  | "resume"
  // Staff put a service on hold, or take their hold off (portal only – the apps show no button for them).
  | "hold"
  | "release-hold"
  | "complete"
  | "cancel"
  | "request-cancel"
  | "request-co-tech"
  | "review"
  | "pay"
  | "chat"
  | "track";

export type ChecklistPhase = "PRE" | "POST";

export interface ChecklistItem {
  key: string;
  checked: boolean;
  note?: string;
}

export interface ChecklistEntry {
  phase: ChecklistPhase;
  items: ChecklistItem[];
  homeConditionNote: string | null;
  recordedAt: string;
  recordedByName: string;
}

export type RequestType = "HOLD" | "CANCEL" | "CO_TECH";
export type RequestStatus = "PENDING" | "APPROVED" | "DECLINED";

/** A request waiting for an answer, as shown inside a service. */
export interface PendingRequest {
  id: string;
  type: RequestType;
  reason: string | null;
  cancelReason: string | null;
  requestedById: string;
  createdAt: string;
}

/** A request with its service, as listed by GET /api/requests and returned when one is decided. */
export interface ServiceRequestItem {
  id: string;
  type: RequestType;
  status: RequestStatus;
  reason: string | null;
  cancelReason: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  requestedBy: { id: string; name: string };
  decidedBy: { id: string; name: string } | null;
  service: {
    id: string;
    code: string;
    type: ServiceType;
    status: ServiceStatus;
    startAt: string;
    endAt: string;
    client: { id: string; name: string };
  };
}

export interface DecideRequestResult {
  request: ServiceRequestItem;
  service: ServiceDetail;
}

/**
 * Every service-day action may carry a `clientActionId` (uuid). The API treats a repeated id as the same action and
 * returns the stored result (docs/SPEC.md §6). Phase M4 sets it when it queues actions offline.
 */
export interface ActionBase {
  clientActionId?: string;
  /** The phone's clock when the person tapped (ISO time). Only start and complete take it (docs/API.md). */
  occurredAt?: string;
}

export interface SaveChecklistInput extends ActionBase {
  phase: ChecklistPhase;
  items: ChecklistItem[];
  /** Required for the pre-work check (3–500 characters). */
  homeConditionNote?: string;
}

export interface RequestHoldInput extends ActionBase {
  /** 3–300 characters. */
  reason: string;
}

export interface RequestCancelInput extends ActionBase {
  cancelReason: string;
  /** Required when the reason is OTHER. */
  note?: string;
}

export interface RequestCoTechInput extends ActionBase {
  note?: string;
}

export interface DecideRequestInput extends ActionBase {
  note?: string;
}

export interface QuoteInput {
  type: ServiceType;
  serviceDate: string;
  startTime: string;
  endTime: string;
  overnight: boolean;
}

export interface QuoteError {
  field: "startTime" | "endTime" | "overnight";
  code: string;
  message: string;
}

export interface QuoteResult {
  ok: boolean;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  overnight: boolean;
  /** Minutes of the visit outside 06:00–22:00 (0 when the overnight switch is off). Only those cost the overnight price. */
  overnightMinutes?: number;
  amountPaise: number | null;
  errors: QuoteError[];
}

export interface CreateServiceInput extends QuoteInput {
  /** One id per booking attempt, the same on every retry: a repeat gets the saved service back instead of booking twice. */
  clientActionId?: string;
  regionId: string;
  address: string;
  lat: number;
  lng: number;
  priority: Priority;
  careNotes: string;
  paymentMode: PaymentMode;
}

/** GET /payments/:serviceId/cancel-preview: what cancelling now would cost. The app never works the fee out itself. */
export interface CancelPreview {
  /** What cancelling now costs (0 = free). */
  feePaise: number;
  /** What goes back of what was already paid (0 if nothing was paid). */
  refundPaise: number;
  amountPaise: number;
  /** Cancelling is free until this time (ISO), or null once it has passed. */
  freeUntil: string | null;
  /** A plain sentence from the API, shown as it is. */
  message: string;
}

export interface CancelServiceInput {
  cancelReason: string;
  cancelNote?: string;
}

// ─── Reviews, training and promotion (M5) ─────────────────────────────
export interface ReviewInput {
  /** A whole number from 1 to 5. */
  rating: number;
  /** Up to 500 characters; leave it out when empty. */
  comment?: string;
}

export type TrainingStatus = "SCHEDULED" | "COMPLETED";

export interface TrainingAssignmentItem {
  id: string;
  moduleId: string;
  title: string;
  description: string;
  durationMinutes: number;
  scheduledFor: string;
  status: TrainingStatus;
  completedAt: string | null;
}

export interface TrainingPage {
  items: TrainingAssignmentItem[];
  nextCursor: string | null;
}

export interface PromotionStatus {
  eligible: boolean;
  trainingsCompleted: number;
  trainingsTotal: number;
  coTechCompleted: number;
  coTechNeeded: number;
  /** Plain-text list of what is still missing; empty once `eligible`. */
  reasons: string[];
}

// ─── Chat, live location and the socket (M6) ──────────────────────────
export interface ChatMessage {
  id: string;
  serviceId: string;
  senderId: string;
  senderName: string;
  senderRole: Role;
  body: string;
  /** The id this app made up when sending, so a sent message can be matched to its bubble. */
  clientMessageId: string | null;
  createdAt: string;
}

/** One page of a chat: the newest page first, and inside a page oldest → newest. `nextCursor` loads older messages. */
export interface ChatPage {
  items: ChatMessage[];
  nextCursor: string | null;
}

export interface LocationPoint {
  lat: number;
  lng: number;
  /** Metres, or null when the phone can't tell. */
  accuracy: number | null;
  updatedAt: string;
}


// ─── Notifications, payments and payouts (M7) ─────────────────────────
/** One notification. `type` is a dotted name like "service.assigned" – it picks an icon and is never shown. `title` and `body` are plain text to show as they are. */
export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  serviceId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPage {
  items: AppNotification[];
  nextCursor: string | null;
}

export interface UnreadCount {
  count: number;
}

/** What Razorpay Checkout needs to take a payment. `keyId` is the public key; the secret never leaves the server. */
export interface PaymentOrder {
  orderId: string;
  amountPaise: number;
  currency: "INR";
  keyId: string;
  serviceCode: string;
  /** The client's details, to prefill the checkout form. */
  name: string;
  email: string;
  phone: string;
}

/** What Checkout hands back after a payment; the server checks the signature before it believes it. */
export interface PaymentProof {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export type PaymentMethod = "RAZORPAY" | "CASH";

export interface PaymentItem {
  id: string;
  amountPaise: number;
  status: PaymentStatus;
  method: PaymentMethod | null;
  paidAt: string | null;
  refundedAt: string | null;
  /** True when this person could pay it right now (also for a cancelled service's cancellation fee). */
  canPay: boolean;
  /** The cancellation fee in paise (0 = none). While PENDING on a cancelled service, `amountPaise` is this fee. */
  cancellationFeePaise: number;
  /** What goes back to the client after a cancellation (REFUND_PENDING, REFUNDED); null otherwise. */
  refundAmountPaise: number | null;
  service: {
    id: string;
    code: string;
    type: ServiceType;
    status: ServiceStatus;
    paymentMode: PaymentMode;
    startAt: string;
    endAt: string;
    client: { id: string; name: string };
  };
}

export interface PaymentPage {
  items: PaymentItem[];
  nextCursor: string | null;
}

export type PayoutStatus = "PENDING" | "PAID";

export interface PayoutItem {
  id: string;
  amountPaise: number;
  status: PayoutStatus;
  paidAt: string | null;
  createdAt: string;
  /** "Waiting for the client's payment" while the client's payment isn't in yet; null otherwise. */
  statusNote?: string | null;
  technician: { id: string; name: string };
  service: { id: string; code: string; type: ServiceType; status: ServiceStatus; startAt: string; endAt: string };
}

export interface PayoutPage {
  items: PayoutItem[];
  nextCursor: string | null;
}

// ─── Availability (docs/API.md "Scheduling: settings, holidays and availability") ───

/** One day of the usual week. weekday: 0 = Sunday … 6 = Saturday. endTime can be "24:00" (midnight at the end of the day). */
export interface AvailabilityDay {
  weekday: number;
  isOff: boolean;
  startTime: string;
  endTime: string;
}

export interface TimeOffItem {
  id: string;
  startAt: string;
  endAt: string;
  note: string | null;
}

export interface Availability {
  /** False until a week is saved: then the person can be given work at any time. */
  weeklySet: boolean;
  weekly: AvailabilityDay[];
  timeOff: TimeOffItem[];
}

export interface WeeklyInput {
  days: { weekday: number; isOff: boolean; startTime?: string; endTime?: string }[];
}

export interface TimeOffInput {
  startAt: string;
  endAt: string;
  note?: string;
}

export interface HolidayItem {
  id: string;
  /** "YYYY-MM-DD", India time. */
  date: string;
  name: string;
}
