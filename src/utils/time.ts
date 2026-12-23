// Times from the API are UTC instants; people see them in Asia/Kolkata (mobile/CLAUDE.md), e.g. "Tue 9 Dec, 14:00–16:00".
import { format } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const APP_TIMEZONE = "Asia/Kolkata";

const inZone = (iso: string, pattern: string) => formatInTimeZone(iso, APP_TIMEZONE, pattern);

export const formatDay = (iso: string) => inZone(iso, "EEE d MMM");
export const formatTime = (iso: string) => inZone(iso, "HH:mm");
export const formatDateTime = (iso: string) => inZone(iso, "EEE d MMM, HH:mm");

/** "Tue 9 Dec, 14:00–16:00", or "Tue 9 Dec, 22:00 – Wed 10 Dec, 02:00" when the visit passes midnight. */
export function formatRange(startIso: string, endIso: string): string {
  const sameDay = inZone(startIso, "yyyy-MM-dd") === inZone(endIso, "yyyy-MM-dd");
  return sameDay
    ? `${formatDay(startIso)}, ${formatTime(startIso)}–${formatTime(endIso)}`
    : `${formatDay(startIso)}, ${formatTime(startIso)} – ${formatDay(endIso)}, ${formatTime(endIso)}`;
}

/** The calendar date (YYYY-MM-DD) of an instant in Asia/Kolkata. */
const kolkataDate = (instant: Date | string) => formatInTimeZone(instant, APP_TIMEZONE, "yyyy-MM-dd");

/** True when two instants fall on the same calendar day in Asia/Kolkata. */
export const sameDayInKolkata = (a: Date | string, b: Date | string): boolean => kolkataDate(a) === kolkataDate(b);

/** Adds whole calendar days to a YYYY-MM-DD string (no time zone involved). */
function addDaysToYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The last instant of the day that is `daysFromToday` days from today in Asia/Kolkata, as an ISO UTC time. */
export function endOfDayInKolkata(daysFromToday: number, now: Date = new Date()): string {
  const ymd = addDaysToYmd(kolkataDate(now), daysFromToday);
  return fromZonedTime(`${ymd}T23:59:59.999`, APP_TIMEZONE).toISOString();
}

/** A heading for a day in a list: "Today, Tue 9 Dec", "Tomorrow, Wed 10 Dec" or just "Thu 11 Dec". */
export function dayHeading(iso: string, now: Date = new Date()): string {
  const day = kolkataDate(iso);
  const today = kolkataDate(now);
  if (day === today) return `Today, ${formatDay(iso)}`;
  if (day === addDaysToYmd(today, 1)) return `Tomorrow, ${formatDay(iso)}`;
  return formatDay(iso);
}

// ─── Date and time pickers ───────────────────────────────────────────
// The pickers work in the phone's own clock. A person picks "10:00" and means 10:00 in Asia/Kolkata, so we read the
// picked wall-clock numbers and send them as text ("YYYY-MM-DD", "HH:mm"); the API interprets them in Asia/Kolkata.
const pad = (n: number) => String(n).padStart(2, "0");

export const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toHm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function fromYmdHm(ymd: string, hm = "00:00"): Date {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  const [h, min] = hm.split(":").map(Number) as [number, number];
  return new Date(y, m - 1, d, h, min);
}

/** Today's calendar date (YYYY-MM-DD) in Asia/Kolkata – not the phone's own zone, which may be anywhere. */
export const todayYmd = (now: Date = new Date()): string => kolkataDate(now);

/** Tomorrow's calendar date in Asia/Kolkata. */
export const tomorrowYmd = (now: Date = new Date()): string => addDaysToYmd(kolkataDate(now), 1);

/**
 * The earliest day a date picker should allow: today in Asia/Kolkata, as a Date whose wall-clock numbers are that day
 * (the pickers read and write wall-clock numbers, see above).
 */
export const earliestPickableDay = (now: Date = new Date()): Date => fromYmdHm(todayYmd(now));

/** "Tue 9 Dec 2026" */
export const formatYmd = (ymd: string): string => format(fromYmdHm(ymd), "EEE d MMM yyyy");
