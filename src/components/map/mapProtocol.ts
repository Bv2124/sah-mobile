// The messages between the app and the map page (a WebView). Pure, so vitest can test them in node.
// App → map: the position of the technician changes (no page reload). Map → app: it is ready, or it couldn't start.

export interface LatLng {
  lat: number;
  lng: number;
}

/** App → map. */
export type MapCommand =
  | { type: "home"; lat: number; lng: number }
  | { type: "technician"; lat: number; lng: number; accuracy: number | null }
  | { type: "clearTechnician" };

/** Map → app. */
export type MapEvent = { type: "ready" } | { type: "error"; reason: string };

export const encodeMapCommand = (command: MapCommand): string => JSON.stringify(command);

const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** Reads what the map page sent. Anything that isn't one of the known messages is ignored (null). */
export function parseMapEvent(data: string): MapEvent | null {
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { type, reason } = value as { type?: unknown; reason?: unknown };
  if (type === "ready") return { type: "ready" };
  if (type === "error") return { type: "error", reason: typeof reason === "string" ? reason.slice(0, 100) : "unknown" };
  return null;
}

/** A position worth showing: finite numbers inside the world. */
export const isValidPoint = (point: { lat: unknown; lng: unknown }): point is LatLng =>
  isFiniteNumber(point.lat) && isFiniteNumber(point.lng) && point.lat >= -90 && point.lat <= 90 && point.lng >= -180 && point.lng <= 180;
