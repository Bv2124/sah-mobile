import { afterEach, describe, expect, it, vi } from "vitest";
import { reportError, setErrorReporter } from "@/utils/reportError";

afterEach(() => setErrorReporter(null));

describe("reportError", () => {
  it("does nothing and does not throw while no reporter is plugged in", () => {
    expect(() => reportError(new Error("boom"), { where: "test" })).not.toThrow();
  });

  it("passes the error and context to the plugged-in reporter", () => {
    const reporter = vi.fn();
    setErrorReporter(reporter);
    const error = new Error("boom");
    reportError(error, { where: "test" });
    expect(reporter).toHaveBeenCalledWith(error, { where: "test" });
  });

  it("never lets a failing reporter break the app", () => {
    setErrorReporter(() => {
      throw new Error("reporter is down");
    });
    expect(() => reportError(new Error("boom"))).not.toThrow();
  });
});
