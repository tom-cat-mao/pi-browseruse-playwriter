import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    env: {
      // Hard guard: vitest runs must never spawn a real detached runtime, and
      // ambient shell PI_BROWSER_* values must not leak into assertions.
      PI_BROWSER_AUTOSTART: "false",
      PI_BROWSER_TOKEN: "",
      PI_BROWSER_HOST: "",
      PI_BROWSER_PORT: "",
    },
  },
});
