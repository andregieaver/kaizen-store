import { describe, expect, it } from "vitest";

import { newPageContent, type PageBlock, type PageColumn, type PageContent, type PageRow, type RichTextDoc } from "./page-content";
import {
  ALT_ADVISED_MAX,
  LEGAL_NOTICE_CLASS,
  PAGE_ISSUE_RULES,
  RULE_SEVERITY,
  RULE_TITLE,
  blockingIssues,
  groupIssues,
  isGenericLinkText,
  issueCounts,
  issueId,
  pageIssues,
  refusedIssues,
  themeSetsOf,
  unacknowledged,
  type PageIssue,
  type PageIssueRule,
} from "./page-a11y";

let n = 0;
const id = (p: string) => `${p}${++n}`;
const doc = (...content: RichTextDoc["content"]): RichTextDoc => ({ type: "doc", content });
const para = (text: string, link?: string) => ({ type: "paragraph" as const, content: [{ type: "text" as const, text, ...(link && { marks: [{ type: "link" as const, attrs: { href: link } }] }) }] });
const h = (level: 2 | 3 | 4, text: string) => ({ type: "heading" as const, attrs: { level }, content: text ? [{ type: "text" as const, text }] : [] });
const text = (d: RichTextDoc, over: Record<string, unknown> = {}): PageBlock => ({ id: id("t"), type: "richText", doc: d, ...over }) as PageBlock;
const heading = (level: 1 | 2 | 3 | 4 | 5 | 6, t: string, over: Record<string, unknown> = {}): PageBlock => ({ id: id("h"), type: "heading", level, text: t, ...over }) as PageBlock;
const image = (alt: string, over: Record<string, unknown> = {}): PageBlock => ({ id: id("i"), type: "image", image: { url: "https://x/a.webp", width: 100, height: 100, alt }, caption: "", ...over }) as PageBlock;
const button = (label: string, href: string, over: Record<string, unknown> = {}): PageBlock => ({ id: id("b"), type: "button", label, href, ...over }) as PageBlock;
const col = (blocks: PageBlock[], over: Partial<PageColumn> = {}): PageColumn => ({ id: id("c"), blocks, ...over });
const row = (columns: PageColumn[], over: Partial<PageRow> = {}): PageRow => ({ id: id("r"), type: "row", layout: "one", columns, ...over }) as PageRow;
const page = (...rows: PageRow[]): Pick<PageContent, "rows" | "title"> => ({ title: "A page", rows });
const one = (...blocks: PageBlock[]) => page(row([col(blocks)]));
const rules = (issues: PageIssue[]) => issues.map((i) => i.rule);
/** A text colour (D180): the part's typography, with an opacity if given, at Extra large or a smaller size. */
const ink = (color: string, opacity?: number) => ({ typography: { text: { color, ...(opacity !== undefined && { opacity }) } } });

describe("the rules", () => {
  it("have a severity and a title each, and the blocking ones are those that ask before publishing", () => {
    for (const rule of PAGE_ISSUE_RULES) {
      expect(["blocking", "warning"]).toContain(RULE_SEVERITY[rule]);
      expect(RULE_TITLE[rule].length).toBeGreaterThan(5);
    }
    const blocking = PAGE_ISSUE_RULES.filter((r) => RULE_SEVERITY[r] === "blocking");
    expect(blocking.sort()).toEqual(["contrast", "empty_link", "heading_empty", "image_alt", "legal_notice", "pay_page_block", "placeholder"].sort());
    expect(PAGE_ISSUE_RULES.filter((r) => RULE_SEVERITY[r] === "warning").sort()).toEqual(["alt_long", "footer_legal", "frame_title", "heading_order", "link_text_generic", "text_on_picture"]);
  });
});

describe("pictures", () => {
  it("need alt text (blocking), and a very long one is a warning", () => {
    const missing = image("");
    const blank = image("   ");
    const fine = image("A red lamp on a table");
    const long = image("x".repeat(ALT_ADVISED_MAX + 1));
    const edge = image("x".repeat(ALT_ADVISED_MAX));
    const issues = pageIssues(one(missing, blank, fine, long, edge));
    expect(issues.map((i) => [i.rule, i.blockId])).toEqual([
      ["image_alt", missing.id],
      ["image_alt", blank.id],
      ["alt_long", long.id],
    ]);
    expect(issues[0]).toMatchObject({ severity: "blocking", where: "Picture" });
    expect(issues[2].severity).toBe("warning");
  });

  it("are left alone while there is none yet, and when they take their picture from a field", () => {
    expect(pageIssues(one({ id: "i", type: "image", image: null, caption: "" } as PageBlock))).toEqual([]);
    expect(pageIssues(one(image("", { bind: { source: "store", field: "x" } })))).toEqual([]);
  });

  it("know where they are, for the link to the block", () => {
    const block = image("");
    const r = row([col([]), col([block])]);
    const [issue] = pageIssues(page(r));
    expect(issue).toMatchObject({ blockId: block.id, rowId: r.id, columnId: r.columns[1].id });
  });
});

