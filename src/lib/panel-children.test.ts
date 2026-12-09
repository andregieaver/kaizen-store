import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PageBlockView } from "@/components/page-block";
import { TabsView } from "@/components/tabs-view";

import {
  TABS_CYCLE_MAX,
  TABS_CYCLE_MIN,
  blockText,
  childBlocks,
  holdsPanels,
  mapChildBlocks,
  pageBlocks,
  pageInput,
  tabsCycle,
  type AccordionBlock,
  type AppPreviewBlock,
  type ButtonBlock,
  type PageBlock,
  type PageContent,
  type PageRow,
  type RichTextDoc,
  type TabsBlock,
} from "./page-content";
import { findBlock, insertChild, newBlock, removeBlock } from "./page-rows";
import { blockTextFields } from "./page-translation";

/** Tabs and accordion sections holding components as an FAQ's answers do (D208), and tabs that move on by themselves. */

const doc = (text: string): RichTextDoc => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const button = (id: string, label = "Start"): ButtonBlock => ({ id, type: "button", label, href: "/sign-up" });
const preview = (id: string): AppPreviewBlock => ({
  id,
  type: "appPreview",
  frame: "card",
  bar: "",
  sideTitle: "",
  side: [],
  parts: [{ id: `${id}-chat`, kind: "chat", title: "AI manager", messages: [{ id: `${id}-m1`, text: "Shall I start the sale?", mine: false }] }],
  alt: "The AI manager asks before it starts a sale.",
});
const tabs = (children: PageBlock[] = [preview("p1")], extra: Partial<TabsBlock> = {}): TabsBlock => ({
  id: "tabs",
  type: "tabs",
  items: [
    { id: "t1", title: "Ask me first", body: doc("Every change waits for your yes."), blocks: children },
    { id: "t2", title: "Just do it", body: doc("It gets on with it.") },
  ],
  ...extra,
});
const accordion = (children: PageBlock[] = [button("b1")]): AccordionBlock => ({
  id: "acc",
  type: "accordion",
  items: [{ id: "s1", title: "Delivery", body: doc("Two days."), blocks: children }],
});
const rows = (block: PageBlock): PageRow[] => [{ id: "r1", type: "row", layout: "1", columns: [{ id: "c1", blocks: [block] }] }];
const page = (block: PageBlock): PageContent => ({
  title: "Home",
  slug: "home",
  thumbnail: null,
  seo: { title: "", description: "" },
  searchEngines: true,
  aiAssistants: true,
  categories: [],
  tags: [],
  rows: rows(block),
});
let n = 0;
const newId = () => `n${++n}`;

describe("tabs and accordion sections hold components (D208)", () => {
  it("are panels, whose components every walker of the page sees", () => {
    expect([tabs(), accordion()].every(holdsPanels)).toBe(true);
    expect(childBlocks(tabs()).map((b) => b.id)).toEqual(["p1"]);
    expect(pageBlocks(page(accordion())).map((b) => b.id)).toContain("b1");
    const relabelled = mapChildBlocks(accordion(), (child) => ({ ...child, className: "x" }));
    expect(childBlocks(relabelled)[0].className).toBe("x");
    expect(blockText(tabs())).toContain("Shall I start the sale?");
  });

  it("are found, added and taken out in their panel, of the kinds a panel holds", () => {
    expect(findBlock(rows(tabs()), "p1")?.parent).toEqual({ blockId: "tabs", itemId: "t1" });
    const at = { blockId: "tabs", itemId: "t2" };
    expect(insertChild(rows(tabs()), at, newBlock("contentGrid", newId), 0)).toEqual(rows(tabs()));
    const added = insertChild(rows(tabs()), at, newBlock("appPreview", newId), 0);
    expect((added[0].columns[0].blocks[0] as TabsBlock).items[1].blocks?.map((b) => b.type)).toEqual(["appPreview"]);
    const removed = removeBlock(rows(accordion()), "b1");
    expect((removed[0].columns[0].blocks[0] as AccordionBlock).items[0].blocks).toBeUndefined();
  });

  it("are saved, and refused when they would move or are of another kind", () => {
    expect(pageInput.safeParse(page(tabs())).success).toBe(true);
    expect(pageInput.safeParse(page(accordion())).success).toBe(true);
    expect(pageInput.safeParse(page(tabs([{ ...button("b1"), motion: { enter: { effect: "fade" } } } as PageBlock]))).success).toBe(false);
    expect(pageInput.safeParse(page(accordion([{ id: "g1", type: "contentGrid", source: { type: "pages" }, categories: [], tags: [] } as unknown as PageBlock]))).success).toBe(false);
  });

  it("are translated in their places, labelled by their panel", () => {
    const fields = blockTextFields(tabs([button("b1")]));
    expect(fields.find((f) => f.key === "block.b1.label")?.label).toBe("Tab 1: Button text");
    expect(blockTextFields(accordion()).find((f) => f.key === "block.b1.label")?.label).toBe("Section 1: Button text");
  });

  it("are drawn under the panel's text", () => {
    const html = renderToStaticMarkup(createElement(PageBlockView, { block: accordion() }));
    expect(html).toMatch(/Two days\.[\s\S]*kz-panel-parts[\s\S]*Start/);
    expect(html).not.toContain("kz-answer-parts");
  });
});

describe("tabs that move on by themselves", () => {
  it("keep their seconds whole and inside the limits", () => {
    expect(tabsCycle(1)).toBe(TABS_CYCLE_MIN);
    expect(tabsCycle(99)).toBe(TABS_CYCLE_MAX);
    expect(tabsCycle(6.4)).toBe(6);
    expect(tabsCycle(Number.NaN)).toBe(6);
    expect(pageInput.safeParse(page(tabs(undefined, { cycle: 6 }))).success).toBe(true);
    expect(pageInput.safeParse(page(tabs(undefined, { cycle: 1 }))).success).toBe(false);
  });

  it("draw every panel, and no moving line until the browser says motion is welcome", () => {
    const html = renderToStaticMarkup(
      createElement(TabsView, { titles: ["Ask me first", "Just do it"], look: "underline", align: "start", cycle: 6, panels: ["One", "Two"] }),
    );
    expect(html).toContain("One");
    expect(html).toContain("Two");
    expect(html).not.toMatch(/<[^>]*\sdata-tab-cycle=/);
    expect(html).not.toMatch(/<[^>]*\sdata-tabs-cycle=/);
    // The line's CSS rides with tabs that can move on, not in the stylesheet every page loads.
    expect(html).toMatch(/^<style[^>]*data-href="kz-tab-cycle"[^>]*>@keyframes kz-tab-cycle/);
    // Every panel in one cell, the second unseen rather than taken out, so the block keeps its tallest panel's height.
    expect(html).toContain('<div class="grid">');
    expect(html.match(/role="tabpanel"[^>]*class="[^"]*col-start-1 row-start-1[^"]*"/g)).toHaveLength(2);
    expect(html).toMatch(/role="tabpanel"[^>]*class="[^"]*row-start-1 invisible"[^>]*>Two/);
    expect(html).not.toMatch(/role="tabpanel"[^>]*hidden/);
    // Without moving on, the others are hidden as before.
    const still = renderToStaticMarkup(createElement(TabsView, { titles: ["A", "B"], look: "underline", align: "start", panels: ["One", "Two"] }));
    expect(still).not.toContain('class="grid"');
    expect(still).toMatch(/role="tabpanel"[^>]*hidden=""[^>]*>Two/);
  });
});
