import { describe, expect, it } from "vitest";
import type { ChatMessage } from "@/types/api";
import { CHAT_MAX, COUNTER_FROM, bubbleLabel, bubbleTime, canSend, counterText, dayDivider, roleLabel } from "../chatText";
import { newPending, type ThreadItem } from "../threadModel";

// 14:05 on Wed 9 Dec 2026 in India (08:35 UTC)
const NOW = new Date("2026-12-09T08:35:00.000Z");

const message = (over: Partial<ChatMessage> = {}): ChatMessage => ({
  id: "m1",
  serviceId: "svc1",
  senderId: "tech1",
  senderName: "Demo Technician",
  senderRole: "TECHNICIAN",
  body: "On my way",
  clientMessageId: null,
  createdAt: "2026-12-09T08:30:00.000Z",
  ...over,
});

describe("roleLabel", () => {
  it("says who someone is in plain words, with staff together", () => {
    expect([roleLabel("CLIENT"), roleLabel("TECHNICIAN"), roleLabel("TRAINEE"), roleLabel("COORDINATOR"), roleLabel("ADMIN")]).toEqual([
      "Client",
      "Technician",
      "Trainee",
      "S@H staff",
      "S@H staff",
    ]);
  });
});

describe("bubbleTime", () => {
  it("shows the time for today and the day too for earlier ones, in India time", () => {
    expect(bubbleTime("2026-12-09T08:30:00.000Z", NOW)).toBe("14:00");
    expect(bubbleTime("2026-12-08T08:30:00.000Z", NOW)).toBe("Tue 8 Dec, 14:00");
  });

  it("goes by the date in India, not UTC (23:30 UTC on the 8th is already the 9th, 05:00, in India)", () => {
    expect(bubbleTime("2026-12-08T23:30:00.000Z", NOW)).toBe("05:00");
  });
});

describe("counterText", () => {
  it("appears only when a message gets long", () => {
    expect(counterText(0)).toBeNull();
    expect(counterText(COUNTER_FROM - 1)).toBeNull();
    expect(counterText(COUNTER_FROM)).toBe("900 of 1000");
    expect(counterText(CHAT_MAX)).toBe("1000 of 1000");
  });
});

describe("canSend", () => {
  it("needs some text that is not only spaces, and at most 1000 characters", () => {
    expect(canSend("")).toBe(false);
    expect(canSend("   \n ")).toBe(false);
    expect(canSend("Hi")).toBe(true);
    expect(canSend("x".repeat(CHAT_MAX))).toBe(true);
    expect(canSend("x".repeat(CHAT_MAX + 1))).toBe(false);
  });
});

describe("bubbleLabel (what a screen reader says)", () => {
  const item = (m: ChatMessage): ThreadItem => ({ kind: "message", key: m.id, message: m });

  it("says who, what and when for someone else's message", () => {
    expect(bubbleLabel(item(message()), "client1", NOW)).toBe("Demo Technician, Technician: On my way. 14:00.");
  });

  it("says 'You' for the person's own messages", () => {
    expect(bubbleLabel(item(message({ senderId: "client1" })), "client1", NOW)).toBe("You: On my way. 14:00.");
  });

  it("says whether a waiting message is still sending or was not sent, and why", () => {
    const sending: ThreadItem = { kind: "pending", key: "p", pending: newPending("cm1", "Hello", NOW) };
    expect(bubbleLabel(sending, "client1", NOW)).toBe("You: Hello. Sending.");
    const failed: ThreadItem = { kind: "pending", key: "p", pending: { ...newPending("cm1", "Hello", NOW), state: "failed", error: "You're not connected right now." } };
    expect(bubbleLabel(failed, "client1", NOW)).toBe("You: Hello. Not sent. You're not connected right now.");
  });
});

describe("dayDivider", () => {
  it("heads the first message of each day: Today, Yesterday, or the date", () => {
    expect(dayDivider("2026-12-09T08:30:00.000Z", null, NOW)).toBe("Today");
    expect(dayDivider("2026-12-08T08:30:00.000Z", null, NOW)).toBe("Yesterday");
    expect(dayDivider("2026-12-01T08:30:00.000Z", null, NOW)).toBe("Tue 1 Dec");
  });

  it("is nothing when the message before it is from the same day (in India)", () => {
    expect(dayDivider("2026-12-09T08:30:00.000Z", "2026-12-09T03:00:00.000Z", NOW)).toBeNull();
  });

  it("starts a new heading when the day changes in India, even if UTC says the same day", () => {
    // 18:29 UTC = 23:59 on the 9th in India; 18:31 UTC = 00:01 on the 10th in India
    expect(dayDivider("2026-12-09T18:31:00.000Z", "2026-12-09T18:29:00.000Z", NOW)).not.toBeNull();
  });
});
