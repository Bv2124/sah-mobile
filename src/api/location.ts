import type { LocationPoint } from "@/types/api";
import { request } from "./client";

/**
 * The technician's latest shared position (the client, while the live-location window is open). Answers 404 until the
 * technician has shared one, and 403 LOCATION_WINDOW_CLOSED outside the window. Sharing is not here: the technician's
 * phone sends positions over the live connection (src/realtime).
 */
export const getLocation = (serviceId: string) => request<LocationPoint>(`/services/${encodeURIComponent(serviceId)}/location`);
