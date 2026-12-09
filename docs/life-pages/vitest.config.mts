// Runs the generators of Kaizena Life's own pages (docs/life-pages/site-map.md, *Part 2*): `pnpm exec vitest run --config docs/life-pages/vitest.config.mts`.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  test: { include: ["docs/life-pages/*.test.ts"], testTimeout: 60_000 },
});
