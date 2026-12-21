import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { pageBlockSchema } from "@/lib/page-content";

vi.mock("server-only", () => ({}));
// The field's own script is the search page's (`search-box.tsx`); here only where the header puts it, and how.
vi.mock("./lazy/blocks", () => ({
  LanguageSwitch: () => null,
  SearchBox: ({ base, compact }: { base: string; compact?: boolean }) =>
    createElement("form", { action: `${base}/search`, method: "get", "data-compact": String(Boolean(compact)) }),
}));

const { SitePartView } = await import("./site-parts");

const store = { id: "s1", slug: "demo", name: "Demo", features: ["shop"], markets: [] } as never;
const market = { slug: "no", code: "NO", lang: "nb", name: "Norge" } as never;
const view = (searchField?: boolean) =>
  renderToString(
    createElement(SitePartView, {
      block: { id: "b", type: "site", part: "search", ...(searchField && { searchField }) },
      ctx: { kind: "store", store, market, place: "header" } as never,
    }),
  );

/** The search part as the field in the header (code review FF8): typed in at once on larger screens, the icon on phones. */
describe("the header's search part", () => {
  it("is the icon to the search page until the owner chooses the field", () => {
    const html = view();
    expect(html).toContain('href="/s/demo/no/search"');
    expect(html).not.toContain("<form");
  });

  it("as the field: a plain form to the search page on larger screens, the icon on phones", () => {
    const html = view(true);
    expect(html).toContain('<form data-compact="true" action="/s/demo/no/search" method="get">');
    expect(html).toMatch(/class="hidden w-64 kzb-md-flex"/);
    expect(html).toMatch(/href="\/s\/demo\/no\/search"[^>]*kzb-md-hidden|kzb-md-hidden[^>]*href="\/s\/demo\/no\/search"/);
  });

  it("is saved with the page", () => {
    expect((pageBlockSchema.parse({ id: "b", type: "site", part: "search", searchField: true }) as { searchField?: boolean }).searchField).toBe(true);
  });
});
