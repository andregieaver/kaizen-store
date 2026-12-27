// What a work is made of, how old it is and what it comes framed in, as far as its product says (D1080): what the frame that suits it goes by (`framing.ts`). It is read once for every
// language: from the standard category and its attributes (D327), whose numbers are the same everywhere, and from the words of the store's own language. Pure.

import { saysFlat, saysPainted } from "./said";

/** What is known of a work's making; whatever its product leaves unsaid is left out, and nothing at all is said of most goods that are no works of art. */
export interface Made {
  /** What it is on: a cloth on its stretcher, a board, or paper, as a print and a photograph are. */
  on?: "canvas" | "board" | "paper";
  /** The year it was made, where that is before the last war ended. */
  year?: number;
  /** What its product says of its frame: none, one a canvas stands free in, or what it is made of. */
  frame?: "none" | "floating" | "gold" | "metal" | "wood";
  /** It lies in a mount. */
  mount?: true;
  /** The same for the works of one set, which hang in the same frame: told by a title that differs from another's by a number alone. */
  set?: string;
}

/** What the server knows of a product. `attributes`: an attribute's number to the numbers of its values. `words`: its title, and how its description begins. */
export interface Told { title: string; words: string; category: string | null; attributes: Readonly<Record<string, readonly number[]>> }

// The standard taxonomy's own numbers (`src/data/product-taxonomy/`), which stay the same from release to release; `made.test.ts` holds each to its name.
export const TAXONOMY = {
  paintings: "hg-3-4-2-4",
  posters: "hg-3-4-2-1",
  /** Posters, prints and photographs. */
  sheets: ["hg-3-4-2-1", "hg-3-4-2-2", "hg-3-4-2-5"],
  material: { id: 4, canvas: [605, 60], paper: [548], board: [1853, 899, 625, 773] },
  medium: { id: 3428, thin: [26248, 26256, 26257, 26258, 26260, 26263, 26266, 26270], thick: [26244, 26246, 26247, 26252, 26253, 26254, 26262, 26265, 26267, 26268, 26269] },
  method: { id: 2372, printed: [15140, 15141, 15142] },
  style: { id: 3137, none: [7893, 7887, 24015], wrapped: [7887, 24015], floating: [7885], matted: [7888], ornate: [7889] },
  frame: { id: 2796, gold: [20451, 20452], metal: [20449, 20453, 20455, 20456], wood: [20457] },
  authenticity: { id: 3430, copy: [26299] },
} as const;

const CANVAS = /(^|[^\p{L}])(canvas|lerret|leinwand|kanvas|lærred|kangas|toile|lienzo|t[eé]la(?!\p{L})|doek(?!\p{L})|duk(?!\p{L})|pl[aá]tn|pł[oó]tn|linen(?!\p{L})|lin(?!\p{L}))/iu;
const ON_PAPER = /(^|[^\p{L}])(?:on|på|auf|sur|su|op|sobre|em|na)\s+(?:\p{L}+\s+){0,2}(?:paper|papir|papper|papier|carta|papel|paperi)(?!board)/iu;
const PAPER = /(^|[^\p{L}])(pastel(?!l?farg|l? colou?r)|goua[cs]h|guasj|draw(?:ing|n)(?!\p{L})|tegning|teckning|zeichnung|dessin(?!\p{L})|charcoal|kulltegn|ink on)/iu;
const BOARD = /(^|[^\p{L}])((?:on|på|auf|sur|su|op)\s+(?:\p{L}+\s+)?(?:board|panel|cardboard|copper|wood|hardboard|masonite|plate|plade|treplate|holz|tavola|bois|kryssfin|mdf|pannå|hout))/iu;
/** Printed not long ago, whatever year its picture is from. */
const NEW = /poster|plak[aá]t|affiche|juliste|gicl[eé]e|reproduc|reproduk|repro(?!\p{L})|kunstdruck|kunsttrykk|konsttryck|art prints?|fine art|canvas print|leinwanddruck|lerretstrykk/iu;
/** Oil sketches on paper were laid down on canvas or board by their first owners, and hang framed as paintings: before this year paper that is painted on counts as a board. */
const SKETCHED = 1915;
/** A year ("1889", "1850s"), and no size, weight, price or part of a longer number. */
const YEAR = /(?<![\p{L}\d×]|\d[.,])(1[4-9]\d\d)s?(?![\p{L}\d]|[.,]\d|\s*(?:x|×|g|kg|ml|cl|mm|cm|m|px|w|kr|nok|sek|dkk|eur|usd|gsm|dpi|stk|pcs)(?!\p{L})|\s*[€$£])/iu;
const LAST = 1945;

