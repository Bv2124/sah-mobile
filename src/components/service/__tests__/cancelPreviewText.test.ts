import { describe, expect, it } from "vitest";
import type { CancelPreview } from "@/types/api";
import { GENERIC_FEE_NOTE, cancelConfirmLabel, cancelPreviewView } from "../cancelPreviewText";

const preview = (over: Partial<CancelPreview> = {}): CancelPreview => ({
  feePaise: 0,
  refundPaise: 0,
  amountPaise: 100000,
  freeUntil: null,
  message: "Cancelling now is free.",
  ...over,
});

describe("cancelConfirmLabel", () => {
  it("says there is no fee", () => {
    expect(cancelConfirmLabel(preview(), false)).toBe("Cancel – no fee");
  });
  it("puts the fee on the button for an unpaid service", () => {
    expect(cancelConfirmLabel(preview({ feePaise: 15000 }), false)).toBe("Cancel and pay ₹150.00 fee");
  });
  it("doesn't say 'pay' when the fee is kept out of money already paid", () => {
    expect(cancelConfirmLabel(preview({ feePaise: 25000, refundPaise: 75000 }), true)).toBe("Cancel – ₹250.00 fee applies");
    expect(cancelConfirmLabel(preview({ feePaise: 25000, refundPaise: 75000 }), false)).toBe("Cancel – ₹250.00 fee applies");
  });
  it("falls back to a plain label without a preview", () => {
    expect(cancelConfirmLabel(null, false)).toBe("Yes, cancel service");
  });
});

describe("cancelPreviewView", () => {
  it("shows the API's sentence, the fee and the refund in rupees and words", () => {
    const view = cancelPreviewView(
      preview({
        feePaise: 25000,
        refundPaise: 75000,
        message: "A cancellation fee of ₹250.00 applies because the visit is less than 24 hours away. ₹750.00 will be refunded.",
      }),
      true,
    );
    expect(view.message).toBe("A cancellation fee of ₹250.00 applies because the visit is less than 24 hours away. ₹750.00 will be refunded.");
    expect(view.lines).toEqual(["Cancellation fee: ₹250.00", "₹750.00 will be refunded to you"]);
    expect(view.confirmLabel).toBe("Cancel – ₹250.00 fee applies");
  });
  it("says 'none' when it is free, and when free cancelling ends", () => {
    const view = cancelPreviewView(preview({ freeUntil: "2026-12-09T08:30:00.000Z" }), false);
    expect(view.lines).toEqual(["Cancellation fee: none", "Cancelling is free until Wed 9 Dec, 14:00"]);
    expect(view.confirmLabel).toBe("Cancel – no fee");
  });
  it("uses the generic note, and still lets the person cancel, when the preview failed", () => {
    expect(cancelPreviewView(null, false)).toEqual({ message: GENERIC_FEE_NOTE, lines: [], confirmLabel: "Yes, cancel service" });
    expect(GENERIC_FEE_NOTE).toBe("A fee may apply if a technician has already been assigned.");
  });
});
