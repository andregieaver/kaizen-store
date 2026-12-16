// The motion sheet (D1021, bloat review step 2.49): src/app/motion.css served as its own file, linked only by the pages that draw motion
// (`MotionSheet` in src/components/motion-support.tsx), so the site's stylesheet no longer carries it to every page.
//
//   node scripts/motion-sheet.mjs
//
// Writes public/kaizen/motion.<hash>.css (`/kaizen/` is served as it is on every host: a store's own domain rewrites every other path to
// its pages), deletes any other public/kaizen/motion.*.css, and keeps the one line of src/components/motion-support.tsx that names it
// (`MOTION_SHEET`, committed: a module of its own would be one more file every page's server code reaches). `pnpm build`
// (scripts/next-build.mjs) and `pnpm dev` run it first, so a build always ships the sheet its pages name; `motion-css.test.ts` fails while
// the committed name is not the current one. Built-ins only: motion.css is plain CSS (its own `@layer components`, no Tailwind directive),
// so it needs no compile. The cascade layers' order is declared first, as the site's sheet declares it, so the motion rules stay in
// `components` wherever the browser meets this file.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.join(import.meta.dirname, "..");
export const SOURCE = path.join(ROOT, "src/app/motion.css");
export const PUBLIC_DIR = path.join(ROOT, "public/kaizen");
export const NAMED_IN = path.join(ROOT, "src/components/motion-support.tsx");
/** The line that names the file: the only one the script writes in it. */
export const NAME_LINE = /^export const MOTION_SHEET = "[^"\n]*";$/m;
export const LAYERS = "@layer theme, base, components, utilities;";

const TIGHT = new Set(["{", "}", ";", ","]);
const isSpace = (c) => c === " " || c === "\n" || c === "\t" || c === "\r" || c === "\f";

/**
 * The sheet's text without comments and with no whitespace that means nothing: a run of whitespace becomes one space, and none is kept
 * beside `{`, `}`, `;` or `,`, nor after a `:`. Strings are copied as they are. Nothing else changes (no character but whitespace goes, and none around a `+` or `-`), so every selector and value
 * reads as it did (`motion-css.test.ts` parses both and compares).
 */
export function minify(css) {
  let out = "";
  let space = false;
  const put = (text) => {
    const first = text[0];
    const last = out[out.length - 1];
    // After a colon a space never means anything (`prop: value`, `(prefers-reduced-motion: …)`); before one it may (`a :is(b)`), so it stays.
    if (space && out.length > 0 && !TIGHT.has(last) && last !== ":" && !TIGHT.has(first)) out += " ";
    space = false;
    out += text;
  };
  let i = 0;
  while (i < css.length) {
    const c = css[i];
    if (c === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      i = end < 0 ? css.length : end + 2;
      space = true;
    } else if (isSpace(c)) {
      i += 1;
      space = true;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== c) j += css[j] === "\\" ? 2 : 1;
      put(css.slice(i, j + 1));
      i = j + 1;
    } else {
      put(c);
      i += 1;
    }
  }
  return out;
}

/** The file's text, its name (the first 8 hex characters of the text's sha256) and the address pages link. */
export function motionSheet(source = readFileSync(SOURCE, "utf8")) {
  const text = `${LAYERS}${minify(source)}\n`;
  const hash = createHash("sha256").update(text).digest("hex").slice(0, 8);
  const file = `motion.${hash}.css`;
  return { text, hash, file, href: `/kaizen/${file}` };
}

/** The line that names the file. */
export const nameLine = (href) => `export const MOTION_SHEET = ${JSON.stringify(href)};`;

function main() {
  const sheet = motionSheet();
  for (const name of readdirSync(PUBLIC_DIR)) {
    if (/^motion\.[0-9a-f]+\.css$/.test(name) && name !== sheet.file) rmSync(path.join(PUBLIC_DIR, name));
  }
  writeFileSync(path.join(PUBLIC_DIR, sheet.file), sheet.text);
  const source = readFileSync(NAMED_IN, "utf8");
  if ((source.match(new RegExp(NAME_LINE.source, "gm")) ?? []).length !== 1) {
    throw new Error(`motion-sheet: ${path.relative(ROOT, NAMED_IN)} must hold one line \`export const MOTION_SHEET = "...";\``);
  }
  const named = source.replace(NAME_LINE, nameLine(sheet.href));
  if (named !== source) {
    writeFileSync(NAMED_IN, named);
    process.stderr.write(`motion-sheet: ${path.relative(ROOT, NAMED_IN)} now names ${sheet.href}\n`);
  }
  process.stdout.write(`motion-sheet: ${sheet.href} (${Buffer.byteLength(sheet.text)} bytes)\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
