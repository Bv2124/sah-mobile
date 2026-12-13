import { describe, expect, it } from "vitest";
import type { ChatMessage } from "@/types/api";
import {
  buildThread,
  isRetryable,
  markFailed,
  markSending,
  mergeMessages,
  newPending,
  removePending,
  type PendingBubble,
} from "../threadModel";

const msg = (id: string, createdAt: string, over: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  serviceId: "svc1",
  senderId: "u1",
  senderName: "Demo Client",
  senderRole: "CLIENT",
  body: `body ${id}`,
  clientMessageId: null,
  createdAt,
  ...over,
});

describe("mergeMessages", () => {
  it("puts messages oldest → newest, whatever order the lists come in", () => {
    const merged = mergeMessages([msg("c", "2026-12-09T10:02:00.000Z"), msg("b", "2026-12-09T10:01:00.000Z")], [msg("a", "2026-12-09T10:00:00.000Z")]);
    expect(merged.map((m) => m.id)).toEqual(["a", "b", "c"]);
  });

  it("treats the same id arriving twice (history and a live push) as one message", () => {
    const a = msg("a", "2026-12-09T10:00:00.000Z");
    expect(mergeMessages([a], [a], [{ ...a }])).toHaveLength(1);
  });

  it("keeps a stable order for messages with the same time", () => {
    const t = "2026-12-09T10:00:00.000Z";
    expect(mergeMessages([msg("b", t), msg("a", t)]).map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("is empty for nothing", () => {
    expect(mergeMessages()).toEqual([]);
    expect(mergeMessages([], [])).toEqual([]);
  });
});

describe("buildThread", () => {
  const now = new Date("2026-12-09T10:05:00.000Z");

  it("shows the server's messages first and this phone's unconfirmed ones after them", () => {
    const thread = buildThread([msg("a", "2026-12-09T10:00:00.000Z")], [newPending("cm1", "Hello", now)]);
    expect(thread.map((t) => t.kind)).toEqual(["message", "pending"]);
    expect(thread.map((t) => t.key)).toEqual(["a", "pending-cm1"]);
  });

  it("replaces a waiting message by the server's copy once the server has it (same clientMessageId) – never shows both", () => {
    const confirmed = msg("a", "2026-12-09T10:00:00.000Z", { clientMessageId: "cm1" });
    const thread = buildThread([confirmed], [newPending("cm1", "Hello", now), newPending("cm2", "Another", now)]);
    expect(thread.map((t) => t.key)).toEqual(["a", "pending-cm2"]);
  });

  it("keeps the order messages were written in", () => {
    const thread = buildThread([], [newPending("cm1", "one", now), newPending("cm2", "two", now)]);
    expect(thread.map((t) => (t.kind === "pending" ? t.pending.body : ""))).toEqual(["one", "two"]);
  });
});

describe("waiting messages", () => {
  const now = new Date("2026-12-09T10:05:00.000Z");
  const start = (): PendingBubble[] => [newPending("cm1", "Hello", now), newPending("cm2", "Again", now)];

  it("starts as 'sending', retryable, with the time it was written", () => {
    expect(newPending("cm1", "Hello", now)).toEqual({
      clientMessageId: "cm1",
      body: "Hello",
      state: "sending",
      error: null,
      retryable: true,
      createdAt: "2026-12-09T10:05:00.000Z",
    });
  });

  it("marks only that message as failed, with the reason", () => {
    const list = markFailed(start(), "cm1", "You're not connected right now.", true);
    expect(list.map((p) => [p.clientMessageId, p.state, p.error, p.retryable])).toEqual([
      ["cm1", "failed", "You're not connected right now.", true],
      ["cm2", "sending", null, true],
    ]);
  });

  it("goes back to 'sending' on retry, and clears the old reason", () => {
    const failed = markFailed(start(), "cm1", "Too slow", true);
    const again = markSending(failed, "cm1");
    expect(again[0]).toMatchObject({ state: "sending", error: null });
  });

  it("removes one message", () => {
    expect(removePending(start(), "cm1").map((p) => p.clientMessageId)).toEqual(["cm2"]);
  });

  it("does not change the list it was given", () => {
    const list = start();
    markFailed(list, "cm1", "x", true);
    removePending(list, "cm1");
    expect(list.map((p) => p.state)).toEqual(["sending", "sending"]);
  });
});

describe("isRetryable", () => {
  it("is false when sending again can't help", () => {
    for (const code of ["CHAT_CLOSED", "FORBIDDEN", "NOT_FOUND", "VALIDATION_ERROR", "UNAUTHENTICATED"]) expect(isRetryable(code), code).toBe(false);
  });

  it("is true for a bad connection, a slow answer or a busy moment", () => {
    for (const code of ["NETWORK", "RATE_LIMITED", "INTERNAL_ERROR", "UNKNOWN"]) expect(isRetryable(code), code).toBe(true);
  });
});
