// Small pure helpers for the technician's screens. No react-native imports, so vitest can test them in node.
import { formatInTimeZone } from "date-fns-tz";
import { isApiError } from "@/api/errors";
import { APP_TIMEZONE, dayHeading } from "@/utils/time";

export interface DaySection<T> {
  /** The day's heading, e.g. "Today, Tue 9 Dec". */
  title: string;
  data: T[];
}

/**
 * Groups services under one heading per calendar day (Asia/Kolkata) they start on. Sections and the services inside
 * them keep the order of the list they came in, which is already soonest first.
 */
export function groupByDay<T extends { startAt: string }>(items: T[], now: Date = new Date()): DaySection<T>[] {
  const sections = new Map<string, DaySection<T>>();
  for (const item of items) {
    const day = formatInTimeZone(item.startAt, APP_TIMEZONE, "yyyy-MM-dd");
    const section = sections.get(day);
    if (section) section.data.push(item);
    else sections.set(day, { title: dayHeading(item.startAt, now), data: [item] });
  }
  return [...sections.values()];
}

export const SAMPLE_SERVICES_TITLE = "Sample services";
export const CO_TECH_SERVICES_TITLE = "Co-technician services";

/**
 * The trainee's list in two parts: sample services they lead (the whole service day) and services where they only
 * help (read-only). Both sections are always returned, so the screen can say what is missing; the order inside each
 * section is the order the list came in.
 */
export function splitByMyRole<T extends { myRole: string | null }>(items: T[]): { title: string; data: T[] }[] {
  return [
    { title: SAMPLE_SERVICES_TITLE, data: items.filter((item) => item.myRole === "PRIMARY") },
    { title: CO_TECH_SERVICES_TITLE, data: items.filter((item) => item.myRole === "CO_TECH") },
  ];
}

export type TraineeRow<T> =
  | { kind: "header"; key: string; title: string }
  | { kind: "empty"; key: string; message: string }
  | { kind: "item"; key: string; item: T };

/**
 * The trainee's list as flat rows for one list component: a heading per section, its services, and a plain line when a
 * section has none. The "none" line only appears once every page is loaded (`complete`), so a section never claims to be
 * empty while a later page might still hold its services.
 */
export function traineeServiceRows<T extends { id: string; myRole: string | null }>(
  items: T[],
  scope: "upcoming" | "past",
  complete: boolean,
): TraineeRow<T>[] {
  const none: Record<string, string> =
    scope === "upcoming"
      ? {
          [SAMPLE_SERVICES_TITLE]: "No sample services coming up. When a coordinator gives you one, it appears here.",
          [CO_TECH_SERVICES_TITLE]: "No co-technician services coming up. When a coordinator adds you to one, it appears here.",
        }
      : { [SAMPLE_SERVICES_TITLE]: "No past sample services.", [CO_TECH_SERVICES_TITLE]: "No past co-technician services." };
  const rows: TraineeRow<T>[] = [];
  for (const section of splitByMyRole(items)) {
    rows.push({ kind: "header", key: `header:${section.title}`, title: section.title });
    if (section.data.length === 0) {
      if (complete) rows.push({ kind: "empty", key: `empty:${section.title}`, message: none[section.title] ?? "" });
      continue;
    }
    for (const item of section.data) rows.push({ kind: "item", key: item.id, item });
  }
  return rows;
}

/** A review rating as stars and words, e.g. "★★★★☆ 4 out of 5". Anything outside 0–5 is kept inside it. */
export function ratingText(rating: number): string {
  const stars = Math.min(5, Math.max(0, Math.round(rating)));
  return `${"★".repeat(stars)}${"☆".repeat(5 - stars)} ${stars} out of 5`;
}

/** True when the API says the service isn't there – removed, or not the signed-in person's. */
export const isNotFound = (error: unknown): boolean => isApiError(error) && error.code === "NOT_FOUND";
