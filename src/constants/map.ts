// Map settings. The map is Leaflet in a WebView with OpenStreetMap tiles: no API key, and it works in Expo Go.
//
// OpenStreetMap's public tile server is meant for light use (https://operations.osmfoundation.org/policies/tiles/): fine
// for development and a small service, not for heavy traffic. To switch provider later, set EXPO_PUBLIC_TILE_URL (a
// "{z}/{x}/{y}" template) and EXPO_PUBLIC_TILE_ATTRIBUTION in the build environment – nothing else changes.
// Whatever the provider, its attribution text must stay visible on the map.

const DEFAULT_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const DEFAULT_ATTRIBUTION = "© OpenStreetMap contributors";

export const MAP_SETTINGS = {
  tileUrl: process.env.EXPO_PUBLIC_TILE_URL?.trim() || DEFAULT_TILE_URL,
  attribution: process.env.EXPO_PUBLIC_TILE_ATTRIBUTION?.trim() || DEFAULT_ATTRIBUTION,
  maxZoom: 19,
  /**
   * The page the map runs in is given this address, so tile requests carry a Referer that names the app (tile providers
   * ask for that). It is a reserved, unresolvable name on purpose: S@H does not own a web address to claim here.
   */
  pageOrigin: "https://sah-app.invalid/",
  /** Links in the map's credit line may open on these sites only (in the phone's browser, never inside the map). */
  linkHosts: ["www.openstreetmap.org", "openstreetmap.org", "leafletjs.com"],
} as const;

/** Where the map's scripts come from, with the checksums the WebView verifies (Subresource Integrity). Leaflet 1.9.4. */
export const LEAFLET = {
  cssUrl: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
  cssIntegrity: "sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H",
  jsUrl: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
  jsIntegrity: "sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH",
} as const;
