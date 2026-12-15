import { describe, expect, it } from "vitest";

import { narrationScript } from "./narration";
import type { BlockNode, RichTextDoc } from "./rich-text-doc";
import { lessonPartLines, parseSlidesOutline, readMarks, readSlides, slideAt, SLIDE_LIMITS, slidesFromText, slidesOutline, slideTimes, type Slide } from "./slides";

const text = (t: string) => [{ type: "text" as const, text: t }];
const p = (t: string): BlockNode => ({ type: "paragraph", content: text(t) });
const h = (t: string, level: 2 | 3 | 4 = 2): BlockNode => ({ type: "heading", attrs: { level }, content: text(t) });
const list = (...items: string[]): BlockNode => ({ type: "bulletList", content: items.map((item) => ({ type: "listItem", content: [p(item)] })) });

const lesson: RichTextDoc = {
  type: "doc",
  content: [
    p("I dette kurset går du fra bønne til kopp. Alt du trenger er en kvern."),
    p("Hver leksjon ender med én ting å prøve."),
    h("Bønnene"),
    p("Arabica   og robusta smaker ulikt. Robusta er bitrere."),
    list("Lys brenning", "Mørk brenning"),
    h("Detaljer", 4),
    p("En underoverskrift blir ikke et eget lysbilde."),
    h("Malingen", 3),
    { type: "blockquote", content: [p("Mal rett før du brygger! Ellers mister du smak.")] },
    { type: "horizontalRule" },
    h("   "),
    p("Et avsnitt under en tom overskrift."),
  ],
};

describe("a lesson's slides (D1002)", () => {
  it("cuts the lesson where its reading is cut: the title and what comes before the first heading, then each heading of level 2 or 3", () => {
    const parts = lessonPartLines(" Kaffe 101 ", lesson);
    expect(parts.map((part) => part[0])).toEqual(["Kaffe 101", "Bønnene", "Malingen"]);
    // Joined, the parts are what the voice reads, line for line: the reading's hash and words do not change with slides.
    expect(parts.flat().join("\n")).toBe(narrationScript(" Kaffe 101 ", lesson));
  });

  it("makes a slide of each part: its lists' items as points, else each paragraph's first sentence", () => {
    expect(slidesFromText("Kaffe 101", lesson)).toEqual([
      { title: "Kaffe 101", points: ["I dette kurset går du fra bønne til kopp.", "Hver leksjon ender med én ting å prøve."] },
      { title: "Bønnene", points: ["Lys brenning", "Mørk brenning"] },
      { title: "Malingen", points: ["Mal rett før du brygger!", "Et avsnitt under en tom overskrift."] },
    ]);
    expect(slidesFromText("Tom", { type: "doc", content: [{ type: "paragraph" }] })).toEqual([{ title: "Tom", points: [] }]);
  });

  it("keeps slides short: six list items, four sentences, long words cut at a word with an ellipsis, thirty slides", () => {
    const long = `${"ord ".repeat(80)}slutt`;
    const [first] = slidesFromText("T", { type: "doc", content: [list(...Array.from({ length: 9 }, (_, i) => `punkt ${i}`)), p(long)] });
    expect(first.points).toHaveLength(SLIDE_LIMITS.points);
    const [second] = slidesFromText("T", { type: "doc", content: Array.from({ length: 7 }, () => p(long)) });
    expect(second.points).toHaveLength(4);
    expect(second.points[0].length).toBeLessThanOrEqual(SLIDE_LIMITS.point);
    expect(second.points[0]).toMatch(/ord…$/);
    const many = slidesFromText("T", { type: "doc", content: Array.from({ length: 40 }, (_, i) => h(`Del ${i}`)) });
    expect(many).toHaveLength(SLIDE_LIMITS.slides);
  });

  it("writes the slides as an outline and reads the same slides back", () => {
    const slides: Slide[] = [
      { title: "Kaffe 101", points: ["Fra bønne til kopp"] },
      { title: "Uten punkter", points: [] },
      { title: "Bønnene", points: ["Arabica", "Robusta"] },
    ];
    const outline = slidesOutline(slides);
    expect(outline).toBe("Kaffe 101\n- Fra bønne til kopp\n\nUten punkter\n\nBønnene\n- Arabica\n- Robusta");
    expect(parseSlidesOutline(outline)).toEqual({ ok: true, slides });
  });

  it("reads an outline as a person writes it: a # before the title, stars, bullets and numbers before points, Windows line ends, extra blank lines", () => {
    expect(parseSlidesOutline("\r\n# Første\r\n* en\r\n• to\r\n\r\n\r\n\r\n2) Andre\n1. tre\n   fire  ")).toEqual({
      ok: true,
      slides: [
        { title: "Første", points: ["en", "to"] },
        { title: "2) Andre", points: ["tre", "fire"] },
      ],
    });
  });

  it("refuses an outline past the limits rather than cutting what the owner wrote", () => {
    expect(parseSlidesOutline("  \n\n ")).toEqual({ ok: false, problem: "empty" });
    expect(parseSlidesOutline(Array.from({ length: 31 }, (_, i) => `S ${i}`).join("\n\n"))).toEqual({ ok: false, problem: "too_many" });
    expect(parseSlidesOutline(`${"x".repeat(121)}\n- a`)).toEqual({ ok: false, problem: "title" });
    expect(parseSlidesOutline("#\n- a")).toEqual({ ok: false, problem: "title" });
    expect(parseSlidesOutline(`T\n${"- p\n".repeat(7)}`)).toEqual({ ok: false, problem: "points" });
    expect(parseSlidesOutline(`T\n- ${"x".repeat(201)}`)).toEqual({ ok: false, problem: "point" });
  });

  it("reads stored slides and a reading's parts back, and anything else as none", () => {
    expect(readSlides([{ title: "A", points: ["b"] }])).toEqual([{ title: "A", points: ["b"] }]);
    for (const bad of [null, [], {}, [{ title: "", points: [] }], [{ title: "A" }], [{ title: "A", points: [1] }], "x"]) expect(readSlides(bad)).toBeNull();
    expect(readMarks([0, 3.5, 9])).toEqual([0, 3.5, 9]);
    for (const bad of [null, [], [0, 5, 2], [-1], ["1"], [Number.NaN]]) expect(readMarks(bad)).toBeNull();
  });

  it("turns the slides with the reading only where its parts are as many as the slides, at the last part begun", () => {
    const slides: Slide[] = [{ title: "A", points: [] }, { title: "B", points: [] }, { title: "C", points: [] }];
    expect(slideTimes(slides, [0, 12.4, 30])).toEqual([0, 12.4, 30]);
    expect(slideTimes(slides, [0, 12.4])).toBeNull();
    expect(slideTimes(slides, null)).toBeNull();
    expect(slideTimes(slides.slice(0, 1), [0])).toBeNull();
    const times = [0, 12.4, 30];
    expect([0, 12.3, 12.38, 29.9, 31, 500].map((at) => slideAt(times, at))).toEqual([0, 0, 1, 1, 2, 2]);
  });
});
