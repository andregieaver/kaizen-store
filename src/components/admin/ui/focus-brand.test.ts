import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const logoDark = vi.hoisted(() => ({ value: null as { url: string; width: number; height: number } | null }));
vi.mock("@/server/platform-navigation", () => ({ getPlatformLogoDark: async () => logoDark.value }));

import { FocusBrand } from "./focus-brand";

/** The sign-in frame's logo (D948): Kaizena Flow's logo for dark backgrounds from Platform → Navigation, else its name. */
describe("FocusBrand", () => {
  beforeEach(() => {
    logoDark.value = null;
  });

  it("draws the logo for dark backgrounds, named Kaizena Flow, at its own size", async () => {
    logoDark.value = { url: "https://example.test/logo-dark.webp", width: 459, height: 77 };
    const out = renderToStaticMarkup(h("div", null, await FocusBrand()));
    expect(out).toContain('src="https://example.test/logo-dark.webp"');
    expect(out).toContain('alt="Kaizena Flow"');
    expect(out).toContain('width="459"');
    expect(out).toContain('height="77"');
    expect(out.match(/<img/g)).toHaveLength(1);
  });

  it("names Kaizena Flow in the site's headline face without one, never the light logo on ink", async () => {
    const out = renderToStaticMarkup(h("div", null, await FocusBrand()));
    expect(out).not.toContain("<img");
    expect(out).toContain("Mona Sans");
    expect(out).toContain(">Kaizena Flow</span>");
  });
});