describe("links and buttons", () => {
  it("need words and an address", () => {
    const noText = button("", "/shop");
    const noAddress = button("Shop", "");
    const empty = button("", "");
    const ok = button("See our shoes", "/shoes");
    const issues = pageIssues(one(noText, noAddress, empty, ok));
    expect(issues.map((i) => [i.rule, i.blockId])).toEqual([
      ["empty_link", noText.id],
      ["empty_link", noAddress.id],
      ["empty_link", empty.id],
    ]);
    expect(issues[0].message).toMatch(/no text/);
    expect(issues[1].message).toMatch(/no address/);
  });

  it("find a link in rich text with no words, and a link that says nothing", () => {
    const blank = text(doc(para("  ", "https://x.example")));
    const generic = text(doc(para("click here", "https://x.example")));
    const good = text(doc(para("Our returns policy", "/returns")));
    const issues = pageIssues(one(blank, generic, good));
    expect(issues.map((i) => [i.rule, i.blockId])).toEqual([["empty_link", blank.id], ["link_text_generic", generic.id]]);
    expect(issues[1].severity).toBe("warning");
  });

  it("warn about generic words in every language the stores write in", () => {
    for (const phrase of ["Click here", "read more", "Les mer", "klikk her", "Her", "Mer", "Läs mer", "här", "Klik her", "Læs mere", "  READ MORE… ", "Learn more »"]) {
      expect([phrase, isGenericLinkText(phrase)]).toEqual([phrase, true]);
    }
    for (const phrase of ["Read more about our shipping", "Frakt og levering", "Terms of sale", "Her finner du vilkårene", ""]) {
      expect([phrase, isGenericLinkText(phrase)]).toEqual([phrase, false]);
    }
    expect(rules(pageIssues(one(button("Read more", "/x"))))).toEqual(["link_text_generic"]);
  });

  it("check each of the two buttons, and leave a side that shows nothing", () => {
    const block = { id: "d", type: "dualButton", first: { label: "Shop", href: "/shop" }, second: { label: "More", href: "" } } as PageBlock;
    const unused = { id: "e", type: "dualButton", first: { label: "", href: "" }, second: { label: "Learn more", href: "/x" } } as PageBlock;
    const issues = pageIssues(one(block, unused));
    expect(issues.map((i) => [i.rule, i.blockId])).toEqual([["empty_link", "d"], ["link_text_generic", "e"]]);
  });

  it("find a social link with no address", () => {
    const block = { id: "s", type: "socialLinks", links: [{ id: "1", network: "instagram", href: "" }, { id: "2", network: "facebook", href: "https://facebook.com/x" }] } as PageBlock;
    expect(rules(pageIssues(one(block)))).toEqual(["empty_link"]);
  });

  it("look inside questions, tabs and accordions", () => {
    const faq = { id: "f", type: "faq", items: [{ id: "1", title: "Q", body: doc(para("here", "/x")) }] } as PageBlock;
    expect(rules(pageIssues(one(faq)))).toEqual(["link_text_generic"]);
  });
});

describe("headings", () => {
  it("find an empty heading, in a block and in rich text", () => {
    const empty = heading(2, " ");
    const rich = text(doc(h(2, "")));
    const issues = pageIssues(one(empty, rich));
    expect(issues.map((i) => [i.rule, i.blockId])).toEqual([["heading_empty", empty.id], ["heading_empty", rich.id]]);
    expect(issues[0].severity).toBe("blocking");
    expect(pageIssues(one(heading(2, "", { bind: { source: "store", field: "x" } })))).toEqual([]);
  });

  it("find a level that is skipped, across rows and rich text, and a second main heading", () => {
    const a = heading(1, "Title");
    const b = text(doc(h(2, "Section"), para("words"), h(4, "Skipped")));
    const c = heading(1, "Another title");
    const d = heading(3, "Deeper");
    const issues = pageIssues(page(row([col([a])]), row([col([b])]), row([col([c, d])])));
    const order = issues.filter((i) => i.rule === "heading_order");
    expect(order.map((i) => i.blockId)).toEqual([b.id, c.id, d.id]);
    expect(order[0].message).toMatch(/level 4 follows level 2/);
    expect(order[1].message).toMatch(/one main heading/);
    expect(order.every((i) => i.severity === "warning")).toBe(true);
    // c is level 1 after level 4: going up is fine, but it is a second main heading; d (3) after c (1) skips level 2.
    expect(order[2].message).toMatch(/level 3 follows level 1/);
  });

  it("let a page start at any level and go up or down by one", () => {
    expect(pageIssues(one(heading(3, "Start"), heading(4, "Next"), heading(2, "Up"), heading(3, "Down")))).toEqual([]);
    expect(pageIssues(one(heading(2, "A"), heading(2, "B"), heading(3, "C")))).toEqual([]);
  });
});

