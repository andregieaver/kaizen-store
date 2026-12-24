// The typeface of a room's labels in its photoreal look (D1080), where the store has none of its own. A device's plain sans-serif is known at once for a computer's default, and on a card half
// a metre away nothing says so sooner that nobody printed it. Museums set theirs in Garamond as often as in anything: this is EB Garamond, upright and italic, cut down to the letters of the
// languages that are written in Latin ones. Its files lie in `public/showroom/type` with their licence, and come only with the look, before the cards are painted.

import { TYPE_BASE } from "./options";

/** What the page calls it. */
export const LABEL_FACE = "Showroom Label";
/** Its files, and which letters each has: the second two are fetched only by a room that has such a letter on one of its labels. */
const LATIN = "U+0020-007E, U+00A0-00FF, U+0131, U+0152-0153, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2032-2033, U+2039-203A, U+20AC, U+2122, U+2212";
const BEYOND = "U+0100-0130, U+0132-0151, U+0154-017F, U+0218-021B, U+1E9E";
export const LABEL_FILES = [
  { file: "garamond.woff2", style: "normal", unicodeRange: LATIN },
  { file: "garamond-italic.woff2", style: "italic", unicodeRange: LATIN },
  { file: "garamond-ext.woff2", style: "normal", unicodeRange: BEYOND },
  { file: "garamond-ext-italic.woff2", style: "italic", unicodeRange: BEYOND },
] as const;

/** Whether a page's typeface is only one that every device has: then the store has chosen none. */
export const hasNoType = (body: string) => /^\s*["']?((ui-)?(sans-)?serif|system-ui|-apple-system|blinkmacsystemfont|times( new roman)?|arial|helvetica( neue)?)["']?\s*(,|$)/i.test(body);

/** Whether a page's typeface is there without a bold of its own: a browser's makeshift one, each letter laid down twice, is no typeface's. */
export function lacksBold(body: string): boolean {
  const name = (family: string) => family.split(",")[0].replace(/["']/g, "").trim().toLowerCase();
  const weights = [...document.fonts].filter(({ family }) => name(family) === name(body)).map(({ weight }) => Number(weight.replace("bold", "700").split(" ").at(-1)) || 400);
  return weights.length > 0 && Math.max(...weights) < 600;
}

/** Whether it has every letter of these words. Labels of one house are in one typeface: where one letter is missing, all of a room's are in the device's. */
export const canSet = (words: string) => !/[^\P{L}A-Za-z\u00aa\u00b5\u00ba\u00c0-\u017f\u0218-\u021b\u1e9e]/u.test(words);

const FONTS = [`400 20px "${LABEL_FACE}"`, `italic 400 20px "${LABEL_FACE}"`];
let added = false;

/** Whether it is there for these words, and may be painted with. */
export const typeHere = (words: string) => added && canSet(words) && FONTS.every((font) => document.fonts.check(font, words));

/** Fetches it, as much of it as these words need, for whoever has no typeface of their own. True once it is there; false where it is not wanted, or did not come in `most` milliseconds. */
export async function labelsCome(body: string, words: string, most = 4000): Promise<boolean> {
  if (!words.trim() || !hasNoType(body) || !canSet(words) || typeof FontFace === "undefined") return false;
  if (typeHere(words)) return true;
  if (!added) {
    const at = new URL(TYPE_BASE, document.baseURI).href;
    for (const { file, ...which } of LABEL_FILES) document.fonts.add(new FontFace(LABEL_FACE, `url("${at}${file}")`, { ...which, weight: "400" }));
    added = true;
  }
  const late = new Promise<null>((done) => setTimeout(done, most, null));
  await Promise.race([Promise.all(FONTS.map((font) => document.fonts.load(font, words))), late]).catch(() => null);
  return typeHere(words);
}
