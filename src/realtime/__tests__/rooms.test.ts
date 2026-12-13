import { describe, expect, it } from "vitest";
import { RoomRegistry } from "../rooms";

describe("RoomRegistry", () => {
  it("says to join only for the first screen that opens a service", () => {
    const rooms = new RoomRegistry();
    expect(rooms.acquire("a")).toBe(true);
    expect(rooms.acquire("a")).toBe(false);
    expect(rooms.acquire("b")).toBe(true);
  });

  it("says to leave only when the last screen closes it", () => {
    const rooms = new RoomRegistry();
    rooms.acquire("a");
    rooms.acquire("a");
    expect(rooms.release("a")).toBe(false);
    expect(rooms.release("a")).toBe(true);
  });

  it("ignores closing something that was never opened", () => {
    expect(new RoomRegistry().release("nope")).toBe(false);
  });

  it("lists what is open, for rejoining after a reconnect", () => {
    const rooms = new RoomRegistry();
    rooms.acquire("a");
    rooms.acquire("b");
    rooms.acquire("b");
    rooms.release("a");
    expect(rooms.ids()).toEqual(["b"]);
    rooms.clear();
    expect(rooms.ids()).toEqual([]);
  });
});
