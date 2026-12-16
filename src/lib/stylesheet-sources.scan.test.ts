import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * What the stylesheets and the code that names their colours must agree on (bloat review step 0.34; steps 0.35 and 2.11 add their
 * rules here). Two rules hold the admin's colour roles (`bg-card`, `border-line`, `text-ink`, `bg-brand` ...), which have a value of their
 * own only under html[data-admin]:
 *  1. Shop and site files (everything outside src/app/admin and src/components/admin that no admin import reaches) write the site's
 *     colour names (`border-border`, `bg-background`), never a role.
 *  2. An admin part that a public page imports (ActionForm, the print button, the on-site editor's fields), or a module outside the
 *     shop and site files that holds its classes (src/lib/submit-class.ts), reads only roles that the
 *     block `:where(html:not([data-admin]))` in src/app/_styles/base.css gives a value, and a role fixed to a literal colour has a dark value too.
 * A third rule keeps that block at specificity 0, so an owner's own `:root { --brand: ... }` still wins over it.
 */

const ROOT = join(__dirname, "../..");
/** The site's Tailwind entry: what it reads (its `@source` lines). */
const css = readFileSync(join(ROOT, "src/app/globals.css"), "utf8");
/** The rules every surface shares, the colours among them (bloat review step 2.11 moved them here from globals.css). */
const base = readFileSync(join(ROOT, "src/app/_styles/base.css"), "utf8");

const rolesFrom = base.indexOf("The admin's colour roles");
const rolesTo = base.indexOf("The admin's type scale and shapes");
const ROLES = [...base.slice(rolesFrom, rolesTo).matchAll(/--color-([a-z0-9-]+): var\(--\1\);/g)].map((m) => m[1]);

const LIGHT = ":where(html:not([data-admin]))";
const DARK_SELECTORS = [':where(html:not([data-admin]):not([data-color-mode="light"]))', ':where(html:not([data-admin])[data-color-mode="dark"])'];

/** The text of the rule that starts at `selector`, up to its closing brace. */
function ruleText(selector: string): string {
  const start = base.indexOf(`${selector} {`);
  if (start < 0) return "";
  return base.slice(start, base.indexOf("}", start));
}

/** Property name and value of every declaration of a rule. */
function declarations(selector: string): Map<string, string> {
  const text = ruleText(selector);
  return new Map([...text.slice(text.indexOf("{") + 1).matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

const lightMap = declarations(LIGHT);
const mapped = new Set(lightMap.keys());
const darkMapped = new Set(DARK_SELECTORS.flatMap((s) => [...declarations(s).keys()]));

/** Every admin colour role a text names as a Tailwind colour class. */
export function roleClasses(text: string): string[] {
  const roles = [...ROLES].sort((a, b) => b.length - a.length).join("|");
  const pattern = new RegExp(`(?<![\\w-])(?:[a-z0-9\\[\\]="-]+:)*(?:bg|text|border|ring|outline|divide|fill|stroke|accent|decoration|from|via|to)-(${roles})(?![\\w-])`, "g");
  return [...text.matchAll(pattern)].map((m) => m[1]);
}

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(ROOT, path)).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}

function isAdmin(file: string): boolean {
  return file.startsWith("src/app/admin/") || file.startsWith("src/components/admin/");
}

/** The files a file imports by value (not `import type`), inside src and outside src/server. */
function imports(file: string): string[] {
  const text = readFileSync(join(ROOT, file), "utf8");
  const specs = [
    ...[...text.matchAll(/^\s*(?:import|export)(?!\s+type\b)[^'"`;]*?\sfrom\s+["']([^"']+)["']/gm)].map((m) => m[1]),
    ...[...text.matchAll(/^\s*import\s+["']([^"']+)["']/gm)].map((m) => m[1]),
    ...[...text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]),
  ];
  const found: string[] = [];
  for (const spec of specs) {
    const base = spec.startsWith("@/") ? join("src", spec.slice(2)) : spec.startsWith(".") ? join(dirname(file), spec) : null;
    if (!base) continue;
    for (const candidate of [`${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
      if (existsSync(join(ROOT, candidate)) && statSync(join(ROOT, candidate)).isFile()) {
        if (candidate.startsWith("src/") && !candidate.startsWith("src/server/")) found.push(candidate);
        break;
      }
    }
  }
  return found;
}

const everyFile = [...sourceFiles("src/app"), ...sourceFiles("src/components")];
const shopAndSite = everyFile.filter((f) => !isAdmin(f));

/**
 * The files outside shop and site code that a public page draws: a breadth-first walk of value imports from every non-admin file,
 * going on through admin files. Admin parts, and the modules beside them that hold their classes (src/lib/submit-class.ts, ActionForm's
 * button look, moved out for server components by D657), so a class moved out of the admin folders is still held by rule 2.
 */
function reachedFiles(): Set<string> {
  const seen = new Set<string>(shopAndSite);
  const queue = [...shopAndSite];
  while (queue.length > 0) {
    for (const next of imports(queue.shift() as string)) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  const own = new Set(shopAndSite);
  return new Set([...seen].filter((file) => !own.has(file)));
}
const reached = reachedFiles();

/** Files of `reached` that read a role the block does not give a value, for the roles in `have`. */
function unmappedReaders(have: Set<string>): string[] {
  return [...reached].flatMap((file) => {
    const missing = [...new Set(roleClasses(readFileSync(join(ROOT, file), "utf8")))].filter((role) => !have.has(role));
    return missing.length > 0 ? [`${file}: ${missing.join(", ")}`] : [];
  });
}

describe("the colour roles outside the admin", () => {
  it("reads the roles and the block", () => {
    for (const role of ["line", "card", "brand", "danger-text"]) expect(ROLES).toContain(role);
    expect([...mapped].sort()).toEqual(["brand", "brand-ink", "canvas", "card", "danger-text", "edge", "ink", "ink-2", "inverse", "inverse-ink", "line", "sunken", "warning-text"]);
  });

  it("finds a role class and nothing that only looks like one", () => {
    expect(roleClasses('<i className="border-line hover:bg-sunken" />')).toEqual(["line", "sunken"]);
    expect(roleClasses("border-border bg-background text-inline")).toEqual([]);
  });

  it("walks the real imports to the admin parts a public page draws", () => {
    expect(reached).toContain("src/components/admin/action-form.tsx");
    expect(reached).toContain("src/components/admin/text-styles.tsx");
    // Drawn on the hosted invoice by src/components/work/hosted-invoice.tsx.
    expect(reached).toContain("src/components/admin/work/print-button.tsx");
    // SubmitButton's look, a plain module since D657.
    expect(reached).toContain("src/lib/submit-class.ts");
  });

  it("rule 1: shop and site files speak the site's colour names, never an admin role", () => {
    const found = shopAndSite.flatMap((file) => {
      const classes = [...new Set(roleClasses(readFileSync(join(ROOT, file), "utf8")))];
      return classes.length > 0 ? [`${relative(".", file)}: ${classes.join(", ")}`] : [];
    });
    expect(found).toEqual([]);
  });

  it("rule 2: an admin part drawn outside the admin reads only roles that have a value there, in light and in dark", () => {
    expect(unmappedReaders(mapped)).toEqual([]);
    // A role fixed to a literal colour needs a dark value; the others follow site colours that have their own dark values.
    const fixedWithoutDark = [...lightMap].filter(([role, value]) => value.startsWith("#") && !darkMapped.has(role)).map(([role]) => role);
    expect(fixedWithoutDark).toEqual([]);
  });

  it("rule 2 would notice a role without a value", () => {
    const without = new Set([...mapped].filter((role) => role !== "brand"));
    expect(unmappedReaders(without).some((line) => line.startsWith("src/lib/submit-class.ts"))).toBe(true);
  });

  it("rule 3: the block is at specificity 0, so an owner's :root variables of the same names win", () => {
    for (const selector of [LIGHT, ...DARK_SELECTORS]) expect(base).toContain(selector);
    expect(base.match(/(?<!:where\()html:not\(\[data-admin\]\)/g) ?? []).toHaveLength(0);
  });
});

/** The `@source` lines of a stylesheet text: the paths it reads and the paths it leaves out. */
function sourceLines(text: string): { positive: string[]; negative: string[] } {
  return {
    positive: [...text.matchAll(/^@source "([^"]+)";$/gm)].map((m) => m[1]),
    negative: [...text.matchAll(/^@source not "([^"]+)";$/gm)].map((m) => m[1]),
  };
}

/** Every css file under a folder of the repo. */
function cssFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(ROOT, path)).isDirectory()) return cssFiles(path);
    return name.endsWith(".css") ? [path] : [];
  });
}

/** The admin's Tailwind entry (bloat review step 2.11): it reads all of src, as the builder's canvas and the previews draw store parts. */
const ADMIN_ENTRY = "src/app/admin/admin-entry.css";
const adminCss = existsSync(join(ROOT, ADMIN_ENTRY)) ? readFileSync(join(ROOT, ADMIN_ENTRY), "utf8") : "";

/** A source line of the site's entry (relative to src/app) as a path from the repository root. */
const fromApp = (line: string) => join("src/app", line).split("\\").join("/");

/** The site entry's lines that name one admin file each, as paths from the repository root. */
const namedParts = sourceLines(css)
  .positive.filter((line) => line !== "../")
  .map(fromApp);

describe("Tailwind reads code only (bloat review 0.35)", () => {
  it("keeps the import without automatic sources", () => {
    expect(css).toContain('@import "tailwindcss" source(none);\n');
    expect(adminCss).toContain('@import "tailwindcss" source(none);\n');
  });

  it("reads only src: no source leaves it, so no SQL, docs or snapshot is read", () => {
    const [first, ...files] = sourceLines(css).positive;
    expect(first).toBe("../");
    // Past "../", only single admin files a public page draws (step 2.11), each one that exists.
    for (const file of files.map(fromApp)) {
      expect(isAdmin(file), file).toBe(true);
      expect(existsSync(join(ROOT, file)) && statSync(join(ROOT, file)).isFile(), file).toBe(true);
    }
    expect(sourceLines(adminCss).positive).toEqual(["../../"]);
  });

  it("leaves out the data, the tests, the interface texts, the schema folder and the JSON and text files", () => {
    const { negative } = sourceLines(css);
    for (const path of ["../data", "../**/*.test.ts", "../**/*.test.tsx", "../test", "../lib/messages", "../lib/admin-messages", "../db", "../**/*.json", "../**/*.txt"]) {
      expect(negative).toContain(path);
    }
  });

  it("has no other css file under src that starts its own scan", () => {
    const scanning = cssFiles("src").filter((file) => /^@source/m.test(readFileSync(join(ROOT, file), "utf8")));
    expect(scanning.sort()).toEqual([ADMIN_ENTRY, "src/app/globals.css"]);
  });

  it("would notice a source outside src", () => {
    const sample = '@source "../";\n@source "../../supabase/migrations/*.sql";';
    expect(sourceLines(sample).positive).not.toEqual(["../"]);
  });
});

/**
 * The storefront's own stylesheet (bloat review step 2.11): `src/app/globals.css`, the entry of stores, Kaizena Flow's site and the docs,
 * reads no admin folder but the admin files a public page draws, each named on a line of its own; the admin's entry reads everything.
 */
describe("the storefront's own stylesheet (bloat review 2.11)", () => {
  const drawn = [...reached].filter(isAdmin).sort();
  const text = (file: string) => readFileSync(join(ROOT, file), "utf8");

  it("every admin part a public page imports has its line", () => {
    expect(drawn.length).toBeGreaterThanOrEqual(11);
    expect(
      drawn.filter((file) => !namedParts.includes(file)),
      "A public page imports this admin part: add an @source line for it to src/app/globals.css, after the not lines, or its classes are missing on the live site.",
    ).toEqual([]);
  });

  it("every line names a part a public page still imports", () => {
    expect(
      namedParts.filter((file) => !drawn.includes(file)),
      "Remove this @source line from src/app/globals.css: no public page imports the file any more.",
    ).toEqual([]);
  });

  it("names them one per line, sorted, after every not line", () => {
    expect(namedParts).toEqual([...namedParts].sort());
    const lastNot = css.lastIndexOf("@source not ");
    const firstPart = css.indexOf('@source "', css.indexOf('@source "../";') + 1);
    expect(firstPart).toBeGreaterThan(lastNot);
    // The admin folders are what the site leaves out.
    expect(sourceLines(css).negative).toEqual(expect.arrayContaining(["./admin", "../components/admin"]));
  });

  it("would notice a part without its line and a line without its part", () => {
    const planted = [...namedParts.filter((file) => file !== "src/components/admin/modal.tsx"), "src/components/admin/page-builder.tsx"];
    expect(drawn.filter((file) => !planted.includes(file))).toEqual(["src/components/admin/modal.tsx"]);
    expect(planted.filter((file) => !drawn.includes(file))).toEqual(["src/components/admin/page-builder.tsx"]);
  });

  it("the admin has an entry of its own, imported only by the admin", () => {
    const layout = text("src/app/admin/layout.tsx");
    expect(layout).toContain('import "./admin-entry.css";');
    expect(layout).not.toContain("globals.css");
    const outside = sourceFiles("src")
      .filter((file) => !file.startsWith("src/app/admin/"))
      .filter((file) => /import\s+["'][^"']*(admin-entry\.css|admin\/schemes\/[^"']+\.css|admin\/admin\.css|admin\/builder\.css)["']/.test(text(file)));
    expect(outside).toEqual([]);
    // The site's entry draws no canvas rules: they are the admin's.
    expect(css).not.toContain("builder.css");
    expect(adminCss).toContain('@import "./builder.css";');
  });

  it("the global error page imports no stylesheet, since Next names its CSS on every page, the admin's too", () => {
    expect(
      text("src/app/global-error.tsx"),
      "global-error.tsx styles itself inline: a CSS import there makes every admin page preload the site's sheet, which it never applies.",
    ).not.toMatch(/import\s+["'][^"']+\.css["']/);
  });

  it("both entries read code only, and leave out the same things", () => {
    for (const entry of [css, adminCss]) {
      expect(sourceLines(entry).positive.filter((line) => /supabase|\.sql|\.json|(^|\/)data(\/|$)/.test(line))).toEqual([]);
    }
    const siteNot = sourceLines(css).negative.filter((line) => line !== "./admin" && line !== "../components/admin");
    const adminNot = sourceLines(adminCss).negative.map((line) => (line.startsWith("../../") ? `../${line.slice("../../".length)}` : line));
    expect(adminNot.sort()).toEqual(siteNot.sort());
  });
});

describe("The breakpoint sheet once per document (bloat review 2.3)", () => {
  /** Admin files that draw site rows without a layout above them, and need no PreviewBreakpoints: file to reason. */
  const ALLOWED: Record<string, string> = {};
  const DRAWS_ROWS = /from "@\/components\/(page-article|article-view|product-parts|site-parts|store-page-article)"/;

  const rowDrawers = [...sourceFiles("src/app/admin"), ...sourceFiles("src/components/admin")].filter(
    (file) => file.endsWith(".tsx") && DRAWS_ROWS.test(readFileSync(join(ROOT, file), "utf8")),
  );

  it("an admin file that draws site rows draws PreviewBreakpoints", () => {
    expect(rowDrawers.length).toBeGreaterThanOrEqual(6);
    for (const file of rowDrawers) {
      if (file in ALLOWED) continue;
      expect(
        readFileSync(join(ROOT, file), "utf8"),
        `${file}: draw <PreviewBreakpoints owner={...} /> beside the rows, or add the file to ALLOWED with its reason`,
      ).toContain("PreviewBreakpoints");
    }
  });

  it("every site root draws the breakpoint sheet", () => {
    const roots = [
      "src/app/s/[store]/[market]/layout.tsx",
      "src/app/s/[store]/(chooser)/layout.tsx",
      "src/app/s/[store]/private/[market]/layout.tsx",
      "src/components/platform-root.tsx",
      "src/components/docs/docs-root.tsx",
      "src/components/theme-preview-root.tsx",
    ];
    for (const file of roots) {
      const text = readFileSync(join(ROOT, file), "utf8");
      expect(text, file).toContain("<StoreThemeStyles");
      if (/platform-root|docs-root|theme-preview-root/.test(file)) expect(text, file).toContain("rowSizes={DEFAULT_BREAKPOINTS}");
    }
  });

  it("the part stylesheet draws no breakpoint sheet", () => {
    const text = readFileSync(join(ROOT, "src/components/part-styles.tsx"), "utf8");
    expect(text.split("<BreakpointSheet").length - 1).toBe(1);
  });
});

describe("A class Tailwind can read", () => {
  /**
   * Tailwind reads class names out of the code as whole words. A class written straight against `${` in a template (`row-start-1${x}`)
   * is read as `row-start-1$`, which is no class, so the sheet never gets it: the tabs that move on by themselves lost `row-start-1`
   * this way and drew every panel under the last (16 December 2026). The site's own classes (`tv-`, `kz-`) are written in CSS by
   * hand and are not Tailwind's to find.
   */
  const OWN = /^(tv|kz|kzb|kf|kl)-/;

  it("no class in a template touches the `${` after it", () => {
    const glued: string[] = [];
    for (const file of [...sourceFiles("src/app"), ...sourceFiles("src/components"), ...sourceFiles("src/lib")]) {
      if (!file.endsWith(".tsx")) continue;
      const text = readFileSync(join(ROOT, file), "utf8");
      // The rest of the line after `className={\``, so a template inside the template is read too.
      for (const m of text.matchAll(/className=\{`(.*)/g)) {
        for (const word of m[1].matchAll(/(?:^|[\s`"'])([a-z0-9][^\s`"'$]*[a-z0-9\])])\$\{/g)) {
          if (!OWN.test(word[1])) glued.push(`${file}: ${word[1]}`);
        }
      }
    }
    expect(glued, "put a space between the class and `${`, so Tailwind reads the class whole").toEqual([]);
  });
});
