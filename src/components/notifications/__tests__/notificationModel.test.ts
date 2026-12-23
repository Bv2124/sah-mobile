import { describe, expect, it } from "vitest";
import type { AppNotification } from "@/types/api";
import {
  bellLabel,
  markAllReadInPages,
  markReadInPages,
  notificationKind,
  notificationLabel,
  prependNotification,
  serviceRoute,
  unreadBadgeText,
  whenText,
  type NotificationPages,
} from "../notificationModel";

const note = (id: string, over: Partial<AppNotification> = {}): AppNotification => ({
  id,
  type: "service.assigned",
  title: "New service assigned",
  body: "SAH-000012 · Elder care",
  serviceId: "s1",
  readAt: null,
  createdAt: "2030-01-01T10:00:00.000Z",
  ...over,
});
const pages = (...groups: AppNotification[][]): NotificationPages => ({
  pages: groups.map((items, i) => ({ items, nextCursor: i < groups.length - 1 ? `c${i}` : null })),
  pageParams: groups.map((_, i) => (i === 0 ? undefined : `c${i - 1}`)),
});

describe("the bell", () => {
  it("shows nothing for none, the number up to 99, then 99+", () => {
    expect([0, -3, NaN].map(unreadBadgeText)).toEqual(["", "", ""]);
    expect([1, 9, 10, 99, 100, 5000].map(unreadBadgeText)).toEqual(["1", "9", "10", "99", "99+", "99+"]);
  });
  it("says the count in words for a screen reader", () => {
    expect(bellLabel(0)).toBe("Notifications");
    expect(bellLabel(3)).toBe("Notifications, 3 unread");
    expect(bellLabel(250)).toBe("Notifications, more than 99 unread");
  });
});

describe("notificationKind", () => {
  it.each([
    ["service.reminder", "reminder"],
    ["service.no_show", "noShow"],
    ["service.assigned", "assignment"],
    ["service.technician_assigned", "assignment"],
    ["service.technician_changed", "assignment"],
    ["service.removed", "assignment"],
    ["service.co_tech_added", "assignment"],
    ["service.created", "progress"],
    ["service.started", "progress"],
    ["service.completed", "progress"],
    ["service.cancelled", "progress"],
    ["request.created", "request"],
    ["request.answered", "request"],
    ["payment.received", "payment"],
    ["payout.paid", "payment"],
    ["review.received", "review"],
    ["training.assigned", "training"],
    ["account.promoted", "account"],
  ])("%s → %s", (type, kind) => {
    expect(notificationKind(type)).toBe(kind);
  });

  it("never fails on a type from a newer server", () => {
    expect(notificationKind("invoice.sent")).toBe("other");
    expect(notificationKind("")).toBe("other");
  });
});

describe("serviceRoute", () => {
  it("opens the service in the person's own part of the app", () => {
    expect(serviceRoute("CLIENT", "s1")).toBe("/client/service/s1");
    expect(serviceRoute("TECHNICIAN", "s1")).toBe("/technician/service/s1");
    expect(serviceRoute("TRAINEE", "s1")).toBe("/trainee/service/s1");
  });
  it("goes nowhere without a service, or for people who don't use the app for services", () => {
    expect(serviceRoute("CLIENT", null)).toBeNull();
    expect(serviceRoute("ADMIN", "s1")).toBeNull();
    expect(serviceRoute("COORDINATOR", "s1")).toBeNull();
    expect(serviceRoute(undefined, "s1")).toBeNull();
  });
  it("keeps an odd id from changing the route", () => {
    expect(serviceRoute("CLIENT", "a/b?c")).toBe("/client/service/a%2Fb%3Fc");
  });
});

describe("whenText", () => {
  const now = new Date("2030-01-01T10:00:00.000Z");
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  it("is relative for the first day", () => {
    expect(whenText(ago(0), now)).toBe("Just now");
    expect(whenText(ago(1), now)).toBe("1 minute ago");
    expect(whenText(ago(59), now)).toBe("59 minutes ago");
    expect(whenText(ago(60), now)).toBe("1 hour ago");
    expect(whenText(ago(23 * 60 + 59), now)).toBe("23 hours ago");
  });
  it("is the day and time in Kolkata after that", () => {
    expect(whenText("2029-12-30T10:00:00.000Z", now)).toBe("Sun 30 Dec, 15:30");
  });
  it("treats a clock that is a little ahead as just now", () => {
    expect(whenText(new Date(now.getTime() + 30_000).toISOString(), now)).toBe("Just now");
  });
});

describe("notificationLabel", () => {
  const now = new Date("2030-01-01T10:05:00.000Z");
  it("starts with 'Unread' for an unread one, and reads title, body and time", () => {
    expect(notificationLabel(note("n1"), now)).toBe("Unread. New service assigned. SAH-000012 · Elder care. 5 minutes ago");
  });
  it("leaves 'Unread' out once it is read", () => {
    expect(notificationLabel(note("n1", { readAt: "2030-01-01T10:01:00.000Z" }), now)).toBe("New service assigned. SAH-000012 · Elder care. 5 minutes ago");
  });
});

describe("prependNotification", () => {
  it("puts a new notification at the top of the first page", () => {
    const next = prependNotification(pages([note("n2")], [note("n1")]), note("n3"));
    expect(next?.pages.map((p) => p.items.map((i) => i.id))).toEqual([["n3", "n2"], ["n1"]]);
    expect(next?.pages[0]?.nextCursor).toBe("c0");
  });
  it("doesn't add one that is already in the list, on any page", () => {
    const data = pages([note("n2")], [note("n1")]);
    expect(prependNotification(data, note("n1"))).toBe(data);
  });
  it("does nothing while the list hasn't been loaded", () => {
    expect(prependNotification(undefined, note("n1"))).toBeUndefined();
    const empty: NotificationPages = { pages: [], pageParams: [] };
    expect(prependNotification(empty, note("n1"))).toBe(empty);
  });
  it("doesn't change the list it was given", () => {
    const data = pages([note("n2")]);
    prependNotification(data, note("n3"));
    expect(data.pages[0]?.items.map((i) => i.id)).toEqual(["n2"]);
  });
});

describe("markReadInPages and markAllReadInPages", () => {
  const readAt = "2030-01-02T00:00:00.000Z";
  it("marks only the one asked for, wherever it is", () => {
    const next = markReadInPages(pages([note("n2")], [note("n1")]), "n1", readAt);
    expect(next?.pages.flatMap((p) => p.items.map((i) => [i.id, i.readAt]))).toEqual([["n2", null], ["n1", readAt]]);
  });
  it("keeps the first read time", () => {
    const first = "2030-01-01T11:00:00.000Z";
    const next = markReadInPages(pages([note("n1", { readAt: first })]), "n1", readAt);
    expect(next?.pages[0]?.items[0]?.readAt).toBe(first);
  });
  it("marks all, keeping the ones already read as they were", () => {
    const first = "2030-01-01T11:00:00.000Z";
    const next = markAllReadInPages(pages([note("n2")], [note("n1", { readAt: first })]), readAt);
    expect(next?.pages.flatMap((p) => p.items.map((i) => i.readAt))).toEqual([readAt, first]);
  });
  it("does nothing while the list hasn't been loaded", () => {
    expect(markReadInPages(undefined, "n1", readAt)).toBeUndefined();
    expect(markAllReadInPages(undefined, readAt)).toBeUndefined();
  });
});
