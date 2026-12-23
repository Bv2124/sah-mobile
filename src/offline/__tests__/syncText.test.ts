import { describe, expect, it } from "vitest";
import { signOutWarning, syncLabelFor, syncResultText, syncStatusText } from "../syncText";

describe("syncStatusText", () => {
  it("says everything is synced when nothing waits", () => {
    expect(syncStatusText(0, 0)).toBe("Everything is synced with S@H.");
  });

  it("counts what is waiting, in the singular and the plural", () => {
    expect(syncStatusText(1, 0)).toBe("1 change waiting to sync.");
    expect(syncStatusText(3, 0)).toBe("3 changes waiting to sync.");
  });

  it("tells the person where to deal with changes the API refused", () => {
    expect(syncStatusText(0, 1)).toBe("1 change couldn't sync. Open the service to retry or discard it.");
    expect(syncStatusText(2, 2)).toBe("2 changes waiting to sync. 2 changes couldn't sync. Open the service to retry or discard them.");
  });
});

describe("syncResultText", () => {
  const done = (summary: Partial<{ sent: number; failed: number; waiting: number; stopped: "none" | "offline" | "auth" }>) =>
    ({ kind: "done", summary: { sent: 0, failed: 0, waiting: 0, stopped: "none", ...summary } }) as const;

  it("reassures when there is no connection", () => {
    expect(syncResultText({ kind: "offline" })).toContain("saved on this phone");
  });

  it("says how many were sent", () => {
    expect(syncResultText(done({ sent: 1 }))).toBe("Synced 1 change.");
    expect(syncResultText(done({ sent: 4 }))).toBe("Synced 4 changes.");
    expect(syncResultText(done({}))).toBe("Everything is synced with S@H.");
  });

  it("says when S@H could not be reached, or the person needs to sign in again", () => {
    expect(syncResultText(done({ stopped: "offline", waiting: 2 }))).toContain("Couldn't reach S@H");
    expect(syncResultText(done({ stopped: "auth", waiting: 2 }))).toContain("sign in again");
  });

  it("says when changes were refused or are still waiting", () => {
    expect(syncResultText(done({ failed: 1, sent: 1 }))).toBe("1 change couldn't sync. Open the service to retry or discard it.");
    expect(syncResultText(done({ waiting: 2 }))).toBe("2 changes still waiting. We'll try again shortly.");
  });
});

describe("signOutWarning", () => {
  it("is nothing when nothing would be lost", () => {
    expect(signOutWarning(0, 0)).toBeNull();
  });

  it("warns, counting waiting and failed changes together", () => {
    const one = signOutWarning(1, 0);
    expect(one?.title).toBe("Sign out with unsynced changes?");
    expect(one?.message).toContain("1 change on this phone hasn't reached S@H yet");
    expect(one?.message).toContain("Sync now");
    expect(signOutWarning(2, 1)?.message).toContain("3 changes on this phone haven't reached S@H yet");
  });
});

describe("syncLabelFor", () => {
  it("says nothing for a service with nothing on the phone", () => {
    expect(syncLabelFor(undefined)).toBeNull();
    expect(syncLabelFor({ waiting: [], failed: [] })).toBeNull();
  });

  it("says a change is waiting, and puts a failed one first", () => {
    expect(syncLabelFor({ waiting: [{}], failed: [] })).toBe("Waiting to sync");
    expect(syncLabelFor({ waiting: [{}], failed: [{}] })).toBe("Couldn't sync");
    expect(syncLabelFor({ waiting: [], failed: [{}] })).toBe("Couldn't sync");
  });
});
