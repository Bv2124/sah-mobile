import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AFTER_RECONNECT_KEYS, LIST_REFRESH_MS, createCoalescer, refreshAfterReconnect } from "@/api/refresh";

vi.mock("@/api/queryClient", () => ({ queryClient: { invalidateQueries: vi.fn() } }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createCoalescer", () => {
  it("turns a burst of requests into one refresh per list, after the last request", () => {
    const client = { invalidateQueries: vi.fn() };
    const refresh = createCoalescer(client);
    for (let i = 0; i < 20; i++) {
      refresh.later(["services"], ["payments"]);
      vi.advanceTimersByTime(500);
    }
    expect(client.invalidateQueries).not.toHaveBeenCalled(); // the window keeps moving while events keep coming
    vi.advanceTimersByTime(LIST_REFRESH_MS);
    expect(client.invalidateQueries.mock.calls.map((c) => (c[0] as { queryKey: unknown }).queryKey)).toEqual([["services"], ["payments"]]);
  });

  it("flush runs what is waiting now, once", () => {
    const client = { invalidateQueries: vi.fn() };
    const refresh = createCoalescer(client);
    refresh.later(["services"]);
    refresh.flush();
    vi.advanceTimersByTime(LIST_REFRESH_MS * 2);
    expect(client.invalidateQueries).toHaveBeenCalledTimes(1);
  });

  it("cancel forgets what is waiting", () => {
    const client = { invalidateQueries: vi.fn() };
    const refresh = createCoalescer(client);
    refresh.later(["services"]);
    refresh.cancel();
    vi.advanceTimersByTime(LIST_REFRESH_MS * 2);
    expect(client.invalidateQueries).not.toHaveBeenCalled();
  });
});

describe("refreshAfterReconnect", () => {
  it("refreshes only the named groups, never the whole cache", () => {
    const client = { invalidateQueries: vi.fn() };
    refreshAfterReconnect(client);
    expect(client.invalidateQueries).toHaveBeenCalledTimes(AFTER_RECONNECT_KEYS.length);
    for (const call of client.invalidateQueries.mock.calls) expect((call[0] as { queryKey?: unknown }).queryKey).toBeTruthy();
  });
});

describe("chats after a reconnect", () => {
  it("are marked stale without reloading every page", () => {
    const client = { invalidateQueries: vi.fn() };
    refreshAfterReconnect(client);
    expect(client.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["chat"], refetchType: "none" });
    expect(client.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["services"] });
  });
});
