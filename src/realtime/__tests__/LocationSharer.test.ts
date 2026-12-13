import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import type { Fix } from "@/utils/geo";
import { LocationSharer, toSendOutcome, type SendOutcome } from "../LocationSharer";

const fix = (at: number, lat = 12.9716): Fix => ({ lat, lng: 77.5946, accuracy: 8, at });

function setup(outcomes: (SendOutcome | Error)[] = []) {
  const queue = [...outcomes];
  const sent: Fix[] = [];
  const onSent = vi.fn();
  const onEnded = vi.fn();
  const send = vi.fn(async (f: Fix) => {
    sent.push(f);
    const next = queue.shift() ?? { ok: true as const };
    if (next instanceof Error) throw next;
    return next;
  });
  return { sharer: new LocationSharer({ send, onSent, onEnded }), send, sent, onSent, onEnded };
}

describe("LocationSharer", () => {
  it("sends the first position and reports it", async () => {
    const t = setup();
    await t.sharer.offer(fix(1_000));
    expect(t.sent).toEqual([fix(1_000)]);
    expect(t.onSent).toHaveBeenCalledWith(1_000);
  });

  it("holds back positions that aren't worth sending, and sends them when they are", async () => {
    const t = setup();
    await t.sharer.offer(fix(0));
    await t.sharer.offer(fix(10_000)); // same place, 10 s later
    expect(t.send).toHaveBeenCalledTimes(1);
    await t.sharer.offer(fix(10_000, 12.9716 + 0.0006)); // moved ≈ 67 m
    expect(t.send).toHaveBeenCalledTimes(2);
    await t.sharer.offer(fix(40_000, 12.9716 + 0.0006)); // 30 s since the last one
    expect(t.send).toHaveBeenCalledTimes(3);
  });

  it("sends on the timer (force) when they haven't moved", async () => {
    const t = setup();
    await t.sharer.offer(fix(0));
    await t.sharer.offer(fix(12_000), true);
    expect(t.send).toHaveBeenCalledTimes(2);
  });

  it("doesn't start a second send while one is still waiting for its answer", async () => {
    let finish: (o: SendOutcome) => void = () => undefined;
    const send = vi.fn(() => new Promise<SendOutcome>((resolve) => (finish = resolve)));
    const sharer = new LocationSharer({ send, onSent: vi.fn(), onEnded: vi.fn() });
    const first = sharer.offer(fix(0));
    await sharer.offer(fix(60_000)); // would be due, but the first hasn't been answered
    expect(send).toHaveBeenCalledTimes(1);
    finish({ ok: true });
    await first;
    const second = sharer.offer(fix(60_000)); // now it is free to send again
    expect(send).toHaveBeenCalledTimes(2);
    finish({ ok: true });
    await second;
  });

  it("tries again with the next position after a failure that isn't final (no connection, slow answer)", async () => {
    const t = setup([{ ok: false, code: "NETWORK", message: "x" }, new Error("boom")]);
    await t.sharer.offer(fix(0));
    await t.sharer.offer(fix(6_000)); // nothing was sent successfully, so this is still "the first"
    await t.sharer.offer(fix(12_000));
    expect(t.send).toHaveBeenCalledTimes(3);
    expect(t.onSent).toHaveBeenCalledTimes(1);
    expect(t.onEnded).not.toHaveBeenCalled();
  });

  it("waits as long as the server asks after RATE_LIMITED", async () => {
    const t = setup([{ ok: false, code: "RATE_LIMITED", message: "slow down", retryAfterSeconds: 20 }]);
    await t.sharer.offer(fix(0));
    await t.sharer.offer(fix(19_000), true); // inside the 20 s
    expect(t.send).toHaveBeenCalledTimes(1);
    await t.sharer.offer(fix(20_000), true);
    expect(t.send).toHaveBeenCalledTimes(2);
  });

  it.each(["LOCATION_WINDOW_CLOSED", "FORBIDDEN", "NOT_FOUND"])("stops for good when the server says %s", async (code) => {
    const t = setup([{ ok: false, code, message: "That's all, thanks." }]);
    await t.sharer.offer(fix(0));
    expect(t.onEnded).toHaveBeenCalledWith("That's all, thanks.", code);
    await t.sharer.offer(fix(60_000), true);
    expect(t.send).toHaveBeenCalledTimes(1);
  });

  it("sends nothing after stop(), and ignores an answer that arrives after it", async () => {
    let finish: (o: SendOutcome) => void = () => undefined;
    const onSent = vi.fn();
    const send = vi.fn(() => new Promise<SendOutcome>((resolve) => (finish = resolve)));
    const sharer = new LocationSharer({ send, onSent, onEnded: vi.fn() });
    const pending = sharer.offer(fix(0));
    sharer.stop();
    finish({ ok: true });
    await pending;
    expect(onSent).not.toHaveBeenCalled();
    await sharer.offer(fix(60_000), true);
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("toSendOutcome", () => {
  it("keeps the API's code, message and wait time", () => {
    const error = new ApiError("RATE_LIMITED", "Too fast.", undefined, 429, { retryAfterSeconds: 12 });
    expect(toSendOutcome(error)).toEqual({ ok: false, code: "RATE_LIMITED", message: "Too fast.", retryAfterSeconds: 12 });
    expect(toSendOutcome(new ApiError("FORBIDDEN", "No."))).toEqual({ ok: false, code: "FORBIDDEN", message: "No." });
  });
  it("calls anything else a network problem", () => {
    expect(toSendOutcome(new Error("x"))).toMatchObject({ ok: false, code: "NETWORK" });
    expect(toSendOutcome("weird")).toMatchObject({ ok: false, code: "NETWORK" });
  });
});
