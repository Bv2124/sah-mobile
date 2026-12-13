import { describe, expect, it } from "vitest";
import type { PromotionStatus, TrainingAssignmentItem } from "@/types/api";
import { durationText, progressFraction, promotionSummary, trainingSpoken, trainingWhen } from "../trainingText";

describe("durationText", () => {
  it("says minutes, hours, or both, with the right plural", () => {
    expect(durationText(1)).toBe("1 minute");
    expect(durationText(45)).toBe("45 minutes");
    expect(durationText(60)).toBe("1 hour");
    expect(durationText(90)).toBe("1 hour 30 minutes");
    expect(durationText(121)).toBe("2 hours 1 minute");
    expect(durationText(180)).toBe("3 hours");
  });

  it("copes with odd input without printing nonsense", () => {
    expect(durationText(0)).toBe("0 minutes");
    expect(durationText(-5)).toBe("0 minutes");
  });
});

const scheduled: TrainingAssignmentItem = {
  id: "ta1",
  moduleId: "m1",
  title: "Safe lifting and moving",
  description: "How to help someone move without hurting them or yourself.",
  durationMinutes: 90,
  scheduledFor: "2026-12-09T08:30:00.000Z", // 14:00 in Kolkata
  status: "SCHEDULED",
  completedAt: null,
};
const completed: TrainingAssignmentItem = {
  ...scheduled,
  id: "ta2",
  status: "COMPLETED",
  scheduledFor: "2026-12-02T08:30:00.000Z",
  completedAt: "2026-12-02T10:00:00.000Z",
};

describe("trainingWhen", () => {
  it("shows the date and time (Asia/Kolkata) for a scheduled training", () => {
    expect(trainingWhen(scheduled)).toBe("Wed 9 Dec, 14:00");
  });

  it("shows the day it was completed for a finished one", () => {
    expect(trainingWhen(completed)).toBe("Completed Wed 2 Dec");
  });

  it("falls back to the scheduled day if a finished training has no completion time", () => {
    expect(trainingWhen({ ...completed, completedAt: null })).toBe("Completed Wed 2 Dec");
  });

  it("uses the Kolkata day, not the UTC day", () => {
    // 20:00 UTC on 9 Dec is 01:30 on 10 Dec in Kolkata
    expect(trainingWhen({ ...completed, completedAt: "2026-12-09T20:00:00.000Z" })).toBe("Completed Thu 10 Dec");
  });
});

describe("trainingSpoken", () => {
  it("carries everything the card shows, in words", () => {
    expect(trainingSpoken(scheduled)).toBe("Safe lifting and moving, Scheduled, Wed 9 Dec, 14:00, 1 hour 30 minutes");
    expect(trainingSpoken(completed)).toBe("Safe lifting and moving, Completed, Completed Wed 2 Dec, 1 hour 30 minutes");
  });
});

const status = (over: Partial<PromotionStatus> = {}): PromotionStatus => ({
  eligible: false,
  trainingsCompleted: 1,
  trainingsTotal: 4,
  coTechCompleted: 0,
  coTechNeeded: 3,
  reasons: [],
  ...over,
});

describe("promotionSummary", () => {
  it("writes the counts the way the profile card shows them", () => {
    expect(promotionSummary(status()).counts).toBe("Trainings 1 of 4 · Co-technician services 0 of 3");
  });

  it("says what is still needed", () => {
    expect(promotionSummary(status()).note).toBe(
      "To become a technician, finish all your trainings and at least 3 services as a co-technician.",
    );
  });

  it("says so when both requirements are met", () => {
    const done = promotionSummary(status({ eligible: true, trainingsCompleted: 4, coTechCompleted: 3 }));
    expect(done.counts).toBe("Trainings 4 of 4 · Co-technician services 3 of 3");
    expect(done.note).toBe("You've met both requirements for becoming a technician.");
  });

  it("uses the number the API asks for, not a fixed 3", () => {
    expect(promotionSummary(status({ coTechNeeded: 5 })).note).toContain("at least 5 services");
  });
});

describe("progressFraction", () => {
  it("is the share done, kept between 0 and 1", () => {
    expect(progressFraction(1, 4)).toBe(0.25);
    expect(progressFraction(4, 4)).toBe(1);
    expect(progressFraction(5, 4)).toBe(1);
    expect(progressFraction(-1, 4)).toBe(0);
  });

  it("never shows 0 of 0 as finished", () => {
    expect(progressFraction(0, 0)).toBe(0);
    expect(progressFraction(3, 0)).toBe(0);
  });
});
