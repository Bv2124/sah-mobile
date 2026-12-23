import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import type { ChatMessage, ChatPage } from "@/types/api";
import { MAX_CATCH_UP_PAGES, catchUpMessages } from "../catchUp";

const msg = (id: string): ChatMessage => ({ id, serviceId: "s1", body: id, createdAt: `2026-12-09T04:00:0${id.length}.000Z` }) as unknown as ChatMessage;
const page = (ids: string[], nextCursor: string | null): ChatPage => ({ items: ids.map(msg), nextCursor });
const refused = () => new ApiError("VALIDATION_ERROR", "Please check the form.", { after: "We couldn't find that message." }, 400);

function deps(over: { first?: ChatPage; after?: (id: string) => Promise<ChatPage> } = {}) {
  return {
    fetchFirst: vi.fn(async () => over.first ?? page([], null)),
    fetchAfter: vi.fn(over.after ?? (async () => page([], null))),
  };
}

describe("catchUpMessages", () => {
  it("fetches only what is after the newest message on screen, not the first page", async () => {
    const d = deps({ after: async () => page(["m4", "m5"], null) });
    const result = await catchUpMessages(d, "m3", new Set(["m1", "m2", "m3"]));
    expect(result).toEqual({ kind: "merge", messages: [msg("m4"), msg("m5")] });
    expect(d.fetchAfter).toHaveBeenCalledWith("m3");
    expect(d.fetchFirst).not.toHaveBeenCalled();
  });

  it("is up to date when nothing is newer", async () => {
    const d = deps();
    expect(await catchUpMessages(d, "m3", new Set(["m3"]))).toEqual({ kind: "merge", messages: [] });
  });

  it("follows the forward cursor until the newest message is reached", async () => {
    const pages: Record<string, ChatPage> = { m3: page(["m4"], "m4"), m4: page(["m5"], "m5"), m5: page(["m6"], null) };
    const d = deps({ after: async (id) => pages[id]! });
    const result = await catchUpMessages(d, "m3", new Set(["m3"]));
    expect(result).toEqual({ kind: "merge", messages: ["m4", "m5", "m6"].map(msg) });
    expect(d.fetchAfter.mock.calls.map((c) => c[0])).toEqual(["m3", "m4", "m5"]);
  });

  it("loads the history again when far too much was missed", async () => {
    let n = 0;
    const d = deps({ after: async () => page([`x${++n}`], `x${n}`) });
    expect(await catchUpMessages(d, "m3", new Set(["m3"]))).toEqual({ kind: "reload" });
    expect(d.fetchAfter).toHaveBeenCalledTimes(MAX_CATCH_UP_PAGES);
  });

  it("uses the first page when nothing is on screen yet", async () => {
    const d = deps({ first: page(["m1", "m2"], null) });
    expect(await catchUpMessages(d, null, new Set())).toEqual({ kind: "merge", messages: [msg("m1"), msg("m2")] });
    expect(d.fetchAfter).not.toHaveBeenCalled();
  });

  it("falls back to the first page when the API doesn't know the message (400 fields.after)", async () => {
    const d = deps({
      first: page(["m2", "m3"], null),
      after: async () => {
        throw refused();
      },
    });
    expect(await catchUpMessages(d, "gone", new Set(["m2"]))).toEqual({ kind: "merge", messages: [msg("m2"), msg("m3")] });
    expect(d.fetchFirst).toHaveBeenCalledTimes(1);
  });

  it("falls back to a full reload when the first page doesn't reach what is known and there is more before it", async () => {
    const d = deps({
      first: page(["m8", "m9"], "m8"),
      after: async () => {
        throw refused();
      },
    });
    expect(await catchUpMessages(d, "gone", new Set(["m1"]))).toEqual({ kind: "reload" });
  });

  it("passes other errors on (the next reconnect tries again)", async () => {
    const d = deps({
      after: async () => {
        throw new ApiError("NETWORK", "Can't reach S@H.");
      },
    });
    await expect(catchUpMessages(d, "m3", new Set(["m3"]))).rejects.toMatchObject({ code: "NETWORK" });
    expect(d.fetchFirst).not.toHaveBeenCalled();
  });
});
