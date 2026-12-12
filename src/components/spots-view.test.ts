import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { blockShowsUnbound as blockShows, blockText, pageBlockUnion, SPOTS_MAX, type SpinBlock, type SpotsBlock } from "@/lib/page-content";
import { spinFrame, spinStep } from "@/lib/spin";
import { spotIds } from "@/lib/spots";

import { SpinView } from "./spin-view";
import { SpotsView } from "./spots-view";

const picture = { url: "https://example.com/room.jpg", width: 1600, height: 900, alt: "A living room" };

const shoppable = (patch: Partial<SpotsBlock> = {}): SpotsBlock => ({
  id: "b1",
  type: "spots",
  image: picture,
  spots: [
    { id: "s1", x: 20, y: 40, productId: "4b8f8d1e-5b8b-4d7a-9b62-1f0c8a7e5d11", title: "", text: "" },
    { id: "s2", x: 70, y: 60, productId: null, title: "Hand made", text: "Woven in Bergen.", href: "/about" },
    { id: "s3", x: 50, y: 50, productId: "0a4a1c55-2f55-4f4e-8a8c-3cf2b9d0b7aa", title: "", text: "" },
  ],
  ...patch,
});

const spinning = (count: number, patch: Partial<SpinBlock> = {}): SpinBlock => ({
  id: "p1",
  type: "spin",
  frames: Array.from({ length: count }, (_, i) => ({ url: `https://example.com/${i + 1}.jpg`, width: 800, height: 800 })),
  alt: "A blue teapot",
  ...patch,
});

describe("a shoppable picture (D964)", () => {
  it("draws a spot for each product with a card and each note, each opening its own card", () => {
    const html = renderToStaticMarkup(
      createElement(SpotsView, { block: shoppable(), cards: { s1: { name: "Wool throw", price: "kr 899", href: "/s/demo/no/p/throw", picture: null } } }),
    );
    const one = spotIds("b1", "s1");
    expect(html).toContain(`popoverTarget="${one.popover}"`);
    expect(html).toContain(`id="${one.popover}"`);
    expect(html).toContain("Wool throw");
    expect(html).toContain("kr 899");
    expect(html).toContain('href="/s/demo/no/p/throw"');
    // The note, with its own link.
    expect(html).toContain("Woven in Bergen.");
    expect(html).toContain('href="/about"');
    // A product the server found no card for (gone, or not sold here) is not drawn.
    expect(html).not.toContain(spotIds("b1", "s3").popover);
    expect(html.match(/popover="auto"/g)).toHaveLength(2);
  });

  it("draws nothing without a picture, and keeps its words for the page's text and search", () => {
    expect(renderToStaticMarkup(createElement(SpotsView, { block: shoppable({ image: null }) }))).toBe("");
    expect(blockShows(shoppable({ image: null }))).toBe(false);
    expect(blockText(shoppable())).toContain("Woven in Bergen.");
  });

  it("keeps at most eight spots, each on the picture, and a product only by its id", () => {
    const many = { ...shoppable(), spots: Array.from({ length: SPOTS_MAX + 1 }, (_, i) => ({ id: `s${i}`, x: 1, y: 1, productId: null, title: "x", text: "" })) };
    expect(pageBlockUnion.safeParse(many).success).toBe(false);
    expect(pageBlockUnion.safeParse({ ...shoppable(), spots: [{ id: "a", x: 120, y: 1, productId: null, title: "", text: "" }] }).success).toBe(false);
    expect(pageBlockUnion.safeParse({ ...shoppable(), spots: [{ id: "a", x: 1, y: 1, productId: "not-a-product", title: "", text: "" }] }).success).toBe(false);
    expect(pageBlockUnion.safeParse({ ...shoppable(), spots: [{ id: "a", x: 1, y: 1, productId: null, title: "", text: "", href: "javascript:alert(1)" }] }).success).toBe(false);
    expect(pageBlockUnion.safeParse(shoppable()).success).toBe(true);
  });
});

describe("spin the product (D964)", () => {
  it("turns one photo for each step of a drag, round and round, either way", () => {
    expect(spinFrame(0, 0, 10, 24)).toBe(0);
    expect(spinFrame(0, 35, 10, 24)).toBe(3);
    expect(spinFrame(0, -15, 10, 24)).toBe(23);
    expect(spinFrame(22, 50, 10, 24)).toBe(3);
    expect(spinFrame(0, 35, 10, 24, true)).toBe(21);
    expect(spinFrame(5, 35, 0, 24)).toBe(0);
    // A whole turn as the pointer crosses the picture once, at least two pixels a photo.
    expect(spinStep(720, 36)).toBe(20);
    expect(spinStep(100, 72)).toBe(2);
  });

  it("is a slider a keyboard turns, its photos loading together as it nears", () => {
    const html = renderToStaticMarkup(createElement(SpinView, { block: spinning(12) }));
    expect(html).toContain('role="slider"');
    expect(html).toContain('aria-valuemax="12"');
    expect(html).toContain("A blue teapot");
    expect(html.match(/<img/g)).toHaveLength(12);
    expect(html.match(/class="kz-spin-frame kz-spin-on"/g)).toHaveLength(1);
    // All wait until the part nears the screen, then all load at once: each is in view, under the one shown.
    expect(html.match(/loading="lazy"/g)).toHaveLength(12);
  });

  it("is one picture with one photo, and keeps between two and 72", () => {
    expect(renderToStaticMarkup(createElement(SpinView, { block: spinning(1) }))).toContain('role="img"');
    expect(pageBlockUnion.safeParse(spinning(73)).success).toBe(false);
    expect(pageBlockUnion.safeParse(spinning(36)).success).toBe(true);
    expect(blockShows(spinning(0))).toBe(false);
    expect(blockText(spinning(3))).toContain("A blue teapot");
  });
});
