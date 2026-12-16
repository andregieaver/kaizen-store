import { describe, expect, it } from "vitest";

import { docsForMarket, foldText, searchSiteDocs, searchTerms, snippetOf, type SiteDoc } from "./site-search";

const doc = (id: string, title: string, text: string, extra: Partial<SiteDoc> = {}): SiteDoc => ({ id, kind: "page", path: `/${id}`, title, text, ...extra });

describe("a website's search of its pages (D1027 part 3)", () => {
  it("folds case and accents unit for unit, so an index in the folded text is one in the text", () => {
    expect(foldText("Kafé ÅPENT")).toBe("kafe apent");
    expect(foldText("Straße ø")).toBe("straße ø");
    for (const text of ["Crème brûlée", "İstanbul", "ﬁne 😀 ok"]) expect(foldText(text)).toHaveLength(text.length);
    expect(searchTerms("  Om, OSS! om ")).toEqual(["om", "oss"]);
    expect(searchTerms("a b c d e f g h i j")).toHaveLength(8);
    expect(searchTerms(" … ")).toEqual([]);
  });

  it("finds a document only when every word starts a word in its title or text, the title first", () => {
    const docs = [
      doc("price", "Prices", "What a visit to the café costs, and when it is open."),
      doc("cafe", "Our café", "Coffee and cakes, every day."),
      doc("team", "The team", "We opened in 2019."),
    ];
    // "cafe" finds "café" in a title (score 10) before one in a text (3); "open" starts "opened" but not "reopen".
    expect(searchSiteDocs(docs, "cafe").map((hit) => hit.id)).toEqual(["cafe", "price"]);
    expect(searchSiteDocs(docs, "open").map((hit) => hit.id)).toEqual(["price", "team"]);
    expect(searchSiteDocs(docs, "pen")).toEqual([]);
    // Both words, in either place.
    expect(searchSiteDocs(docs, "cafe costs").map((hit) => hit.id)).toEqual(["price"]);
    expect(searchSiteDocs(docs, "   ")).toEqual([]);
    expect(searchSiteDocs(docs, "o", 1)).toHaveLength(1);
  });

  it("puts the phrase whole before its words apart", () => {
    const docs = [doc("apart", "Boxes", "A card for a gift, or a box."), doc("whole", "Notes", "A gift card for anyone.")];
    expect(searchSiteDocs(docs, "gift card").map((hit) => hit.id)).toEqual(["whole", "apart"]);
  });

  it("shows the words around the first one found, cut at spaces, with the words typed marked", () => {
    const text = `${"Lorem ipsum dolor sit amet. ".repeat(6)}Our opening hours are posted weekly. ${"More words follow here. ".repeat(12)}`;
    const [hit] = searchSiteDocs([doc("hours", "Visit", text)], "opening hours");
    const shown = hit.snippet.map((part) => part.text).join("");
    expect(shown.startsWith("…")).toBe(true);
    expect(shown.endsWith("…")).toBe(true);
    expect(shown.length).toBeLessThan(220);
    expect(hit.snippet.filter((part) => part.hit).map((part) => part.text)).toEqual(["opening", "hours"]);
    // A title-only hit shows the text's start, unmarked; a short text is shown whole.
    expect(snippetOf("Short.", "short.", -1, ["visit"])).toEqual([{ text: "Short.", hit: false }]);
    expect(snippetOf("", "", -1, ["visit"])).toEqual([]);
  });

  it("keeps a market's documents: its country's, the front page at the market's address, no page a place draws", () => {
    const docs = [doc("home", "Home", ""), doc("search", "Search", ""), doc("all", "All products", ""), doc("se", "Sweden only", "", { markets: ["SE"] }), doc("about", "About", "")];
    const store = { frontPageId: "home", productsPageId: "all", pageRoles: { search: "search" } };
    expect(docsForMarket(docs, store, "no", true).map((d) => `${d.id}:${d.path}`)).toEqual(["home:", "about:/about"]);
    // A website draws its All products page as any page; Sweden's market sees its own.
    expect(docsForMarket(docs, store, "SE", false).map((d) => d.id)).toEqual(["home", "all", "se", "about"]);
  });
});
