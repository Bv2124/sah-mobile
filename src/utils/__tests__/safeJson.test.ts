import { describe, expect, it } from "vitest";
import { safeJson } from "../safeJson";

describe("safeJson", () => {
  it("is ordinary JSON for ordinary values", () => {
    expect(safeJson({ lat: 11.0168, name: "Asha", ok: true, none: null })).toBe('{"lat":11.0168,"name":"Asha","ok":true,"none":null}');
  });

  it("can't contain a tag that would end or open a script", () => {
    const out = safeJson({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("<");
    expect(out).not.toContain(">");
    expect(out).toContain("\\u003c/script\\u003e");
  });

  it("escapes the two line separators that end a line inside older JavaScript strings", () => {
    const out = safeJson({ note: "a\u2028b\u2029c" });
    expect(out).not.toContain("\u2028");
    expect(out).not.toContain("\u2029");
    expect(out).toContain("a\\u2028b\\u2029c");
  });

  it("reads back, as JavaScript would, as exactly the value it was given", () => {
    const value = { name: "</script>", note: "a\u2028b", n: [1, 2, { deep: ">" }] };
    expect(JSON.parse(safeJson(value))).toEqual(value);
  });
});
