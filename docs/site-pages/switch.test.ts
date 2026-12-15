// The switch's plan (switch-plan.ts), checked before the owner is asked: every redirect as the redirect editor checks it, and no page that
// goes live links to a page that will not be. Writes `switch-plan.json` for `switch.py`. Run the generators first: it reads their pages.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { cssProblem } from "../../src/lib/custom-css";
import { emptyIndex, validateRedirect } from "../../src/lib/redirects";
import { DISPLAY, GRAPHITE, INK, PAPER, SEAM, STONE } from "./ink";
import { AFTER_SWITCH, HOUSE, MENU_ID, PUBLISH, PUBLISH_PLATFORM, REDIRECTS, TAKE_OFF } from "./switch-plan";

const OUT = path.join(os.tmpdir(), "kaizena-site-pages");

/** Addresses that answer without a page of the site map: the store's own routes and the platform's on kaizenaflow.com. */
const ROUTES = new Set(["/", "/sign-up", "/admin/try", "/status", "/report", "/cookies", "/blog", "/themes"]);

/** The page file each row's draft was built into (the generators name them; a nested address takes its last part). */
const FILES: Record<string, string> = {
  "compare/shopify": "compare-shopify",
  "compare/woocommerce": "compare-woocommerce",
  "compare/wix": "compare-wix",
  "compare/squarespace": "compare-squarespace",
  "move-your-store/move-from-shopify": "move-from-shopify",
  "move-your-store/move-from-woocommerce": "move-from-woocommerce",
  "custom-header": "site-header",
  "custom-footer": "site-footer",
  "theme-store": "themes",
  "email-automation": "email-marketing",
};
const fileOf = (slug: string) => path.join(OUT, `${FILES[slug] ?? slug}.page.json`);

const live = new Set([
  ...PUBLISH.filter((p) => p.type === "page").map((p) => (p.slug === "home" ? "/" : `/${p.slug}`)),
  ...AFTER_SWITCH.map((p) => `/${p.slug}`),
  ...ROUTES,
]);

const hrefs = (value: unknown): string[] => {
  const out: string[] = [];
  const walk = (v: unknown, k = ""): void => {
    if (typeof v === "string" && (k === "href" || k === "url")) out.push(v);
    else if (Array.isArray(v)) v.forEach((x) => walk(x, k));
    else if (v && typeof v === "object") for (const [kk, vv] of Object.entries(v)) walk(vv, kk);
  };
  walk(value);
  return out;
};

it("names every row once, and takes off no page it publishes", () => {
  const ids = [...PUBLISH, ...PUBLISH_PLATFORM, ...TAKE_OFF].map((r) => r.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(PUBLISH).toHaveLength(44);
  expect(TAKE_OFF).toHaveLength(18);
  // Every page taken off leaves a redirect from its address.
  for (const t of TAKE_OFF) expect(REDIRECTS.map((r) => r.from)).toContain(`/${t.slug}`);
});

it("redirects as the redirect editor would allow, to addresses that are live after the switch", () => {
  const ctx = { store: "kaizenaflow", countries: ["NO"], ownHosts: ["kaizenaflow.com"] };
  const warnings: string[] = [];
  for (const r of REDIRECTS) {
    const check = validateRedirect(r, { ctx, live, index: emptyIndex(), manualCount: 0 });
    expect(check.findings.filter((f) => f.severity === "error"), r.from).toEqual([]);
    expect(check.source).toBe(r.from);
    // Its target as typed; a nested page reads as a content entry to the editor's check, so "not found" is only a warning there.
    expect(check.target).toBe(r.to);
    warnings.push(...check.findings.map((f) => `${r.from}: ${f.code}`));
    expect(live.has(r.to.split("#")[0] || "/"), r.to).toBe(true);
  }
  expect(warnings.every((w) => /target\.not_found$/.test(w) && /compare\/|themes/.test(REDIRECTS.find((r) => w.startsWith(`${r.from}:`))?.to ?? ""))).toBe(true);
});

it("goes live with no link to a page that is not live, nor to an address that redirects", () => {
  const redirected = new Set(REDIRECTS.map((r) => r.from));
  const problems: string[] = [];
  for (const row of [...PUBLISH, ...PUBLISH_PLATFORM]) {
    const file = fileOf(row.slug);
    expect(existsSync(file), `${file}: run the generators first`).toBe(true);
    const page = JSON.parse(readFileSync(file, "utf8"));
    expect(page.slug).toBe(row.slug);
    for (const href of hrefs(page)) {
      if (!href.startsWith("/") || href.startsWith("//")) continue;
      // The legal pages keep their links to the Norwegian market's address (`/no/privacy`), as worded; sign-up and the admin are the platform's.
      const address = (href.split(/[?#]/)[0] || "/").replace(/^\/no(?=\/)/, "");
      if (/^\/(sign-up|admin)\//.test(address)) continue;
      if (redirected.has(address) || !live.has(address)) problems.push(`${row.slug} -> ${href}`);
    }
  }
  expect(problems).toEqual([]);
  // The site's CSS (chrome.test.ts) as the CSS editor would save it.
  const css = readFileSync(path.join(OUT, "site.css"), "utf8");
  expect(cssProblem(css)).toBeNull();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(
    path.join(OUT, "switch-plan.json"),
    JSON.stringify({
      house: HOUSE,
      menu: MENU_ID,
      publish: PUBLISH.map((p) => ({ ...p, file: fileOf(p.slug) })),
      publishPlatform: PUBLISH_PLATFORM.map((p) => ({ ...p, file: fileOf(p.slug) })),
      takeOff: TAKE_OFF,
      redirects: REDIRECTS,
      css: path.join(OUT, "site.css"),
      // The theme's colours in both sets and its heading font, as chrome.test.ts's inkTheme() makes them; the rest of the theme is kept.
      ink: { text: PAPER, muted: STONE, accent: PAPER, border: SEAM, surface: GRAPHITE, accentText: INK, background: INK },
      heading: DISPLAY,
    }),
  );
});
