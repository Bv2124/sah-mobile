// Pure month-calendar logic for the availability screen: the grid of days, and what each day means for the person.
// Days are "YYYY-MM-DD" in India time; nothing here reads the phone's clock or time zone except `todayYmd`.
import { formatInTimeZone } from "date-fns-tz";
import type { TimeOffItem } from "@/types/api";
import { WEEKDAY_NAMES, type WeekRow } from "./availability";
import { APP_TIMEZONE } from "./time";

export const todayYmd = (now: Date = new Date()): string => formatInTimeZone(now, APP_TIMEZONE, "yyyy-MM-dd");

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
export const monthTitle = (year: number, month: number): string => `${MONTH_NAMES[month]} ${year}`;

/** The month before (-1) or after (+1), as { year, month } with month 0–11. */
export function shiftMonth(year: number, month: number, by: number): { year: number; month: number } {
  const d = new Date(Date.UTC(year, month + by, 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
}

const pad = (n: number) => String(n).padStart(2, "0");
export const ymdOf = (year: number, month: number, day: number): string => `${year}-${pad(month + 1)}-${pad(day)}`;

/** Which weekday a day is: 0 = Sunday … 6 = Saturday (the API's numbering). */
export function weekdayOf(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** The month as weeks of seven cells, Monday first. A cell before the 1st or after the last day is null. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const leading = (weekdayOf(ymdOf(year, month, 1)) + 6) % 7; // Monday = 0
  const cells: (string | null)[] = [
    ...Array<null>(leading).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => ymdOf(year, month, i + 1)),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export type DayKind = "past" | "holiday" | "timeOff" | "partTimeOff" | "off" | "working" | "open";

export interface DayInfo {
  kind: DayKind;
  /** One letter for the cell, so a day is never shown by colour alone. Empty for a past day. */
  mark: string;
  /** In words: "Working 09:00–18:00", "Holiday: Diwali", "Day off"… */
  text: string;
}

export interface CalendarContext {
  today: string;
  /** The usual week; null when none is saved (free any time). */
  week: readonly WeekRow[] | null;
  timeOff: readonly Pick<TimeOffItem, "startAt" | "endAt">[];
  /** Holidays by day. */
  holidays: ReadonlyMap<string, string>;
}

const dayStart = (ymd: string) => new Date(`${ymd}T00:00:00+05:30`).getTime();
const NEXT_DAY_MS = 86_400_000;

/** What a day means for this person. A past day is just "past": nothing can be given or changed on it. */
export function dayInfo(ymd: string, context: CalendarContext): DayInfo {
  if (ymd < context.today) return { kind: "past", mark: "", text: "Past" };

  const holiday = context.holidays.get(ymd);
  if (holiday) return { kind: "holiday", mark: "H", text: `Holiday: ${holiday}` };

  const start = dayStart(ymd);
  const end = start + NEXT_DAY_MS;
  const touching = context.timeOff.filter((t) => new Date(t.startAt).getTime() < end && new Date(t.endAt).getTime() > start);
  if (touching.length > 0) {
    const whole = touching.some((t) => new Date(t.startAt).getTime() <= start && new Date(t.endAt).getTime() >= end);
    return whole ? { kind: "timeOff", mark: "T", text: "Time off all day" } : { kind: "partTimeOff", mark: "t", text: "Time off for part of the day" };
  }

  if (context.week) {
    const row = context.week.find((r) => r.weekday === weekdayOf(ymd));
    if (!row || !row.working) return { kind: "off", mark: "O", text: `Day off (${WEEKDAY_NAMES[weekdayOf(ymd)]})` };
    return { kind: "working", mark: "W", text: `Working ${row.startTime}–${row.endTime}` };
  }
  return { kind: "open", mark: "", text: "Free any time (no hours set)" };
}

/** What the marks mean, for the legend. */
export const LEGEND: readonly { mark: string; text: string }[] = [
  { mark: "W", text: "Working" },
  { mark: "O", text: "Day off" },
  { mark: "T", text: "Time off" },
  { mark: "t", text: "Part-day time off" },
  { mark: "H", text: "Holiday" },
];
