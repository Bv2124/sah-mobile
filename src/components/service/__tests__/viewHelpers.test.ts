import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/errors";
import {
  CO_TECH_SERVICES_TITLE,
  SAMPLE_SERVICES_TITLE,
  groupByDay,
  isNotFound,
  ratingText,
  splitByMyRole,
  traineeServiceRows,
} from "../viewHelpers";

describe("splitByMyRole (the trainee's two lists)", () => {
  const item = (id: string, myRole: string | null) => ({ id, myRole });

  it("puts sample services they lead and co-technician services in their own sections, keeping the order", () => {
    const a = item("a", "PRIMARY");
    const b = item("b", "CO_TECH");
    const c = item("c", "PRIMARY");
    const d = item("d", "CO_TECH");
    expect(splitByMyRole([a, b, c, d])).toEqual([
      { title: SAMPLE_SERVICES_TITLE, data: [a, c] },
      { title: CO_TECH_SERVICES_TITLE, data: [b, d] },
    ]);
  });

  it("always returns both sections, even when empty, so the screen can say what is missing", () => {
    expect(splitByMyRole([])).toEqual([
      { title: "Sample services", data: [] },
      { title: "Co-technician services", data: [] },
    ]);
  });

  it("leaves out anything that is neither (the API never sends those to a trainee)", () => {
    const sections = splitByMyRole([item("x", "CLIENT"), item("y", null), item("z", "STAFF")]);
    expect(sections.flatMap((s) => s.data)).toEqual([]);
  });
});

describe("traineeServiceRows", () => {
  const item = (id: string, myRole: string | null) => ({ id, myRole });
  const shape = (rows: ReturnType<typeof traineeServiceRows<{ id: string; myRole: string | null }>>) =>
    rows.map((r) => (r.kind === "item" ? `item:${r.item.id}` : r.kind === "header" ? `header:${r.title}` : `empty:${r.message}`));

  it("lists a heading per section with its services under it", () => {
    const rows = traineeServiceRows([item("a", "PRIMARY"), item("b", "CO_TECH"), item("c", "CO_TECH")], "upcoming", true);
    expect(shape(rows)).toEqual(["header:Sample services", "item:a", "header:Co-technician services", "item:b", "item:c"]);
  });

  it("says plainly when a section has none, once everything is loaded", () => {
    expect(shape(traineeServiceRows([item("b", "CO_TECH")], "upcoming", true))).toEqual([
      "header:Sample services",
      "empty:No sample services coming up. When a coordinator gives you one, it appears here.",
      "header:Co-technician services",
      "item:b",
    ]);
    expect(shape(traineeServiceRows([], "past", true))).toEqual([
      "header:Sample services",
      "empty:No past sample services.",
      "header:Co-technician services",
      "empty:No past co-technician services.",
    ]);
  });

  it("doesn't claim a section is empty while more pages may still hold its services", () => {
    expect(shape(traineeServiceRows([item("b", "CO_TECH")], "upcoming", false))).toEqual([
      "header:Sample services",
      "header:Co-technician services",
      "item:b",
    ]);
  });

  it("gives every row its own key", () => {
    const rows = traineeServiceRows([item("a", "PRIMARY")], "upcoming", true);
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  });
});

const service = (id: string, startAt: string) => ({ id, startAt });

describe("groupByDay (Asia/Kolkata days)", () => {
  // 10:30 on Wed 9 Dec 2026 in Kolkata
  const now = new Date("2026-12-09T05:00:00.000Z");

  it("returns no sections for an empty list", () => {
    expect(groupByDay([], now)).toEqual([]);
  });

  it("puts services that start on the same day under one heading, keeping their order", () => {
    const a = service("a", "2026-12-09T08:30:00.000Z"); // 14:00 on 9 Dec
    const b = service("b", "2026-12-09T11:30:00.000Z"); // 17:00 on 9 Dec
    expect(groupByDay([a, b], now)).toEqual([{ title: "Today, Wed 9 Dec", data: [a, b] }]);
  });

  it("starts a new heading for each day and names today and tomorrow", () => {
    const today = service("today", "2026-12-09T08:30:00.000Z");
    const tomorrow = service("tomorrow", "2026-12-10T08:30:00.000Z");
    const later = service("later", "2026-12-11T08:30:00.000Z");
    expect(groupByDay([today, tomorrow, later], now).map((s) => s.title)).toEqual([
      "Today, Wed 9 Dec",
      "Tomorrow, Thu 10 Dec",
      "Fri 11 Dec",
    ]);
  });

  it("uses the Kolkata day, not the UTC day, near midnight", () => {
    // 18:30 UTC on 9 Dec is 00:00 on 10 Dec in Kolkata; 18:29 UTC is still 9 Dec
    const lateNight = service("late", "2026-12-09T18:29:00.000Z");
    const afterMidnight = service("after", "2026-12-09T18:30:00.000Z");
    const sections = groupByDay([lateNight, afterMidnight], now);
    expect(sections.map((s) => s.title)).toEqual(["Today, Wed 9 Dec", "Tomorrow, Thu 10 Dec"]);
    expect(sections.map((s) => s.data.map((i) => i.id))).toEqual([["late"], ["after"]]);
  });

  it("keeps a day together even when its services are not next to each other", () => {
    const first = service("first", "2026-12-09T08:30:00.000Z");
    const next = service("next", "2026-12-10T08:30:00.000Z");
    const second = service("second", "2026-12-09T11:30:00.000Z");
    const sections = groupByDay([first, next, second], now);
    expect(sections.map((s) => s.data.map((i) => i.id))).toEqual([["first", "second"], ["next"]]);
  });

  it("does not change the list it is given", () => {
    const items = [service("a", "2026-12-09T08:30:00.000Z")];
    groupByDay(items, now);
    expect(items).toEqual([service("a", "2026-12-09T08:30:00.000Z")]);
  });
});

describe("ratingText", () => {
  it("shows filled and empty stars with the rating in words", () => {
    expect(ratingText(5)).toBe("★★★★★ 5 out of 5");
    expect(ratingText(4)).toBe("★★★★☆ 4 out of 5");
    expect(ratingText(1)).toBe("★☆☆☆☆ 1 out of 5");
  });
  it("keeps odd values inside 0 to 5", () => {
    expect(ratingText(7)).toBe("★★★★★ 5 out of 5");
    expect(ratingText(-2)).toBe("☆☆☆☆☆ 0 out of 5");
    expect(ratingText(3.6)).toBe("★★★★☆ 4 out of 5");
  });
});

describe("isNotFound", () => {
  it("is true only for the API's not-found error", () => {
    expect(isNotFound(new ApiError("NOT_FOUND", "We couldn't find that.", undefined, 404))).toBe(true);
    expect(isNotFound(new ApiError("FORBIDDEN", "Not allowed.", undefined, 403))).toBe(false);
    expect(isNotFound(new Error("NOT_FOUND"))).toBe(false);
    expect(isNotFound(null)).toBe(false);
  });
});
