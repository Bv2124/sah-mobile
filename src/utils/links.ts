// Links the app opens outside itself (phone dialler, map). Pure string helpers, so they can be unit-tested.

const OSM_ZOOM = 17;

/** A coordinate as short text: at most 6 decimals (about 10 cm), no trailing zeros and never in exponent form. */
const coordinate = (n: number): string => String(Number(n.toFixed(6)));

/**
 * A phone-call link for Linking.openURL. Spaces, dashes and brackets in the saved number are dropped;
 * a "+" before the first digit (international format) is kept.
 */
export const telUrl = (phone: string): string => {
  const international = /^\D*\+/.test(phone);
  return `tel:${international ? "+" : ""}${phone.replace(/\D/g, "")}`;
};

/** An OpenStreetMap page with a marker on the spot, for the "Open map" button. */
export const osmUrl = (lat: number, lng: number): string =>
  `https://www.openstreetmap.org/?mlat=${coordinate(lat)}&mlon=${coordinate(lng)}#map=${OSM_ZOOM}/${coordinate(lat)}/${coordinate(lng)}`;