/** A title without the number that tells one of a set from the next: "Tide II" and "Tide III" are "tide". */
const stemOf = (title: string): string => title.toLowerCase().replace(/[\s,.:;()–-]*(?:(?:no|nr|nº)\.?\s*|#\s*)?(?:\d{1,3}|[ivx]{1,4}|[a-h]|left|right|venstre|høyre|links|rechts)?[\s.)]*$/u, "").trim();

/** A short name for a text, the same wherever it is worked out. */
export function shortName(text: string): string {
  let hash = 2166136261;
  for (const letter of text) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619);
  return (hash >>> 0).toString(36);
}

function one({ title, words, category, attributes }: Told): Made {
  const said = [title, words], { material, medium, method, style, frame, authenticity } = TAXONOMY;
  const has = ({ id }: { id: number }, values: readonly number[]) => (attributes[String(id)] ?? []).some((value) => values.includes(value));
  const sheet = (TAXONOMY.sheets as readonly (string | null)[]).includes(category);
  const thick = has(medium, medium.thick) || saysPainted(said) || (category === TAXONOMY.paintings && !has(medium, medium.thin));
  const thin = has(medium, medium.thin) || has(method, method.printed) || has(material, material.paper) || sheet || saysFlat(said) || PAPER.test(said.join("\n"));
  const on: Made["on"] = ON_PAPER.test(said.join("\n")) || (has(material, material.paper) && !has(material, material.canvas)) ? "paper"
    : has(material, material.canvas) && (thick || thin) || has(style, style.wrapped) || ((thick || thin) && CANVAS.test(said.join("\n"))) ? "canvas"
      : thick && (has(material, material.board) || BOARD.test(said.join("\n"))) ? "board"
        : thin ? "paper" : thick ? "canvas" : undefined;
  const told = on && category !== TAXONOMY.posters && !has(authenticity, authenticity.copy) && !NEW.test(said.join("\n")) ? Number(YEAR.exec(said.join("\n"))?.[1] ?? NaN) : NaN;
  const its: Made["frame"] = has(style, style.none) ? "none" : has(style, style.floating) ? "floating" : has(frame, frame.gold) || has(style, style.ornate) ? "gold" : has(frame, frame.metal) ? "metal" : has(frame, frame.wood) ? "wood" : undefined;
  const year = told <= LAST ? told : NaN, laid = on === "paper" && saysPainted(said) && year < SKETCHED;
  return { ...(on ? { on: laid ? ("board" as const) : on } : {}), ...(year <= LAST ? { year } : {}), ...(its ? { frame: its } : {}), ...(has(style, style.matted) ? { mount: true as const } : {}) };
}

/** What each of a showroom's works is made of, as its product says; undefined where nothing is known of it. */
export function madeOf(works: readonly Told[]): (Made | undefined)[] {
  const stems = works.map(({ title }) => stemOf(title));
  return works.map((work, i) => {
    const alike = stems[i] !== "" && stems.some((stem, k) => k !== i && stem === stems[i]);
    const made: Made = { ...one(work), ...(alike ? { set: shortName(stems[i]) } : {}) };
    return Object.keys(made).length > 0 ? made : undefined;
  });
}
