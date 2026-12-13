import { describe, expect, it } from "vitest";
import { osmUrl, telUrl } from "../links";

describe("telUrl", () => {
  it("makes a tel: link from a plain number", () => {
    expect(telUrl("9876543210")).toBe("tel:9876543210");
  });
  it("keeps the + of an international number", () => {
    expect(telUrl("+919876543210")).toBe("tel:+919876543210");
  });
  it("drops spaces, dashes, dots and brackets", () => {
    expect(telUrl("+91 98765-43210")).toBe("tel:+919876543210");
    expect(telUrl("(022) 1234 5678")).toBe("tel:02212345678");
    expect(telUrl("98765.43210")).toBe("tel:9876543210");
  });
  it("keeps the + when it follows an opening bracket or spaces", () => {
    expect(telUrl("(+91) 98765 43210")).toBe("tel:+919876543210");
    expect(telUrl("  +91 98765 43210  ")).toBe("tel:+919876543210");
  });
  it("only counts a + that comes before the first digit", () => {
    expect(telUrl("98765+43210")).toBe("tel:9876543210");
  });
});

describe("osmUrl", () => {
  it("puts a marker and the map view on the spot", () => {
    expect(osmUrl(12.9716, 77.5946)).toBe("https://www.openstreetmap.org/?mlat=12.9716&mlon=77.5946#map=17/12.9716/77.5946");
  });
  it("handles negative coordinates", () => {
    expect(osmUrl(-33.8688, 151.2093)).toBe("https://www.openstreetmap.org/?mlat=-33.8688&mlon=151.2093#map=17/-33.8688/151.2093");
  });
  it("shortens very long decimals and never uses exponent form", () => {
    expect(osmUrl(12.971599999999999, 77.59456000000001)).toContain("mlat=12.9716&mlon=77.59456#");
    expect(osmUrl(12.9715987, 77.5945601)).toContain("mlat=12.971599&mlon=77.59456#");
    expect(osmUrl(0.0000001, 0)).toBe("https://www.openstreetmap.org/?mlat=0&mlon=0#map=17/0/0");
    expect(osmUrl(0.000005, 1)).toContain("mlat=0.000005&mlon=1#");
  });
});
