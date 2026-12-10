// Runs the generators of KaizenaLabs' own pages (docs/labs-pages/site-map.md): `pnpm exec vitest run --config docs/labs-pages/vitest.config.mts`.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  test: { include: ["docs/labs-pages/*.test.ts"], testTimeout: 60_000 },
});
