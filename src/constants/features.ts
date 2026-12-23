// Switches for optional API fields. Both are on: the API accepts them (docs/API.md). They stay as flags so a field can be
// switched off again without touching the code that sends it – the API validates request bodies strictly, so an unknown
// field would make the request fail.

/**
 * Offline start/complete are stamped by the server with the time they SYNC unless the app also sends `occurredAt` – the
 * phone's clock when the person tapped – as an ISO time in the body of POST /services/:id/start and /complete. The API
 * accepts it when it is not in the future (2 minutes of skew), not older than 48 hours and, for a completion, not before
 * the start; otherwise it answers 400 with `fields.occurredAt` (the outbox then marks the action failed).
 */
export const SEND_OCCURRED_AT = true;

/**
 * Booking twice by accident (a slow network, a double tap) must not create two services. POST /services carries
 * `clientActionId`, a uuid made once per booking attempt and kept the same across retries; the API returns the stored
 * service for a repeat (docs/API.md "clientActionId").
 */
export const SEND_BOOKING_ACTION_ID = true;
