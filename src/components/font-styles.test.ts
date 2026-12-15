import { createElement } from "react";
import { prerender } from "react-dom/static";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/fonts", () => ({
  fontStylesheet: async (slug: string) => {
    if (slug === "lora") return "@font-face{font-family:Lora;src:url(/api/fonts/files/a.woff2)}";
    if (slug === "broken") throw new Error("database down");
    return null;
  },
}));

const { FontStyles } = await import("./font-styles");

describe("FontStyles (D59)", () => {
  it("writes a family's rules into the page, and links one it cannot read, each once and never a name the route refuses", async () => {
    const { prelude } = await prerender(createElement(FontStyles, { families: ["Lora", "Lora", "Open Sans", "Broken", undefined, "Comic Sans!"] }));
    const html = await new Response(prelude).text();
    expect(html).toContain("@font-face{font-family:Lora;src:url(/api/fonts/files/a.woff2)}");
    expect(html.match(/font-family:Lora/g)).toHaveLength(1);
    expect([...html.matchAll(/<link[^>]*href="([^"]+)"/g)].map((m) => m[1])).toEqual(["/api/fonts/css/open-sans?v=1", "/api/fonts/css/broken?v=1"]);
  });

  it("draws nothing, without waiting, for a part that names no font of its own", () => {
    expect(FontStyles({ families: [undefined, null, "Comic Sans!"] })).toBeNull();
  });
});
