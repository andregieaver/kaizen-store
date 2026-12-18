import { publicVar } from "./public-env";

/**
 * Owners' own CSS (D100): for one page (`PageContent.css`, saved with it)
 * and for the whole site (`stores.custom_css`, `platform_settings.custom_css`).
 * It is shown on Kaizen's own address until stores have their own hosts
 * (P7), and in the admin's canvas, so it is checked the same in the browser
 * and on the server:
 *
 * - no `<`, which could end the page's `<style>` and start HTML;
 * - braces that balance and backslashes only in quoted text, so it cannot
 *   leave the block it is put in (the canvas's `@scope`) or hide a word;
 * - no `@import`, `@charset` or `@namespace`, and no function that loads a
 *   file other than `url()`;
 * - `url()` only to the site itself, the media library (Kaizen's storage)
 *   or a `data:` picture or font, so it never asks another site for
 *   anything: no visitor is tracked without consent (D58), and nothing on
 *   the page can be sent away.
 */

export const CSS_MAX = 50_000;

const BANNED_AT_RULES = new Set(["import", "charset", "namespace"]);
/** Functions that fetch a file by a plain string, which only `url()` may do here. */
const BANNED_FUNCTIONS = new Set(["image-set", "-webkit-image-set", "element", "-moz-element", "expression", "src"]);

/** Where the media library's files are: Kaizen's public storage. */
function storagePrefix(): string | null {
  const base = publicVar.supabaseUrl();
  return base ? `${base.replace(/\/+$/, "")}/storage/v1/object/public/` : null;
}

