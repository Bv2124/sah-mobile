import { describe, expect, it, vi } from "vitest";
import { makeService } from "@/offline/__tests__/fixtures";
import type { ServiceListItem } from "@/types/api";
import { bookedInstants, checkWhetherBooked, createdDuringAttempt, sameBooking, type BookingCheckDeps } from "../bookingCheck";

const slot = { serviceDate: "2026-12-09", startTime: "10:00", endTime: "12:00", address: "12 Lake View Road" };
const START_AT = "2026-12-09T04:30:00.000Z"; // 10:00 in Kolkata
const END_AT = "2026-12-09T06:30:00.000Z";

const item = (overrides: Partial<ServiceListItem> = {}): ServiceListItem => ({
  id: "svc_1",
  code: "SAH-000001",
  type: "HOUSEHOLD",
  status: "UNASSIGNED",
  startAt: START_AT,
  endAt: END_AT,
  overnight: false,
  isSample: false,
  priority: "MEDIUM",
  address: "12 Lake View Road",
  amountPaise: 50000,
  paymentStatus: "PENDING",
  client: { id: "c1", name: "Demo Client" },
  primary: null,
  myRole: "CLIENT",
  ...overrides,
});

describe("bookedInstants", () => {
  it("reads the times as Asia/Kolkata whatever the phone's zone is", () => {
    expect(bookedInstants(slot)).toEqual({ startAt: Date.parse(START_AT), endAt: Date.parse(END_AT) });
  });

  it("puts the end on the next day for an overnight visit", () => {
    const { startAt, endAt } = bookedInstants({ serviceDate: "2026-12-09", startTime: "22:00", endTime: "02:00" });
    expect(endAt - startAt).toBe(4 * 3600_000);
  });
});

describe("sameBooking", () => {
  it("matches the same start, end and address, ignoring case and spacing", () => {
    const items = [item({ id: "a", address: "  12  lake view ROAD " }), item({ id: "b", address: "Elsewhere" }), item({ id: "c", startAt: "2026-12-09T05:00:00.000Z" })];
    expect(sameBooking(items, slot).map((i) => i.id)).toEqual(["a"]);
  });

  it("ignores cancelled services", () => {
    expect(sameBooking([item({ status: "CANCELLED" })], slot)).toEqual([]);
  });
});

describe("createdDuringAttempt", () => {
  const started = Date.parse("2026-12-09T03:00:00.000Z");
  it("counts a service made during the attempt, and one made a little before it (clock differences)", () => {
    expect(createdDuringAttempt("2026-12-09T03:00:10.000Z", started, started + 20_000)).toBe(true);
    expect(createdDuringAttempt("2026-12-09T02:59:00.000Z", started, started + 20_000)).toBe(true);
  });

  it("does not count an older service with the same details", () => {
    expect(createdDuringAttempt("2026-12-08T10:00:00.000Z", started, started + 20_000)).toBe(false);
  });

  it("does not count a creation time it can't read", () => {
    expect(createdDuringAttempt("not a date", started, started)).toBe(false);
  });
});

describe("checkWhetherBooked", () => {
  const started = Date.parse("2026-12-09T03:00:00.000Z");
  const deps = (overrides: Partial<BookingCheckDeps> = {}): BookingCheckDeps => ({
    listLatest: async () => ({ items: [item()] }),
    getService: async (id) => makeService({ id, createdAt: "2026-12-09T03:00:20.000Z" }),
    now: () => started + 30_000,
    ...overrides,
  });

  it("finds a booking that was made during the attempt", async () => {
    const result = await checkWhetherBooked(deps(), slot, started);
    expect(result).toMatchObject({ kind: "found", service: { id: "svc_1" } });
  });

  it("says not found when nothing matches, so booking again is safe", async () => {
    expect(await checkWhetherBooked(deps({ listLatest: async () => ({ items: [item({ address: "Elsewhere" })] }) }), slot, started)).toEqual({ kind: "not-found" });
    expect(await checkWhetherBooked(deps({ listLatest: async () => ({ items: [] }) }), slot, started)).toEqual({ kind: "not-found" });
  });

  it("does not mistake an older identical booking for this one", async () => {
    const old = deps({ getService: async (id) => makeService({ id, createdAt: "2026-12-01T03:00:00.000Z" }) });
    expect(await checkWhetherBooked(old, slot, started)).toEqual({ kind: "not-found" });
  });

  it("says unknown when the check itself can't be done, so nobody is offered a second booking", async () => {
    const failing = deps({
      listLatest: vi.fn(async () => {
        throw new Error("no signal");
      }),
    });
    expect(await checkWhetherBooked(failing, slot, started)).toEqual({ kind: "unknown" });
    const failingDetail = deps({
      getService: async () => {
        throw new Error("no signal");
      },
    });
    expect(await checkWhetherBooked(failingDetail, slot, started)).toEqual({ kind: "unknown" });
  });
});
