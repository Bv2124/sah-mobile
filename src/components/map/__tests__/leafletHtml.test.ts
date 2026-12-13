import { describe, expect, it } from "vitest";
import { LEAFLET } from "@/constants/map";
import { buildLeafletHtml, safeJson } from "../leafletHtml";

const HOME = { lat: 11.0168, lng: 76.9558 };

describe("buildLeafletHtml", () => {
  const html = buildLeafletHtml({ home: HOME });

  it("loads Leaflet 1.9.x from the CDN with checksums, so a changed or tampered file is not run", () => {
    expect(html).toContain(`href="${LEAFLET.cssUrl}" integrity="${LEAFLET.cssIntegrity}"`);
    expect(html).toContain(`src="${LEAFLET.jsUrl}" integrity="${LEAFLET.jsIntegrity}"`);
    expect(LEAFLET.jsUrl).toMatch(/leaflet@1\.9\.\d+\/dist\/leaflet\.js$/);
    expect(LEAFLET.cssIntegrity).toMatch(/^sha384-[A-Za-z0-9+/]{64}$/);
    expect(LEAFLET.jsIntegrity).toMatch(/^sha384-[A-Za-z0-9+/]{64}$/);
  });

  it("shows the OpenStreetMap credit, with the tiles from OpenStreetMap by default", () => {
    expect(html).toContain("© OpenStreetMap contributors");
    expect(html).toContain("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
  });

  it("puts the home position where the map starts", () => {
    expect(html).toContain('"home":{"lat":11.0168,"lng":76.9558}');
  });

  it("uses another tile provider and credit when given one", () => {
    const other = buildLeafletHtml({ home: HOME, tileUrl: "https://tiles.example.test/{z}/{x}/{y}.png", attribution: "© Example Maps" });
    expect(other).toContain("https://tiles.example.test/{z}/{x}/{y}.png");
    expect(other).toContain("© Example Maps");
    expect(other).not.toContain("tile.openstreetmap.org");
  });

  it("listens for commands the way Android and iOS deliver them, and answers when ready", () => {
    expect(html).toContain("document.addEventListener('message'");
    expect(html).toContain("window.addEventListener('message'");
    expect(html).toContain("sahPost({ type: 'ready' })");
    expect(html).toContain("'technician'");
    expect(html).toContain("'clearTechnician'");
  });

  it("tells the app when Leaflet or the tiles can't be loaded", () => {
    expect(html).toContain("onerror=\"sahPost({ type: 'error', reason: 'script' })\"");
    expect(html).toContain("reason: 'leaflet'");
    expect(html).toContain("reason: 'tiles'");
  });

  it("labels the markers in words, not only by colour", () => {
    expect(html).toContain("label(home, 'Home')");
    expect(html).toContain("label(tech, 'Technician')");
  });

  it("is a complete page: one map element, the viewport tag, and no leftover template markers", () => {
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain('<div id="map"></div>');
    expect(html).toContain('name="viewport"');
    expect(html).not.toContain("${");
    expect(html).not.toContain("undefined");
  });
});

describe("safeJson", () => {
  it("can't be used to end the script early or break out of it", () => {
    const out = safeJson({ attribution: "</script><script>alert(1)</script>", x: "a b c" });
    expect(out).not.toContain("</script>");
    expect(out).not.toContain("<");
    expect(out).not.toContain(">");
    expect(out.includes(String.fromCharCode(0x2028)) || out.includes(String.fromCharCode(0x2029))).toBe(false);
  });

  it("still reads back as the same value", () => {
    const value = { attribution: "</script> © x & <b>", n: 1.5, list: [1, 2], nested: { ok: true }, x: "a b" };
    expect(JSON.parse(safeJson(value))).toEqual(value);
  });

  it("keeps a hostile attribution inert inside the finished page", () => {
    const page = buildLeafletHtml({ home: HOME, attribution: "</script><img src=x onerror=alert(1)>" });
    expect(page.match(/<\/script>/g)?.length).toBe(3); // exactly the page's own three script blocks
    expect(page).not.toContain("<img src=x");
  });
});