describe("contrast", () => {
  it("finds a heading colour too close to the row's or column's solid background", () => {
    const grey = heading(2, "Grey on white", ink("#aaaaaa"));
    const ok = heading(2, "Black on white", ink("#000000"));
    const issues = pageIssues(page(row([col([grey, ok])], { background: { type: "color", color: "#ffffff" } })));
    expect(issues.map((i) => [i.rule, i.blockId])).toEqual([["contrast", grey.id]]);
    expect(issues[0].message).toMatch(/2\.3:1.*4\.5:1/);
    // The column's own background wins over the row's.
    const inner = heading(2, "White on black column", ink("#ffffff"));
    expect(pageIssues(page(row([col([inner], { background: { type: "color", color: "#000000" } })], { background: { type: "color", color: "#ffffff" } })))).toEqual([]);
  });

  it("does not check what it cannot know: a see-through colour or gradient", () => {
    const grey = () => heading(2, "Grey", ink("#aaaaaa"));
    for (const background of [
      { type: "color", color: "#ffffff", opacity: 50 },
      { type: "gradient", style: "shift", colors: ["#fff", "#eee"], opacity: 60 },
    ] as const) {
      expect(pageIssues(page(row([col([grey()])], { background: background as never })))).toEqual([]);
    }
  });

  it("holds text over marbled ink to the water alone: its inks are hairlines, never behind the words", () => {
    const white = () => heading(2, "White", ink("#ffffff"));
    const marble = (colors: string[]) => ({ type: "gradient", style: "marble", colors }) as never;
    expect(pageIssues(page(row([col([white()])], { background: marble(["#111219", "#e8e8ff", "#fde68a"]) })))).toEqual([]);
    const issues = pageIssues(page(row([col([white()])], { background: marble(["#fde68a", "#111219"]) })));
    expect(issues[0].message).toMatch(/on its gradient where it is #fde68a/);
  });

  it("holds text over a gradient to each of its colours, under its overlay (PSI ACC-04)", () => {
    const white = () => heading(2, "White", ink("#ffffff"));
    const gradient = (colors: string[], overlay?: { color: string; opacity: number }) => ({ type: "gradient", style: "shift", colors, ...(overlay && { overlay }) }) as never;
    // Dark blue to light yellow: the white heading is lost where the gradient is yellow.
    const issues = pageIssues(page(row([col([white()])], { background: gradient(["#1e3a8a", "#fde68a"]) })));
    expect(issues.map((i) => [i.rule, i.severity])).toEqual([["contrast", "blocking"]]);
    expect(issues[0].message).toMatch(/on its gradient where it is #fde68a \(1\.\d:1; aim for 4\.5:1\)/);
    expect(pageIssues(page(row([col([white()])], { background: gradient(["#1e3a8a", "#312e81"]) })))).toEqual([]);
    // A strong dark overlay makes the whole gradient dark enough.
    expect(pageIssues(page(row([col([white()])], { background: gradient(["#1e3a8a", "#fde68a"], { color: "#000000", opacity: 70 }) })))).toEqual([]);
    // The column's gradient is behind its text, not the row's colour.
    expect(rules(pageIssues(page(row([col([white()], { background: gradient(["#ffffff", "#eeeeee"]) })], { background: { type: "color", color: "#000000" } }))))).toEqual(["contrast"]);
  });

  it("warns, never blocks, on text over a picture or a video unless its overlay makes sure it reads at the picture's darkest and lightest", () => {
    const white = () => heading(2, "White", ink("#ffffff"));
    const picture = (overlay: { color: string; opacity: number } | null) => ({ type: "image", image: { url: "u", width: 1, height: 1 }, overlay }) as never;
    const bare = pageIssues(page(row([col([white()])], { background: picture(null) })));
    expect(bare.map((i) => [i.rule, i.severity])).toEqual([["text_on_picture", "warning"]]);
    expect(bare[0].message).toMatch(/over a picture.*1\.0:1.*Overlay/);
    // A black overlay at 40 % leaves a light picture too light behind white text; at 60 % it reads either way.
    expect(rules(pageIssues(page(row([col([white()])], { background: picture({ color: "#000000", opacity: 40 }) }))))).toEqual(["text_on_picture"]);
    expect(pageIssues(page(row([col([white()])], { background: picture({ color: "#000000", opacity: 60 }) })))).toEqual([]);
    expect(rules(pageIssues(page(row([col([white()])], { background: { type: "video", video: { url: "v" }, poster: null, overlay: null } as never }))))).toEqual(["text_on_picture"]);
    // Text with no colour of its own takes the theme's, in each colour set.
    const plain = heading(2, "Plain");
    const sets = { theme: { sets: [{ name: "light", text: "#111111", background: "#ffffff" }] } };
    expect(pageIssues(page(row([col([plain])], { background: picture({ color: "#ffffff", opacity: 80 }) })), sets)).toEqual([]);
    expect(rules(pageIssues(page(row([col([plain])], { background: picture(null) })), sets))).toEqual(["text_on_picture"]);
  });

  it("holds a solid colour with opacity 100, and short hex colours, to the same rule", () => {
    const grey = heading(2, "Grey", ink("#aaa"));
    expect(rules(pageIssues(page(row([col([grey])], { background: { type: "color", color: "#fff", opacity: 100 } }))))).toEqual(["contrast"]);
  });

  it("holds a button's text to its fill when the owner chose both", () => {
    const bad = button("Buy now", "/buy", { fill: "#ffff00", ...ink("#ffffff") });
    const good = button("Buy now", "/buy", { fill: "#000000", ...ink("#ffffff") });
    const theme = button("Buy now", "/buy", { fill: "#ffff00" });
    expect(rules(pageIssues(one(bad, good, theme)))).toEqual(["contrast"]);
    // An outline button's text sits on the background behind it.
    const outline = button("Buy now", "/buy", { variant: "outline", ...ink("#cccccc") });
    expect(rules(pageIssues(page(row([col([outline])], { background: { type: "color", color: "#ffffff" } }))))).toEqual(["contrast"]);
  });

  it("uses the theme's text colour where a text has none, in each look the site shows", () => {
    const body = text(doc(para("Words")));
    const dark = row([col([body])], { background: { type: "color", color: "#111111" } });
    const light = { sets: [{ name: "light", text: "#111111", background: "#ffffff" }] };
    const both = { sets: [{ name: "light", text: "#111111", background: "#ffffff" }, { name: "dark", text: "#f5f5f5", background: "#000000" }] };
    // Without the theme nothing is known about rich text.
    expect(pageIssues(page(dark))).toEqual([]);
    // The theme's dark text on a near-black row fails in the light set.
    const issues = pageIssues(page(dark), { theme: light });
    expect(issues.map((i) => i.rule)).toEqual(["contrast"]);
    expect(issues[0].message).toMatch(/in the light colours/);
    // Both looks: the light one still fails, the dark one would pass; one issue for the block.
    expect(pageIssues(page(dark), { theme: both })).toHaveLength(1);
    // A row with no background of its own is the theme's page: nothing of the owner's to hold it to.
    expect(pageIssues(one(body), { theme: light })).toEqual([]);
    // An explicit text colour with no explicit background is held to the theme's background.
    expect(rules(pageIssues(one(heading(2, "Pale", ink("#eeeeee"))), { theme: light }))).toEqual(["contrast"]);
    expect(pageIssues(one(heading(2, "Dark", ink("#222222"))), { theme: light })).toEqual([]);
  });

  describe("with opacity, inheritance and screen sizes (D180)", () => {
    const white = { background: { type: "color" as const, color: "#ffffff" } };

    it("passes an opaque dark text and fails the same colour faded until it is too light", () => {
      expect(pageIssues(page(row([col([heading(2, "Solid", ink("#333333"))])], white)))).toEqual([]);
      expect(pageIssues(page(row([col([heading(2, "Solid at 100", ink("#333333", 100))])], white)))).toEqual([]);
      // #333333 at 40 % over white blends to #adadad: 2.2:1.
      const faded = heading(2, "Faded", ink("#333333", 40));
      const issues = pageIssues(page(row([col([faded])], white)));
      expect(issues.map((i) => [i.rule, i.blockId, i.severity])).toEqual([["contrast", faded.id, "blocking"]]);
      expect(issues[0].message).toMatch(/2\.2:1/);
      // Lightly faded still reads: #333333 at 90 % is #474747, 9.4:1.
      expect(pageIssues(page(row([col([heading(2, "Nearly solid", ink("#333333", 90))])], white)))).toEqual([]);
      // Faded over the theme's background where the owner gave none.
      expect(rules(pageIssues(one(heading(2, "Faded", ink("#000000", 20))), { theme: { sets: [{ name: "light", text: "#111111", background: "#ffffff" }] } }))).toEqual(["contrast"]);
    });

    it("takes the column's colour, else the row's, down to blocks that set none, and a block's own wins", () => {
      const body = text(doc(para("Words")));
      const pale = { ...white, ...ink("#cccccc") };
      // From the column.
      expect(rules(pageIssues(page(row([col([body], pale)]))))).toEqual(["contrast"]);
      // From the row, over the row's background.
      expect(rules(pageIssues(page(row([col([text(doc(para("Words")))])], pale))))).toEqual(["contrast"]);
      // The column's own colour wins over the row's.
      expect(pageIssues(page(row([col([text(doc(para("Words")))], ink("#111111"))], pale)))).toEqual([]);
      // A block's own colour wins over both.
      expect(pageIssues(page(row([col([heading(2, "Own", ink("#000000"))], pale)])))).toEqual([]);
      // A column's colour faded by its own opacity.
      expect(rules(pageIssues(page(row([col([text(doc(para("Words")))], { ...white, ...{ typography: { text: { color: "#000000", opacity: 25 } } } })]))))).toEqual(["contrast"]);
    });

    it("checks every screen size where the colour or the background differs, and says which", () => {
      // Dark on white everywhere, but faded on Small only.
      const small = heading(2, "Faded on phones", { ...ink("#222222"), at: { sm: { typography: { text: { opacity: 30 } } } } });
      const issues = pageIssues(page(row([col([small])], white)));
      expect(issues.map((i) => i.rule)).toEqual(["contrast"]);
      expect(issues[0].message).toMatch(/at Small\.$/);
      // A pale colour that a dark one replaces from Medium down: fails at Extra large and Large.
      const large = heading(2, "Pale on computers", { ...ink("#dddddd"), at: { md: { typography: { text: { color: "#111111" } } } } });
      expect(pageIssues(page(row([col([large])], white)))[0].message).toMatch(/at Extra large, Large\.$/);
      // The background differs by size: a dark row on Small under white text.
      const whiteText = heading(2, "White", ink("#ffffff"));
      const dark = { background: { type: "color" as const, color: "#000000" }, at: { sm: { background: { type: "color" as const, color: "#f5f5f5" } } } };
      expect(pageIssues(page(row([col([whiteText])], dark as Partial<PageRow>)))[0].message).toMatch(/at Small\.$/);
      // Fine at every size: no issue.
      expect(pageIssues(page(row([col([heading(2, "Fine", { ...ink("#000000"), at: { sm: { typography: { text: { opacity: 90 } } } } })])], white)))).toEqual([]);
    });

    it("checks colours marked on words in rich text, with their opacity", () => {
      const marked = (color: string, opacity?: number): RichTextDoc =>
        doc({ type: "paragraph", content: [{ type: "text", text: "Coloured", marks: [{ type: "textStyle", attrs: { color, ...(opacity !== undefined && { opacity }) } }] }] });
      expect(pageIssues(page(row([col([text(marked("#1d4ed8"))])], white)))).toEqual([]);
      const pale = text(marked("#1d4ed8", 30));
      const issues = pageIssues(page(row([col([pale])], white)));
      expect(issues.map((i) => [i.rule, i.blockId])).toEqual([["contrast", pale.id]]);
      expect(issues[0].message).toMatch(/^Coloured words/);
      // In an accordion's body too.
      const accordion = { id: id("a"), type: "accordion", items: [{ id: id("i"), title: "Q", body: marked("#eeeeee") }] } as unknown as PageBlock;
      expect(rules(pageIssues(page(row([col([accordion])], white))))).toEqual(["contrast"]);
    });

    it("holds each of a dual button's two to its fill, and any other kind of text a block colours", () => {
      const dual = {
        id: id("d"),
        type: "dualButton",
        first: { label: "Shop the range", href: "/shop", fill: "#ffff00" },
        second: { label: "About the shop", href: "/about", variant: "outline" },
        typography: { first: { color: "#ffffff" } },
      } as unknown as PageBlock;
      const issues = pageIssues(page(row([col([dual])], white)));
      expect(issues.map((i) => i.rule)).toEqual(["contrast"]);
      expect(issues[0].message).toMatch(/^The first button's text/);
      // The buttons' shared colour reaches the second, an outline over the row.
      const shared = { ...dual, first: { label: "Shop the range", href: "/shop", fill: "#000000" }, typography: { text: { color: "#eeeeee" } } } as unknown as PageBlock;
      expect(pageIssues(page(row([col([shared])], white)))[0].message).toMatch(/^The second button's text/);
      // A grid's titles in a pale colour.
      const grid = { id: id("g"), type: "contentGrid", typography: { title: { color: "#f0f0f0" } } } as unknown as PageBlock;
      expect(pageIssues(page(row([col([grid])], white)))[0].message).toMatch(/^The titles/);
    });
  });

  it("makes theme sets from the theme's settings as themeWarnings() reads them", () => {
    const palette = { text: "#111", background: "#fff" };
    const settings = { light: palette, dark: { text: "#eee", background: "#000" } };
    expect(themeSetsOf({ mode: "auto", ...settings }).map((s) => s.name)).toEqual(["light", "dark"]);
    expect(themeSetsOf({ mode: "light", ...settings }).map((s) => s.name)).toEqual(["light"]);
    expect(themeSetsOf({ mode: "dark", ...settings }).map((s) => s.name)).toEqual(["dark"]);
    expect(themeSetsOf({ mode: "dark", visitorSwitch: true, ...settings }).map((s) => s.name)).toEqual(["light", "dark"]);
  });
});

describe("text still to fill in, and the notice", () => {
  it("finds a [[placeholder]] in any text, but not an ordinary bracket", () => {
    const rich = text(doc(para("Delivery takes [[Add: delivery time]] days")));
    const head = heading(2, "[[Add: name]]");
    const btn = button("[[Add: label]]", "/x");
    const alt = image("A picture of [[Add: product]]");
    const fine = text(doc(para("Prices [in euro] include VAT [1]")));
    const issues = pageIssues(one(rich, head, btn, alt, fine));
    expect(issues.filter((i) => i.rule === "placeholder").map((i) => i.blockId).sort()).toEqual([rich.id, head.id, btn.id, alt.id].sort());
    expect(issues.every((i) => i.rule !== "placeholder" || i.severity === "blocking")).toBe(true);
  });

  it("finds one in the title", () => {
    const issues = pageIssues({ title: "[[Add: title]]", rows: [] });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ rule: "placeholder", blockId: null, rowId: null });
  });

  it("finds the review notice by its class, among other classes", () => {
    const notice = text(doc(para("DRAFT: needs legal review")), { className: `a ${LEGAL_NOTICE_CLASS} b` });
    const other = text(doc(para("Fine")), { className: "legal-review-notice-not" });
    expect(pageIssues(one(notice, other)).map((i) => [i.rule, i.blockId])).toEqual([["legal_notice", notice.id]]);
  });
});

describe("translations", () => {
  const withEn = (blocks: PageBlock[], translations: PageContent["translations"], title = "A page") => ({ ...page(row([col(blocks)])), title, translations });

  it("finds a [[placeholder]] left in a translation after it was filled in the main language", () => {
    const block = text(doc(para("Delivery takes 3 days.")));
    const issues = pageIssues(withEn([block], { "en-GB": { [`block.${block.id}.doc`]: doc(para("Delivery takes [[Add: delivery time]].")) } }));
    expect(rules(issues)).toEqual(["placeholder"]);
    expect(issues[0].blockId).toBe(block.id);
    expect(issues[0].message).toContain("en-GB");
    expect(blockingIssues(issues)).toHaveLength(1);
    expect(unacknowledged(issues, [])).toHaveLength(1);
  });

  it("finds one in a translated heading and in a translated title, but reports a block once", () => {
    const head = heading(2, "Levering");
    const issues = pageIssues(withEn([head], { "en-GB": { [`block.${head.id}.text`]: "[[Add: heading]]", title: "[[Add: title]]" } }));
    expect(issues.map((i) => i.where)).toEqual(["Title", "Heading"]);
    const both = text(doc(para("[[Add: x]]")));
    const again = pageIssues(withEn([both], { "en-GB": { [`block.${both.id}.doc`]: doc(para("[[Add: x]]")) } }));
    expect(rules(again)).toEqual(["placeholder"]);
  });

  it("ignores a translation of a block that is gone, as the site does, and a clean translation", () => {
    const block = text(doc(para("Fine.")));
    expect(pageIssues(withEn([block], { "en-GB": { "block.gone.doc": doc(para("[[Add: x]]")) } }))).toEqual([]);
    expect(pageIssues(withEn([block], { "en-GB": { [`block.${block.id}.doc`]: doc(para("All good.")) } }))).toEqual([]);
  });
});

describe("the checkout page", () => {
  const html = { id: "h", type: "html", html: "<b>x</b>", title: "T" } as PageBlock;
  const youtube = { id: "y", type: "video", source: "youtube", video: null, link: "https://youtu.be/x", poster: null, title: "V" } as PageBlock;
  const vimeo = { id: "v", type: "video", source: "vimeo", video: null, link: "https://vimeo.com/1", poster: null, title: "V" } as PageBlock;
  const upload = { id: "u", type: "video", source: "upload", video: { url: "https://x/a.mp4" }, link: "", poster: null, title: "V" } as PageBlock;

  it("refuses HTML and a video from another site, and only there", () => {
    expect(rules(pageIssues(one(html, youtube, vimeo, upload), { checkout: true }))).toEqual(["pay_page_block", "pay_page_block", "pay_page_block"]);
    expect(pageIssues(one(html, youtube, vimeo, upload))).toEqual([]);
    expect(pageIssues(one(html, youtube), { checkout: false })).toEqual([]);
  });

  it("is refused, not asked about: it can never be acknowledged", () => {
    const issues = pageIssues(one(html), { checkout: true });
    expect(refusedIssues(issues)).toHaveLength(1);
    expect(unacknowledged(issues, ["pay_page_block", issueId(issues[0])])).toHaveLength(1);
  });
});

describe("what publishing makes of the list", () => {
  const issues = pageIssues(one(image(""), image(""), heading(2, "A"), heading(4, "B"), button("Read more", "/x")));

  it("asks about the blocking issues only", () => {
    expect(blockingIssues(issues).map((i) => i.rule)).toEqual(["image_alt", "image_alt"]);
    expect(unacknowledged(issues, undefined)).toHaveLength(2);
  });

  it("takes an acknowledgement by issue or by rule", () => {
    const [first, second] = issues.filter((i) => i.rule === "image_alt");
    expect(unacknowledged(issues, [issueId(first)])).toEqual([second]);
    expect(unacknowledged(issues, ["image_alt"])).toEqual([]);
    expect(unacknowledged(issues, ["contrast"])).toHaveLength(2);
    expect(issueId({ rule: "heading_empty", blockId: null })).toBe("heading_empty:page");
  });

  it("counts each rule for the audit entry, never the text", () => {
    expect(issueCounts(issues)).toEqual([{ rule: "image_alt", count: 2 }, { rule: "heading_order", count: 1 }, { rule: "link_text_generic", count: 1 }]);
    expect(JSON.stringify(issueCounts(issues))).not.toMatch(/Read more/);
  });

  it("groups them for the tab, blocking first", () => {
    const groups = groupIssues(issues);
    expect(groups.map((g) => g.rule)).toEqual(["image_alt", "heading_order", "link_text_generic"]);
    expect(groups[0]).toMatchObject({ title: RULE_TITLE.image_alt, severity: "blocking" });
    expect(groups[0].issues).toHaveLength(2);
    const rulesSeen: PageIssueRule[] = groups.map((g) => g.rule);
    expect(new Set(rulesSeen).size).toBe(rulesSeen.length);
  });

  it("asks for a title on embedded content, which a screen reader names by it", () => {
    const frame = (title: string): PageBlock => ({ id: "f1", type: "html", html: "<p>Hi</p>", title });
    expect(pageIssues(one(frame(""))).map((i) => [i.rule, i.severity])).toEqual([["frame_title", "warning"]]);
    expect(pageIssues(one(frame("Opening hours")))).toEqual([]);
  });

  it("finds nothing wrong with an empty page, or one that is fine", () => {
    expect(pageIssues({ title: "x", rows: [] })).toEqual([]);
    expect(pageIssues(one(heading(1, "Welcome"), text(doc(h(2, "Shipping"), para("We ship in two days. ", undefined), para("Details in our shipping policy", "/shipping"))), image("A parcel"), button("See the shop", "/shop")))).toEqual([]);
  });
});

describe("a footer missing what the law asks (D183)", () => {
  const content = { title: "Footer", rows: [] };

  it("warns, naming what is missing, and is never blocking", () => {
    const issues = pageIssues(content, { footer: { storeId: "s" } });
    const legal = issues.filter((i) => i.rule === "footer_legal");
    expect(legal).toHaveLength(1);
    expect(legal[0].severity).toBe("warning");
    expect(legal[0].message).toContain("business details");
    expect(legal[0].message).toContain("cookies link");
    expect(legal[0].message).toContain("withdrawal link");
    expect(pageIssues(content, { footer: { storeId: null } })[0].message).not.toContain("withdrawal");
    expect(pageIssues(content)).toEqual([]);
  });

  it("is saved anyway", async () => {
    const { siteLayoutProblem } = await import("./site-layout");
    expect(siteLayoutProblem("s", "footer", { ...newPageContent(), rows: [] })).toBeNull();
  });
});

/** The colours the owner's own CSS gives class names (D390): Kaizena Flow's front page shipped at 2.6 to 3.8:1 through them. */
describe("contrast from the owner's CSS", () => {
  const white = { background: { type: "color" as const, color: "#ffffff" } };
  const siteCss = ".green-text{\ncolor:#709900;\n}\n.super-heading.dark-color {\ndisplay:block;\ncolor:#709900;\n}\n.ok{color:#557400}";

  it("checks a span's class in a heading against the row's background", () => {
    const h = heading(2, '<span class="super-heading dark-color">AI Automation</span> Kaizena', {});
    const issues = pageIssues(page(row([col([h])], white)), { siteCss });
    expect(issues.map((i) => [i.rule, i.blockId])).toEqual([["contrast", h.id]]);
    expect(issues[0].message).toContain(".super-heading.dark-color");
    // A class the CSS does not colour, or one that reads, says nothing.
    expect(rules(pageIssues(page(row([col([heading(2, '<span class="ok">Fine</span>')])], white)), { siteCss }))).toEqual([]);
    expect(rules(pageIssues(page(row([col([heading(2, '<span class="dark-color">One class</span>')])], white)), { siteCss }))).toEqual([]);
  });

  it("checks a block's or column's class where the block sets no colour, and the page's CSS after the site's", () => {
    const t = text(doc(para("Words")), { className: "green-text" });
    expect(rules(pageIssues(page(row([col([t])], white)), { siteCss }))).toEqual(["contrast"]);
    expect(rules(pageIssues(page(row([col([text(doc(para("Words")))], { className: "green-text" })], white)), { siteCss }))).toEqual(["contrast"]);
    // The block's own colour wins over owner CSS.
    expect(rules(pageIssues(page(row([col([text(doc(para("Words")), { className: "green-text", ...ink("#171717") })])], white)), { siteCss }))).toEqual([]);
    // The page's own CSS can put it right.
    expect(rules(pageIssues({ ...page(row([col([t])], white)), css: ".green-text{color:#3d5300}" }, { siteCss }))).toEqual([]);
  });

  it("checks against the theme's backgrounds where the part has none", () => {
    const t = text(doc(para("Words")), { className: "ok" });
    const sets = [{ name: "light", text: "#171717", background: "#ffffff" }, { name: "dark", text: "#ededed", background: "#1c1c1c" }];
    const issues = pageIssues(page(row([col([t])])), { siteCss, theme: { sets } });
    expect(issues.map((i) => i.rule)).toEqual(["contrast"]);
    expect(issues[0].message).toContain("dark colours");
  });
});

/** Text on a part's own background is drawn in the theme's colours made for that background (D390), and read so here; a hue turned (D534) too. */
describe("text on a row's own light or dark background", () => {
  const settings = { mode: "auto" as const, light: { text: "#171717", background: "#ffffff" }, dark: { text: "#ededed", background: "#0a0a0a" } };
  const theme = { sets: themeSetsOf(settings) };
  const lightOnly = { sets: themeSetsOf({ ...settings, mode: "light" }) };
  const plain = () => text(doc(para("Words")));
  const gradient = (colors: string[]) => ({ type: "gradient", style: "radial", colors }) as never;

  it("hands the checker the theme's text colour on a light and on a dark part, in every set", () => {
    expect(theme.sets).toEqual([
      { name: "light", text: "#171717", background: "#ffffff", onLight: "#171717", onDark: "#ededed" },
      { name: "dark", text: "#ededed", background: "#0a0a0a", onLight: "#171717", onDark: "#ededed" },
    ]);
  });

  it("reads plain text on a dark colour or gradient as the light text the site draws there, also in a theme that only shows light", () => {
    for (const context of [{ theme }, { theme: lightOnly }]) {
      expect(pageIssues(page(row([col([plain()])], { background: { type: "color", color: "#07051a" } })), context)).toEqual([]);
      expect(pageIssues(page(row([col([plain()])], { background: gradient(["#1d1250", "#0c0828", "#07051a"]) })), context)).toEqual([]);
      // A light part in a site shown dark keeps dark text.
      expect(pageIssues(page(row([col([plain()])], { background: gradient(["#ffffff", "#f5f3ff"]) })), context)).toEqual([]);
    }
  });

  it("takes the colour set of the column's own background before the row's", () => {
    const column = col([plain()], { background: { type: "color", color: "#ffffff" } });
    expect(pageIssues(page(row([column], { background: { type: "color", color: "#07051a" } })), { theme })).toEqual([]);
  });

  it("still finds text that does not read: a gradient from dark to light, and a colour of the text's own", () => {
    // Dark on average, so the text is light: lost where the gradient is pale. No colour set is named, as it reads the same in each.
    const mixed = pageIssues(page(row([col([plain()])], { background: gradient(["#07051a", "#0c0828", "#07051a", "#9ca3af"]) })), { theme });
    expect(mixed.map((i) => i.rule)).toEqual(["contrast"]);
    expect(mixed[0].message).toMatch(/where it is #9ca3af \(\d\.\d:1; aim for 4\.5:1\)\.$/);
    const own = text(doc(para("Words")), ink("#171717"));
    expect(rules(pageIssues(page(row([col([own])], { background: { type: "color", color: "#07051a" } })), { theme }))).toEqual(["contrast"]);
  });

  it("without the made colours (a context built by hand), holds plain text to each set's own, as before", () => {
    const sets = [{ name: "light", text: "#171717", background: "#ffffff" }];
    const issues = pageIssues(page(row([col([plain()])], { background: { type: "color", color: "#07051a" } })), { theme: { sets } });
    expect(issues.map((i) => i.rule)).toEqual(["contrast"]);
    expect(issues[0].message).toContain("light colours");
  });

  it("reads a background in the colours its turned hue draws it in", () => {
    // A white heading on a blue that reads; the same check holds whichever way the hue is turned, as a turn keeps how light it is.
    const white = () => heading(2, "White", ink("#ffffff"));
    for (const backgroundHue of [undefined, -120, 60, 180])
      expect(pageIssues(page(row([col([white()])], { background: { type: "color", color: "#1e3a8a" }, backgroundHue })), { theme })).toEqual([]);
    // The message names the colour as drawn, not as stored.
    const pale = pageIssues(page(row([col([white()])], { background: gradient(["#1e3a8a", "#fde68a"]), backgroundHue: 90 })), { theme });
    expect(pale.map((i) => i.rule)).toEqual(["contrast"]);
    expect(pale[0].message).not.toContain("#fde68a");
  });
});
