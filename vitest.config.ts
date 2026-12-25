import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  // Some tests start a whole Postgres or replay two weeks of work, which takes a while on a busy machine.
  test: { hookTimeout: 60_000, testTimeout: 30_000, include: ["tests/**/*.test.ts"] },
});
