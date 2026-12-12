import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MOST_WORDS, TURNS_CSS, turnKeyframes } from "@/lib/heading-turns";
import { HEADING_TURNS_MAX, blockText, headingTurns, pageBlockUnion, type HeadingBlock } from "@/lib/page-content";
import { mapBlockTexts } from "@/lib/page-translation";

import { PageBlockView } from "./page-block";

const heading = (patch: Partial<HeadingBlock> = {}): HeadingBlock => ({ id: "h", type: "heading", level: 2, text: "We make", second: "shoes", turns: ["bags", " ", "hats"], ...patch });
const draw = (block: HeadingBlock) => renderToStaticMarkup(createElement(PageBlockView, { block }));

describe("a heading's words that take turns (D963)", () => {
  it("take turns with the second part, skipping empty words, and only with a second part", () => {
    expect(headingTurns(heading())).toEqual(["shoes", "bags", "hats"]);
    expect(headingTurns(heading({ second: undefined }))).toEqual([]);
    expect(headingTurns(heading({ turns: [" "] }))).toEqual([]);
  });

  it("are one heading to a screen reader, every word once, and sit on one another for the eye", () => {
    const html = draw(heading({ turnSeconds: 4 }));
    expect(html).toContain('<span class="sr-only">shoes, bags, hats</span>');
    expect(html).toMatch(/<span aria-hidden="true" class="kz-turns" data-n="3" style="--kz-turn-t:4s">/);
    expect(html.match(/--i:\d/g)).toEqual(["--i:0", "--i:1", "--i:2"]);
    // Without other words the second part is drawn as it was.
    expect(draw(heading({ turns: undefined }))).not.toContain("kz-turns");
  });

  it("show only the first word with less motion, and each word its share of the cycle otherwise", () => {
    const [still, moving] = TURNS_CSS.split("@media (prefers-reduced-motion:no-preference){");
    expect(still).toContain(".kz-turns>span+span{visibility:hidden}");
    expect(moving).toContain(".kz-turns>span+span{visibility:visible}");
    expect(moving).toContain('.kz-turns[data-n="6"]{--kz-turn-n:6;--kz-turn-k:kz-turn-6}');
    // A cycle for every count of words a heading can have: the second part and its others.
    expect(MOST_WORDS).toBe(HEADING_TURNS_MAX + 1);
    // Two words: each is whole from 4 % to 46 % of the cycle and gone at half.
    expect(turnKeyframes(2)).toBe("@keyframes kz-turn-2{0%{opacity:0;translate:0 .45em}4%,46%{opacity:1;translate:0 0}50%,100%{opacity:0;translate:0 -.45em}}");
  });

  it("are the page's words, translated as the second part is, and keep to their limits", () => {
    expect(blockText(heading())).toBe("We make shoes bags hats");
    const keys: string[] = [];
    mapBlockTexts(heading(), (key, value) => (keys.push(key), value));
    expect(keys).toEqual(expect.arrayContaining(["block.h.turns.0", "block.h.turns.2"]));
    expect(pageBlockUnion.safeParse(heading()).success).toBe(true);
    expect(pageBlockUnion.safeParse(heading({ turns: ["a", "b", "c", "d", "e", "f"] })).success).toBe(false);
    expect(pageBlockUnion.safeParse(heading({ turnSeconds: 2.5 })).success).toBe(false);
  });
});
