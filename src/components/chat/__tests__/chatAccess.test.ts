import { describe, expect, it } from "vitest";
import type { ServiceDetail } from "@/types/api";
import { CHAT_BUTTON_LABEL, chatAccess } from "../chatAccess";

const person = { id: "u1", name: "Demo Technician" };
const make = (over: Partial<Pick<ServiceDetail, "status" | "allowedActions" | "primary">>) => ({
  status: "ASSIGNED" as const,
  allowedActions: [] as ServiceDetail["allowedActions"],
  primary: person as ServiceDetail["primary"],
  ...over,
});

describe("chatAccess", () => {
  it("lets people write when the API says chat is allowed", () => {
    expect(chatAccess(make({ allowedActions: ["chat"] }))).toBe("write");
    expect(chatAccess(make({ status: "IN_PROGRESS", allowedActions: ["cancel", "chat", "track"] }))).toBe("write");
  });

  it("offers the history once a service with a technician has ended", () => {
    expect(chatAccess(make({ status: "COMPLETED" }))).toBe("read");
    expect(chatAccess(make({ status: "CANCELLED" }))).toBe("read");
  });

  it("offers nothing when no technician was ever on the service", () => {
    expect(chatAccess(make({ status: "UNASSIGNED", primary: null }))).toBe("none");
    expect(chatAccess(make({ status: "CANCELLED", primary: null }))).toBe("none");
  });

  it("offers nothing on an open service where chat is not allowed (the API decides)", () => {
    expect(chatAccess(make({ status: "ASSIGNED", allowedActions: ["track"] }))).toBe("none");
  });

  it("has a plain label for each state that shows a button", () => {
    expect(CHAT_BUTTON_LABEL.write).toBe("Chat");
    expect(CHAT_BUTTON_LABEL.read).toBe("View chat history");
  });
});
