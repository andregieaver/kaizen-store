import { describe, expect, it } from "vitest";

import { sitemapLocs, warmOrder } from "./warm-pages";

describe("the store pages a deploy warms (D1013)", () => {
  it("reads each sitemap entry's address, unescaped, and skips an entry without one", () => {
    expect(
      sitemapLocs([
        '<url><loc>https://a.example/no/p/tee</loc><xhtml:link rel="alternate" hreflang="nb-NO" href="https://a.example/no/p/x"/></url>',
        "<url></url>",
        "<url><loc>https://a.example/no/search?q=a&amp;b=c</loc></url>",
      ]),
    ).toEqual(["https://a.example/no/p/tee", "https://a.example/no/search?q=a&b=c"]);
  });

  it("puts every front page first, then lets the stores take turns, each address once, up to the cap", () => {
    const big = ["https://big.example/p/1", "https://big.example/p/2", "https://big.example/p/3"];
    const small = ["https://small.example/p/1", "https://small.example/"];
    const fronts = ["https://big.example/", "https://small.example/"];
    expect(warmOrder(fronts, [big, small], 100)).toEqual([
      "https://big.example/",
      "https://small.example/",
      "https://big.example/p/1",
      "https://small.example/p/1",
      "https://big.example/p/2",
      "https://big.example/p/3",
    ]);
    expect(warmOrder(fronts, [big, small], 4)).toEqual(["https://big.example/", "https://small.example/", "https://big.example/p/1", "https://small.example/p/1"]);
    expect(warmOrder([], [], 10)).toEqual([]);
  });
});
