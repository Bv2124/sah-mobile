// What the cancel screen says about the fee, from the API's cancel-preview answer. Pure TypeScript, tested in node.
// The fee rule lives in the API (docs/SPEC.md §11): this only words what it sends back.
import type { CancelPreview } from "@/types/api";
import { formatRupees } from "@/utils/money";
import { formatDateTime } from "@/utils/time";

/** Shown when the preview couldn't be loaded: cancelling still works, and the real fee is applied by the API. */
export const GENERIC_FEE_NOTE = "A fee may apply if a technician has already been assigned.";

/** The confirm button's words: the fee is on the button, so nobody agrees without seeing it. */
export function cancelConfirmLabel(preview: Pick<CancelPreview, "feePaise" | "refundPaise"> | null, alreadyPaid: boolean): string {
  if (preview === null) return "Yes, cancel service";
  if (preview.feePaise <= 0) return "Cancel – no fee";
  // Something is already paid: the fee is kept out of it, nothing more is charged.
  return alreadyPaid || preview.refundPaise > 0
    ? `Cancel – ${formatRupees(preview.feePaise)} fee applies`
    : `Cancel and pay ${formatRupees(preview.feePaise)} fee`;
}

export interface CancelPreviewView {
  /** The API's own sentence (or the generic note when there is no preview). */
  message: string;
  /** The fee and the refund, in rupees and words, one per line. */
  lines: string[];
  confirmLabel: string;
}

/** The words for a loaded preview, or for none (null – the call failed). */
export function cancelPreviewView(preview: CancelPreview | null, alreadyPaid: boolean): CancelPreviewView {
  if (preview === null) return { message: GENERIC_FEE_NOTE, lines: [], confirmLabel: cancelConfirmLabel(null, alreadyPaid) };
  const lines: string[] = [preview.feePaise > 0 ? `Cancellation fee: ${formatRupees(preview.feePaise)}` : "Cancellation fee: none"];
  if (preview.refundPaise > 0) lines.push(`${formatRupees(preview.refundPaise)} will be refunded to you`);
  if (preview.freeUntil) lines.push(`Cancelling is free until ${formatDateTime(preview.freeUntil)}`);
  return { message: preview.message, lines, confirmLabel: cancelConfirmLabel(preview, alreadyPaid) };
}
