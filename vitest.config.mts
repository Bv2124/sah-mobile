import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for pure helpers only (formatting, dates, labels). Screens are checked by hand in Expo Go.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/__tests__/**/*.test.ts"],
    environment: "node",
    env: { TZ: "America/New_York" }, // a phone's own time zone must never change what we show or send
  },
});
