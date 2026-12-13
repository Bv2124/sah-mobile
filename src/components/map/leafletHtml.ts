// The page the map runs in: Leaflet 1.9.4 + tiles from the configured provider (src/constants/map.ts), built as one HTML
// string for the WebView. Pure (no react-native), so vitest can check what it contains.
//
// Markers are drawn with plain CSS and a text label ("Home", "Technician"), not with images or colour alone. The page
// listens for MapCommands (./mapProtocol.ts) and moves the technician's marker without reloading.
import { LEAFLET, MAP_SETTINGS } from "@/constants/map";
import { safeJson } from "@/utils/safeJson";
import type { LatLng } from "./mapProtocol";

export interface MapPage {
  home: LatLng;
  tileUrl?: string;
  attribution?: string;
  maxZoom?: number;
}

// Shared with every other WebView page (utils/safeJson.ts); re-exported so this file's own tests and callers don't change.
export { safeJson };

export function buildLeafletHtml(page: MapPage): string {
  const config = {
    home: page.home,
    tileUrl: page.tileUrl ?? MAP_SETTINGS.tileUrl,
    attribution: page.attribution ?? MAP_SETTINGS.attribution,
    maxZoom: page.maxZoom ?? MAP_SETTINGS.maxZoom,
  };
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="${LEAFLET.cssUrl}" integrity="${LEAFLET.cssIntegrity}" crossorigin="">
<style>
  html, body, #map { height: 100%; margin: 0; padding: 0; background: #E9DEC8; }
  .sah-dot { width: 20px; height: 20px; border-radius: 50%; border: 3px solid #FFFFFF; box-shadow: 0 0 0 2px #34503F; box-sizing: border-box; }
  .sah-home { background: #34503F; }
  .sah-tech { background: #4F6F5D; }
  .sah-label { font: 600 14px sans-serif; color: #34503F; background: #FFFFFF; border: 1px solid #C0C3B9; border-radius: 6px; padding: 1px 6px; box-shadow: none; }
  .leaflet-container { font-family: sans-serif; }
  .leaflet-container .leaflet-control-attribution { font-size: 14px; }
  .leaflet-touch .leaflet-bar a { width: 44px; height: 44px; line-height: 44px; font-size: 22px; }
</style>
</head>
<body>
<div id="map"></div>
<script>
  function sahPost(message) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }
</script>
<script src="${LEAFLET.jsUrl}" integrity="${LEAFLET.jsIntegrity}" crossorigin="" onerror="sahPost({ type: 'error', reason: 'script' })"></script>
<script>
(function () {
  var CONFIG = ${safeJson(config)};
  if (!window.L) { sahPost({ type: 'error', reason: 'leaflet' }); return; }

  var map = L.map('map', { attributionControl: false, zoomControl: true }).setView([CONFIG.home.lat, CONFIG.home.lng], 15);
  var tiles = L.tileLayer(CONFIG.tileUrl, { maxZoom: CONFIG.maxZoom });
  tiles.on('tileerror', function () { sahPost({ type: 'error', reason: 'tiles' }); });
  tiles.addTo(map);
  L.control.attribution({ prefix: false }).addAttribution(CONFIG.attribution).addTo(map);

  function dot(kind) { return L.divIcon({ className: '', html: '<div class="sah-dot sah-' + kind + '"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }); }
  function label(marker, text) { marker.bindTooltip(text, { permanent: true, direction: 'top', offset: [0, -12], className: 'sah-label' }); }

  var home = L.marker([CONFIG.home.lat, CONFIG.home.lng], { icon: dot('home'), keyboard: false });
  label(home, 'Home');
  home.addTo(map);

  var tech = null;
  var ring = null;

  function showTechnician(c) {
    var at = [c.lat, c.lng];
    if (!tech) {
      tech = L.marker(at, { icon: dot('tech'), keyboard: false });
      label(tech, 'Technician');
      tech.addTo(map);
      ring = L.circle(at, { radius: c.accuracy || 0, color: '#4F6F5D', weight: 1, fillColor: '#4F6F5D', fillOpacity: 0.12 }).addTo(map);
      map.fitBounds(L.latLngBounds([[CONFIG.home.lat, CONFIG.home.lng], at]), { padding: [60, 60], maxZoom: 16 });
      return;
    }
    tech.setLatLng(at);
    ring.setLatLng(at);
    ring.setRadius(c.accuracy || 0);
    if (!map.getBounds().contains(at)) {
      map.fitBounds(L.latLngBounds([[CONFIG.home.lat, CONFIG.home.lng], at]), { padding: [60, 60], maxZoom: 16 });
    }
  }

  function clearTechnician() {
    if (tech) { map.removeLayer(tech); tech = null; }
    if (ring) { map.removeLayer(ring); ring = null; }
  }

  function onMessage(event) {
    var c;
    try { c = JSON.parse(event.data); } catch (e) { return; }
    if (!c || typeof c !== 'object') return;
    if (c.type === 'technician' && isFinite(c.lat) && isFinite(c.lng)) showTechnician(c);
    else if (c.type === 'clearTechnician') clearTechnician();
    else if (c.type === 'home' && isFinite(c.lat) && isFinite(c.lng)) { home.setLatLng([c.lat, c.lng]); }
  }
  // Android delivers to document, iOS to window.
  document.addEventListener('message', onMessage);
  window.addEventListener('message', onMessage);

  sahPost({ type: 'ready' });
})();
</script>
</body>
</html>`;
}
