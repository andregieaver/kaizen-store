import { SLIDE_LIMITS } from "./courses-model";
import { richTextPlain, type BlockNode, type InlineNode, type RichTextDoc } from "./rich-text-doc";

export { SLIDE_LIMITS };

/**
 * A lesson's slides (D1002, `docs/courses.md`): the lesson cut into parts at its headings, one slide a part (its title and a few short
 * points), and the owner's own slides written as an outline. The reading aloud (D1001) is cut at the same parts, so a slide turns when the
 * voice reaches its part. Pure: no I/O, used by the admin, the site and the AI manager's tool alike.
 */

export type Slide = { title: string; points: string[] };

/** A part of a lesson: the lesson's title and what comes before its first heading, then each heading (level 2 or 3) and what follows it. */
type Part = { title: string; blocks: BlockNode[] };

const inlineText = (nodes: InlineNode[] = []) => nodes.map((node) => (node.type === "text" ? node.text : " ")).join("").replace(/\s+/g, " ").trim();

function partsOf(title: string, body: RichTextDoc): Part[] {
  const parts: Part[] = [{ title: title.replace(/\s+/g, " ").trim(), blocks: [] }];
  for (const block of body.content) {
    const heading = block.type === "heading" && block.attrs.level <= 3 ? inlineText(block.content) : "";
    if (heading) parts.push({ title: heading, blocks: [block] });
    else parts[parts.length - 1].blocks.push(block);
  }
  return parts;
}

/** The words of each part, line by line, as the reading takes them: joined, they are `narrationScript()`'s lines, in order. */
export function lessonPartLines(title: string, body: RichTextDoc): string[][] {
  return partsOf(title, body).map((part, i) => {
    const lines = richTextPlain({ type: "doc", content: part.blocks })
      .split("\n")
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    return i === 0 ? [part.title, ...lines].filter(Boolean) : lines;
  });
}

/** Text cut to `max` characters at a word, with an ellipsis when cut. */
function cut(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const at = clean.lastIndexOf(" ", max - 1);
  return `${clean.slice(0, at > max / 2 ? at : max - 1).trimEnd()}…`;
}

const firstSentence = (text: string) => text.split(/(?<=[.!?…])\s+/)[0] ?? text;

/** A part's points: its lists' items where it has a list, else the first sentence of each paragraph. */
function pointsOf(blocks: BlockNode[]): string[] {
  const items: string[] = [];
  const paragraphs: string[] = [];
  const walk = (nodes: BlockNode[]) => {
    for (const node of nodes) {
      if (node.type === "bulletList" || node.type === "orderedList") {
        for (const item of node.content) items.push(richTextPlain({ type: "doc", content: item.content }).replace(/\s+/g, " ").trim());
      } else if (node.type === "paragraph") {
        const text = inlineText(node.content);
        if (text) paragraphs.push(firstSentence(text));
      } else if (node.type === "blockquote") walk(node.content);
    }
  };
  walk(blocks);
  const points = (items.filter(Boolean).length > 0 ? items : paragraphs).filter(Boolean);
  return points.slice(0, items.length > 0 ? SLIDE_LIMITS.points : 4).map((point) => cut(point, SLIDE_LIMITS.point));
}

/** The lesson's slides made from its text: one a part, at most `SLIDE_LIMITS.slides`. */
export function slidesFromText(title: string, body: RichTextDoc): Slide[] {
  return partsOf(title, body)
    .slice(0, SLIDE_LIMITS.slides)
    .map((part) => ({ title: cut(part.title, SLIDE_LIMITS.title), points: pointsOf(part.blocks) }));
}

/** The slides as an outline the owner edits: a slide's title on its first line, its points under it with a dash, a blank line between. */
export function slidesOutline(slides: readonly Slide[]): string {
  return slides.map((slide) => [slide.title, ...slide.points.map((point) => `- ${point}`)].join("\n")).join("\n\n");
}

export type SlidesProblem = "empty" | "too_many" | "title" | "points" | "point";

/**
 * The outline read back as slides: blank lines part the slides; a slide's first line is its title (a leading `#` dropped), each line under it
 * a point (a leading dash, star, bullet or number dropped). Refused past the limits rather than cut, so nothing the owner wrote is lost.
 */
export function parseSlidesOutline(outline: string): { ok: true; slides: Slide[] } | { ok: false; problem: SlidesProblem } {
  const blocks = outline
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split("\n")
        .map((line) => line.replace(/\s+/g, " ").trim())
        .filter(Boolean),
    )
    .filter((lines) => lines.length > 0);
  if (blocks.length === 0) return { ok: false, problem: "empty" };
  if (blocks.length > SLIDE_LIMITS.slides) return { ok: false, problem: "too_many" };
  const slides: Slide[] = [];
  for (const [first, ...rest] of blocks) {
    const title = first.replace(/^#+\s*/, "").trim();
    if (!title || title.length > SLIDE_LIMITS.title) return { ok: false, problem: "title" };
    const points = rest.map((line) => line.replace(/^(?:[-*•–]|\d+[.)])\s*/, "").trim()).filter(Boolean);
    if (points.length > SLIDE_LIMITS.points) return { ok: false, problem: "points" };
    if (points.some((point) => point.length > SLIDE_LIMITS.point)) return { ok: false, problem: "point" };
    slides.push({ title, points });
  }
  return { ok: true, slides };
}

/** Slides as stored (`course_lessons.slides`), read back; anything else is none (the lesson's text makes them). */
export function readSlides(value: unknown): Slide[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > SLIDE_LIMITS.slides) return null;
  const slides: Slide[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const { title, points } = item as { title?: unknown; points?: unknown };
    if (typeof title !== "string" || !title.trim() || !Array.isArray(points) || points.length > SLIDE_LIMITS.points) return null;
    if (!points.every((point): point is string => typeof point === "string")) return null;
    slides.push({ title: title.slice(0, SLIDE_LIMITS.title), points: points.map((point) => point.slice(0, SLIDE_LIMITS.point)) });
  }
  return slides;
}

/** A reading's parts as stored (`course_narrations.marks`): seconds from 0, rising; anything else is none. */
export function readMarks(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > SLIDE_LIMITS.slides + 1) return null;
  if (!value.every((mark): mark is number => typeof mark === "number" && Number.isFinite(mark) && mark >= 0)) return null;
  return value.every((mark, i) => i === 0 || mark >= value[i - 1]) ? value : null;
}

/**
 * When each slide's part begins in the reading, in seconds, or null: the reading's parts (`marks`) must be the slides' count, so a lesson
 * whose own slides are fewer or more than its parts turns its slides by hand.
 */
export function slideTimes(slides: readonly Slide[], marks: readonly number[] | null): number[] | null {
  if (!marks || marks.length !== slides.length || marks.length < 2) return null;
  return [...marks];
}

/** The slide the reading is at, `at` seconds in: the last whose part began. */
export function slideAt(times: readonly number[], at: number): number {
  let index = 0;
  for (let i = 0; i < times.length; i++) if (times[i] <= at + 0.05) index = i;
  return index;
}