/** Whether CSS may load this address: the site's own, the media library's, or a `data:` picture or font. */
export function allowedCssUrl(raw: string): boolean {
  const url = raw.trim();
  if (url === "" || url.startsWith("#")) return true;
  if (url.startsWith("//")) return false;
  if (/^data:(image|font)\//i.test(url) || /^data:application\/(font|x-font)/i.test(url)) return true;
  const storage = storagePrefix();
  if (storage && url.startsWith(storage)) return true;
  // Any other scheme (https:, http:, javascript:) is another site; without one, the address is the site's own.
  return !/^[a-z][a-z0-9+.-]*:/i.test(url);
}

/** A quoted string's text, with CSS escapes read (`\\3c ` is "<"). */
function unescape(text: string): string {
  return text.replace(/\\([0-9a-fA-F]{1,6}\s?|[\s\S])/g, (_all, escape: string) => {
    const hex = escape.trim();
    if (/^[0-9a-fA-F]{1,6}$/.test(hex)) {
      const code = parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "�";
    }
    return escape === "\n" ? "" : escape;
  });
}

/** What is wrong with owner CSS, in words for the owner; null when it may be used. */
export function cssProblem(css: string): string | null {
  if (css.length > CSS_MAX) return `Keep the CSS under ${CSS_MAX.toLocaleString("en")} characters.`;
  if (css.includes("<")) return 'CSS cannot contain "<". Inside quotes, write it as \\3c instead.';
  let depth = 0;
  let i = 0;
  const readString = (quote: string): string | null => {
    let text = "";
    i += 1;
    while (i < css.length) {
      const char = css[i];
      if (char === "\\") {
        text += css.slice(i, i + 2);
        i += 2;
        continue;
      }
      if (char === quote) {
        i += 1;
        return text;
      }
      if (char === "\n") return null;
      text += char;
      i += 1;
    }
    return null;
  };
  while (i < css.length) {
    const char = css[i];
    if (char === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      if (end < 0) return "A comment (/* … */) is not closed.";
      i = end + 2;
      continue;
    }
    if (char === '"' || char === "'") {
      if (readString(char) === null) return "Quoted text is not closed on its line.";
      continue;
    }
    if (char === "\\") return "Backslashes can only be used inside quotes.";
    if (char === "{") depth += 1;
    if (char === "}") {
      depth -= 1;
      if (depth < 0) return "There is a } without its {.";
    }
    if (char === "@") {
      const name = /^@(-?[a-zA-Z][\w-]*)/.exec(css.slice(i))?.[1]?.toLowerCase();
      if (name && BANNED_AT_RULES.has(name)) return `@${name} cannot be used. Choose fonts under Design, and put pictures in the media library.`;
    }
    if (char === "(") {
      const name = /(-?[a-zA-Z][\w-]*)$/.exec(css.slice(Math.max(0, i - 40), i))?.[1]?.toLowerCase();
      if (name && BANNED_FUNCTIONS.has(name)) return `${name}() cannot be used here; use url() for pictures.`;
      if (name === "url") {
        i += 1;
        while (/\s/.test(css[i] ?? "")) i += 1;
        let address: string;
        if (css[i] === '"' || css[i] === "'") {
          const text = readString(css[i]);
          if (text === null) return "An address in url() is not closed.";
          address = unescape(text);
          while (/\s/.test(css[i] ?? "")) i += 1;
          if (css[i] !== ")") return "url() takes one address.";
        } else {
          const end = css.indexOf(")", i);
          if (end < 0) return "A url( is not closed.";
          address = css.slice(i, end);
          if (/["'\s(]/.test(address.trim())) return "An address in url() cannot contain quotes, spaces or brackets; put it in quotes.";
          i = end;
        }
        if (!allowedCssUrl(address)) {
          return `url(${address.trim().slice(0, 60)}) is another site. Upload pictures and fonts to the media library and use their address there.`;
        }
      }
    }
    i += 1;
  }
  if (depth > 0) return "A { is not closed.";
  return null;
}

/** The CSS for a `<style>` on the site, or nothing when it cannot be used. */
export function siteCss(css: string | null | undefined): string {
  const text = css?.trim() ?? "";
  return text && cssProblem(text) === null ? text : "";
}

/**
 * The CSS kept inside one element and what it holds (the builder's canvas, the admin's previews). With `container`, its
 * width queries follow that container instead of the window (`containerCss()`, the canvas at a size, D179).
 */
export function scopedCss(css: string, root: string, container?: string): string {
  const text = siteCss(css);
  if (!text) return "";
  const own = pageRootsAsScope(text);
  // It only rewrites selectors, so it is as safe as what it was given; checked again all the same.
  const kept = cssProblem(own) === null ? own : text;
  return `@scope (${root}) {\n${container ? containerCss(kept, container) : kept}\n}`;
}

/** At-rules whose block holds rules, whose selectors are read as the page's; any other keeps its block as written (`@keyframes`, `@scope`). */
const RULE_GROUPS = new Set(["media", "supports", "layer", "container", "document", "-moz-document", "starting-style"]);

/** Where a comment, quoted text or `url(…)` that starts at `i` ends, or `i` when none starts there. */
function skipOpaque(css: string, i: number): number {
  const char = css[i];
  if (char === "/" && css[i + 1] === "*") {
    const end = css.indexOf("*/", i + 2);
    return end < 0 ? css.length : end + 2;
  }
  if (char === '"' || char === "'") {
    let j = i + 1;
    while (j < css.length && css[j] !== char && css[j] !== "\n") j += css[j] === "\\" ? 2 : 1;
    return j + 1;
  }
  if (char === "(" && /(?:^|[^\w-])url$/i.test(css.slice(Math.max(0, i - 4), i)) && !/^\(\s*["']/.test(css.slice(i, i + 40))) {
    const end = css.indexOf(")", i);
    return end < 0 ? css.length : end + 1;
  }
  return i;
}

/** The first `{`, `;` or `}` from `i` outside comments, quoted text and brackets, or the end. */
function preludeEnd(css: string, i: number): number {
  let depth = 0;
  while (i < css.length) {
    const skip = skipOpaque(css, i);
    if (skip > i) {
      i = skip;
      continue;
    }
    const char = css[i];
    if (char === "(" || char === "[") depth += 1;
    else if (char === ")" || char === "]") depth = Math.max(0, depth - 1);
    else if (depth === 0 && (char === "{" || char === ";" || char === "}")) return i;
    i += 1;
  }
  return i;
}

/** Just after the `}` that closes the block opened just before `i`. */
function blockEnd(css: string, i: number): number {
  let depth = 1;
  while (i < css.length) {
    const skip = skipOpaque(css, i);
    if (skip > i) {
      i = skip;
      continue;
    }
    if (css[i] === "{") depth += 1;
    if (css[i] === "}" && --depth === 0) return i + 1;
    i += 1;
  }
  return i;
}

/** `text` split at its commas outside quoted text and brackets. */
function splitList(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  let i = 0;
  while (i < text.length) {
    const skip = skipOpaque(text, i);
    if (skip > i) {
      i = skip;
      continue;
    }
    const char = text[i];
    if (char === "(" || char === "[") depth += 1;
    else if (char === ")" || char === "]") depth = Math.max(0, depth - 1);
    else if (char === "," && depth === 0) {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
    i += 1;
  }
  parts.push(text.slice(from));
  return parts;
}

/** The compound selector at the start of `text`: its element name (or ""), its other parts as written, and where it ends. */
function readCompound(text: string): { type: string; parts: string[]; end: number } {
  const type = /^(?:\*|[a-zA-Z][\w-]*)/.exec(text)?.[0] ?? "";
  const parts: string[] = [];
  let i = type.length;
  while (i < text.length) {
    let j = i;
    if (text[i] === "[") {
      j += 1;
      while (j < text.length && text[j] !== "]") j = Math.max(skipOpaque(text, j), j + 1);
      j += 1;
    } else if (text[i] === "." || text[i] === "#") {
      j += 1 + (/^-?[\w-]+/.exec(text.slice(i + 1))?.[0].length ?? 0);
    } else if (text[i] === ":") {
      j += /^::?-?[\w-]+/.exec(text.slice(i))?.[0].length ?? 1;
      if (text[j] === "(") {
        let depth = 0;
        do {
          const skip = skipOpaque(text, j);
          if (skip > j) {
            j = skip;
            continue;
          }
          if (text[j] === "(") depth += 1;
          if (text[j] === ")") depth -= 1;
          j += 1;
        } while (j < text.length && depth > 0);
      }
    } else break;
    parts.push(text.slice(i, j));
    i = j;
  }
  return { type, parts, end: i };
}

/**
 * One selector that starts at the page's root (`html`, `:root`, `body`, `html body`, with what it asks of them) started at the box
 * instead: `body .kz-btn` is `:where(:scope):is(*,body) .kz-btn`, `html:root[data-store-theme]` is
 * `:where(:scope):is(*,html:root)[data-store-theme]`. `:is(*,…)` matches anything and weighs what it replaces, so the rule wins and
 * loses against the page's others as it does on the site. Any other selector is left as it is.
 */
function selectorFromScope(selector: string): string {
  const lead = /^(?:\s|\/\*[\s\S]*?\*\/)*/.exec(selector)?.[0] ?? "";
  const rest = selector.slice(lead.length);
  const first = readCompound(rest);
  const type = first.type.toLowerCase();
  const isRoot = (part: string) => part.toLowerCase() === ":root";
  const html = type === "html" || ((type === "" || type === "*") && first.parts.some(isRoot));
  if (!html && type !== "body") return selector;
  const replaced = [type === "*" ? "" : type, ...(html ? first.parts.filter(isRoot) : [])];
  const kept = html ? first.parts.filter((part) => !isRoot(part)) : first.parts;
  let end = first.end;
  // `html body` and `html > body`: both the page's root, so both the box.
  const combinator = html ? (/^\s*>?\s*/.exec(rest.slice(end))?.[0] ?? "") : "";
  if (combinator) {
    const body = readCompound(rest.slice(end + combinator.length));
    if (body.type.toLowerCase() === "body") {
      replaced.push(combinator.includes(">") ? ">body" : " body");
      kept.push(...body.parts);
      end += combinator.length + body.end;
    }
  }
  return `${lead}:where(:scope):is(*,${replaced.join("")})${kept.join("")}${rest.slice(end)}`;
}

/**
 * Owner CSS for a box that stands in for the page (the builder's canvas, the admin's previews): inside `@scope` every selector is read
 * under the box, where there is no `html` or `body`, so a rule that starts at the page's root (the theme's colours on
 * `html:root[data-store-theme]`, the buttons under `body`) would draw nothing there that it draws on the site. Such a rule starts at the
 * box instead (`selectorFromScope()`, the box carries the theme's attributes); rules inside `@media`, `@supports`, `@layer` and
 * `@container` too, and nothing inside a rule, `@keyframes` or an `@scope` of the owner's own. Quoted text and comments are left alone.
 */
export function pageRootsAsScope(css: string): string {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const start = i;
    i = preludeEnd(css, i);
    const prelude = css.slice(start, i);
    if (css[i] !== "{") {
      // An at-rule that ends with `;`, the end of a group's block, or the end.
      out += prelude + (css[i] ?? "");
      i += 1;
      continue;
    }
    const at = /^(?:\s|\/\*[\s\S]*?\*\/)*@(-?[\w-]+)/.exec(prelude)?.[1]?.toLowerCase();
    out += (at === undefined ? splitList(prelude).map(selectorFromScope).join(",") : prelude) + "{";
    i += 1;
    // A group's rules are read in turn; a rule's declarations, and any other at-rule's block, are kept as written.
    if (at !== undefined && RULE_GROUPS.has(at)) continue;
    const end = blockEnd(css, i);
    out += css.slice(i, end);
    i = end;
  }
  return out;
}

/** One condition on the width: `(min-width: 600px)`, `(max-width: 40em)`, `(width < 768px)`, `(400px <= width < 800px)`. */
const WIDTH_CONDITION =
  /^\(\s*(?:(?:min|max)-width\s*:\s*[\d.]+[a-z]*|width\s*(?:<=?|>=?|=)\s*[\d.]+[a-z]*|[\d.]+[a-z]*\s*(?:<=?|>=?)\s*width(?:\s*(?:<=?|>=?)\s*[\d.]+[a-z]*)?)\s*\)$/i;

/** A media query's prelude as the canvas's container query, or null when it asks anything but the width. */
function widthOnly(prelude: string): string | null {
  let query = prelude.trim().replace(/\s+/g, " ");
  query = query.replace(/^only /i, "").replace(/^(?:screen|all) and /i, "");
  // One condition, or several joined with `and`; a list (`,`), `not`, `or` or another feature stays a media query.
  const parts = query.split(/ and /i);
  if (parts.length === 0 || parts.some((part) => !WIDTH_CONDITION.test(part.trim()))) return null;
  return parts.map((part) => part.trim()).join(" and ");
}

/**
 * Owner CSS for the builder's canvas (D179 phase 2): its `@media` rules that ask only about the width become container
 * queries on the canvas (`@container kz-page …`), so they follow the size being edited, not the admin's window. Everything
 * else is left as it is: strings and comments are skipped, and a query about anything but the width (print, hover, colour
 * scheme, a list) stays a media query. The site keeps the owner's CSS as written.
 */
export function containerCss(css: string, container = "kz-page"): string {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const char = css[i];
    if (char === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      const stop = end < 0 ? css.length : end + 2;
      out += css.slice(i, stop);
      i = stop;
      continue;
    }
    if (char === '"' || char === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== char && css[j] !== "\n") j += css[j] === "\\" ? 2 : 1;
      out += css.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (char === "@" && /^@media\b/i.test(css.slice(i, i + 7))) {
      const open = css.indexOf("{", i);
      if (open > 0) {
        const prelude = css.slice(i + 6, open);
        const query = /["'/;]/.test(prelude) ? null : widthOnly(prelude);
        if (query) {
          out += `@container ${container} ${query} `;
          i = open;
          continue;
        }
      }
    }
    out += char;
    i += 1;
  }
  return out;
}
