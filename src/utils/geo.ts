// Distances and "is this position worth sending?" for the technician's live location. Pure, so vitest can test it in node.

export interface GeoPoint {
  lat: number;
  lng: number;
}

/** A position read from the phone: where, how sure the phone is (metres, or null), and when it was read (ms). */
export interface Fix extends GeoPoint {
  accuracy: number | null;
  at: number;
}

/** A position goes out every 30 seconds, or sooner when the technician has moved 50 metres (docs/SPEC.md §8). */
export const SHARE_EVERY_MS = 30_000;
export const SHARE_DISTANCE_M = 50;
/** Never two positions closer together than this – the server allows 30 a minute, and this keeps well under it. */
export const MIN_GAP_MS = 5_000;

const EARTH_RADIUS_M = 6_371_000;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Straight-line distance over the ground in metres (haversine). Plenty accurate for 50 m decisions. */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Whether `next` should be sent, given the last position that was sent (null: nothing sent yet).
 * Always the first one; then not within MIN_GAP_MS of the last; then when 30 seconds have passed or the person moved 50 m.
 * `force` (the 30-second timer) skips the "has it been 30 seconds" and "moved" checks but keeps the minimum gap.
 */
export function shouldSend(last: Fix | null, next: Fix, force = false): boolean {
  if (last === null) return true;
  const elapsed = next.at - last.at;
  if (elapsed < MIN_GAP_MS) return false;
  return force || elapsed >= SHARE_EVERY_MS || distanceMeters(last, next) >= SHARE_DISTANCE_M;
}

/**
 * A position from the phone's location service, cleaned up: null if it isn't a real place; accuracy null if the phone
 * can't tell (some phones report -1), rounded to whole metres otherwise.
 */
export function toFix(coords: { latitude: number; longitude: number; accuracy: number | null }, at: number): Fix | null {
  const { latitude: lat, longitude: lng, accuracy } = coords;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const known = typeof accuracy === "number" && Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 100_000;
  return { lat, lng, accuracy: known ? Math.round(accuracy) : null, at };
}
