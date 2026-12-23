// "Did my booking go through?" After a booking request got no answer (a slow network, a dropped connection) the service
// may or may not exist. Before offering to book again – which could make a second service – the client's newest services
// are read and compared with what was just booked. Pure TypeScript with the two reads passed in, so it is tested in node.
import { fromZonedTime } from "date-fns-tz";
import type { CreateServiceInput, ServiceDetail, ServiceListItem } from "@/types/api";
import { APP_TIMEZONE } from "@/utils/time";

/** How many of the client's newest services are looked at. A booking made a moment ago is among the first few. */
export const CHECK_LIMIT = 10;

/** A service made this long before the attempt, or later, counts as "just made". Generous, because the phone's clock and the server's can differ. */
export const JUST_CREATED_SLACK_MS = 2 * 60_000;

type Slot = Pick<CreateServiceInput, "serviceDate" | "startTime" | "endTime">;

/** The booked start and end as UTC instants, the way the API reads them: wall-clock times in Asia/Kolkata, the end on the next day when it is not after the start. */
export function bookedInstants({ serviceDate, startTime, endTime }: Slot): { startAt: number; endAt: number } {
  const startAt = fromZonedTime(`${serviceDate}T${startTime}:00`, APP_TIMEZONE).getTime();
  let endAt = fromZonedTime(`${serviceDate}T${endTime}:00`, APP_TIMEZONE).getTime();
  if (endAt <= startAt) endAt += 24 * 3600_000;
  return { startAt, endAt };
}

const sameAddress = (a: string, b: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();

/** The listed services that have the booked start, end and address. */
export function sameBooking(items: readonly ServiceListItem[], input: Slot & Pick<CreateServiceInput, "address">): ServiceListItem[] {
  const { startAt, endAt } = bookedInstants(input);
  return items.filter(
    (item) => Date.parse(item.startAt) === startAt && Date.parse(item.endAt) === endAt && item.status !== "CANCELLED" && sameAddress(item.address, input.address),
  );
}

/** Was a service created from this attempt? Its creation time must not be long before the attempt started. */
export function createdDuringAttempt(createdAtIso: string, attemptStartedAt: number, now: number): boolean {
  const created = Date.parse(createdAtIso);
  return Number.isFinite(created) && created >= attemptStartedAt - JUST_CREATED_SLACK_MS && created <= now + JUST_CREATED_SLACK_MS;
}

export type BookingCheck =
  /** The booking exists: open it instead of booking again. */
  | { kind: "found"; service: ServiceDetail }
  /** It was not created: booking again is safe. */
  | { kind: "not-found" }
  /** The check itself couldn't be done (still no connection): don't offer a second booking yet. */
  | { kind: "unknown" };

export interface BookingCheckDeps {
  /** The client's newest services, newest first. */
  listLatest(limit: number): Promise<{ items: ServiceListItem[] }>;
  getService(id: string): Promise<ServiceDetail>;
  now(): number;
}

export async function checkWhetherBooked(
  deps: BookingCheckDeps,
  input: Slot & Pick<CreateServiceInput, "address">,
  attemptStartedAt: number,
): Promise<BookingCheck> {
  try {
    const { items } = await deps.listLatest(CHECK_LIMIT);
    for (const candidate of sameBooking(items, input)) {
      const service = await deps.getService(candidate.id);
      if (createdDuringAttempt(service.createdAt, attemptStartedAt, deps.now())) return { kind: "found", service };
    }
    return { kind: "not-found" };
  } catch {
    return { kind: "unknown" };
  }
}
