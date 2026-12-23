// What the technician's and trainee's service screen offers once a visit is over, and the placeholder the API puts where the
// client's details used to be (docs/SPEC.md §2: closed more than 7 days → phone and care notes say "Hidden after the visit").
// Pure TypeScript, tested in node. The API decides when details are hidden; the app only shows what it is given and doesn't
// try to use the placeholder as a phone number.
import type { ServiceStatus } from "@/types/api";

/** The text the API sends instead of the client's phone and care notes once they have faded. */
export const HIDDEN_AFTER_VISIT = "Hidden after the visit";

/** True for the placeholder (compared after trimming and ignoring case). */
export const isHiddenText = (value: string | null | undefined): boolean => value?.trim().toLowerCase() === HIDDEN_AFTER_VISIT.toLowerCase();

/** A finished service: nothing more to do there, so no Call, Text or Open map buttons – the details are for reading only. */
export const isClosed = (status: ServiceStatus): boolean => status === "COMPLETED" || status === "CANCELLED";

/** A usable phone number has digits to dial; the placeholder and an empty value don't. */
export const looksDialable = (phone: string | null | undefined): boolean => !!phone && !isHiddenText(phone) && (phone.match(/\d/g)?.length ?? 0) >= 5;

/** Whether to offer Call for this number on this service: the service is still open and the number can be dialled. */
export const canOfferCall = (status: ServiceStatus, phone: string | null | undefined): boolean => !isClosed(status) && looksDialable(phone);

/** Whether to offer "Open map": only while the service is still open (a closed one has a region name and rough coordinates). */
export const canOfferMap = (status: ServiceStatus): boolean => !isClosed(status);
