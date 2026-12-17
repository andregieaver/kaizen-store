import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Store templates (D175, `docs/store-templates.md` section 2) are real stores marked `starter`, and like the default template they are not
 * real businesses: everything that counts, lists, bills, scans or acts on stores leaves them out. Read from the source:
 * - nothing says "not the template" alone (`not s.is_template`): the condition is `not (s.is_template or s.starter)`;
 * - every module reading `is_template` (or a store's `isTemplate`) is listed here with what it means, so a new reader forces a decision:
 *   `real` (not a real store: starters are left out too) or `template` (THE default template, which starters are not).
 * Tests are exempt; migrations are SQL and not read here.
 */
const ROOT = process.cwd();

const READERS: Record<string, "real" | "template" | "both"> = {
  "src/app/api/feeds/[token]/[file]/route.ts": "real",
  "src/app/admin/(gated)/[store]/settings/seo/page.tsx": "real",
  "src/app/s/[store]/(chooser)/layout.tsx": "real",
  // A store marked demo (D1045): only an owner's store can be one, so a template's, a store template's, a sandbox's or Kaizena Flow's own page offers no switch.
  "src/app/admin/(gated)/platform/stores/[store]/page.tsx": "real",
  "src/app/s/[store]/[market]/layout.tsx": "real",
  // What shoppers are told above the header (`storeNotice()`): a store not yet set up, which a template never is, is a preview.
  "src/components/store-layout.tsx": "real",
  "src/db/health.ts": "template",
  "src/db/schema.ts": "both",
  // The agents' safety eval plays its cases on the template store (PSI 2026-10-24, AST-09).
  "src/server/ai-usage.ts": "real",
  // Kaizena Flow's own customers (D467): the owners of real stores, never a template's, a demo store's or Kaizena Flow's own.
  "src/server/house-customers.ts": "real",
  // The emails that guide owners from trial to plan (D886): real stores only, never a template's, a demo store's or Kaizena Flow's own.
  "src/server/owner-journey.ts": "real",
  // Analytics of Kaizena Flow's plans (D470): customers' stores only.
  "src/server/plan-analytics.ts": "real",
  // Kaizena Flow's own integrations (D465): a test sends the newest real store.
  "src/server/platform-integrations.ts": "real",
  // An Admin API token (D355) answers for a real store only.
  "src/server/api-tokens.ts": "real",
  "src/server/auth.ts": "real",
  // An account's own erasure (D377): only a real store needs the account as its last owner.
  "src/server/account-erasure.ts": "real",
  "src/server/billing.ts": "both",
  // Broadcasts (D297): a template or demo store sends no marketing email.
  "src/server/broadcasts.ts": "real",
  "src/server/automations.ts": "real",
  // The product page's cached buy facts (step 2.13): back in stock is on only for a real, open store, as backInStockOn() says.
  "src/server/buy-facts.ts": "real",
  "src/server/autopilot-goals.ts": "real",
  "src/server/stock-requests.ts": "real",
  "src/server/review-import.ts": "real",
  "src/server/review-requests.ts": "real",
  "src/server/send-allowance.ts": "real",
  "src/server/extras.ts": "real",
  "src/server/review-picture-store.ts": "real",
  "src/server/reviews.ts": "real",
  "src/server/content-grid.ts": "real",
  // A members lock on Kaizena Flow's own pages (D979): a plan counts on a real store only, never a template's, a demo's or a sandbox's.
  "src/server/content-lock.ts": "real",
  // Domains (D315): a template or a store template never buys one, and is never opened for buying.
  "src/server/domain-purchases.ts": "real",
  "src/server/domain-admin.ts": "real",
  // Deals (D464): a template or a store template is never opened as a pilot.
  "src/server/store-features.ts": "real",
  // A demo store (D1045): only an owner's store is marked one, never a template's, a store template's, a sandbox's or Kaizena Flow's own.
  "src/server/store-demo.ts": "real",
  "src/server/domain-account.ts": "real",
  // Design profiles (D176): the Standard store a preview is drawn on, and the default template named among the stores a snapshot is taken from.
  "src/server/design-presets.ts": "template",
  "src/server/cookie-scans.ts": "real",
  "src/server/experiments-running.ts": "real",
  "src/server/extension-launch.ts": "real",
  // Usage and limits (D314): templates and demo stores are never limited, and only real stores count towards an owner's stores.
  "src/server/limits.ts": "real",
  // An account's first open store: its Stripe account is the account's customer (D748 E4).
  "src/server/account-billing.ts": "real",
  // The stores an account moves to one plan: its open ones (D748 E4).
  "src/server/account-move.ts": "real",
  "src/server/usage-alerts.ts": "real",
  "src/server/usage.ts": "real",
  "src/server/manager-tools.ts": "real",
  "src/server/plan-reminders.ts": "template",
  "src/server/platform-customers.ts": "real",
  "src/server/platform-briefing.ts": "real",
  // The organisation numbers whose register facts are watched (D891): real stores' businesses, never a template's or a demo store's.
  "src/server/register-facts.ts": "real",
  "src/server/platform-workflows.ts": "real",
  "src/server/platform-api.ts": "real",
  "src/server/platform-channels.ts": "real",
  // Kaizena Flow's own TV board (D1017): owners' stores only, as the platform home counts them.
  "src/server/tv-platform.ts": "real",
  "src/server/platform-ad-conversions.ts": "real",
  "src/server/platform-overview.ts": "real",
  "src/server/platform-unit-tests.ts": "real",
  "src/server/platform.ts": "real",
  // Private mode (D339): a template or demo store is never private.
  "src/server/private-mode.ts": "real",
  "src/server/store-facts.ts": "real",
  // The front pages a deploy warms (D1010) leave out private stores by the same rule.
  "src/server/challenge-smoke.ts": "real",
  "src/app/admin/(gated)/[store]/settings/private/page.tsx": "real",
  "src/server/referrals.ts": "real",
  "src/server/seo.ts": "real",
  "src/server/setup-tools.ts": "real",
  // Shopping agents (D353): a template or demo store never serves agents.
  "src/server/shopping-agent-settings.ts": "real",
  "src/server/shopping-agents.ts": "real",
  "src/app/s/[store]/agents.md/route.ts": "real",
  "src/server/legal-writer.ts": "real",
  "src/server/page-looks.ts": "real",
  "src/server/store-closure.ts": "template",
  // A free trial's end (D420) makes only a real, open store private.
  "src/server/store-trial.ts": "real",
  "src/server/store-copy.ts": "real",
  "src/server/storefront-api.ts": "real",
  // The style text owners add (step 1.23): the stores a customer owns, Kaizena Flow's store as any.
  "src/server/style-reading.ts": "real",
  "src/server/stores.ts": "both",
  "src/server/support-platform.ts": "real",
  // Premium themes (D286): only a real store keeps a theme it had as given when the theme gets its first price.
  "src/server/theme-prices.ts": "real",
  // Themes from outside (D344): only a real store's look is shared, and only real stores count as using a theme.
  "src/server/theme-submissions.ts": "real",
  "src/server/theme-store.ts": "real",
  "src/app/admin/(gated)/[store]/settings/design/page.tsx": "real",
  "src/app/admin/(gated)/[store]/settings/design/share/page.tsx": "real",
  "src/server/vat-admin.ts": "real",
  "src/server/wordpress.ts": "real",
  "src/server/plugin-sign-in.ts": "real",
  // A new product's maker (D942): the default template's product-safety companies are its own, made with it; every store made from it,
  // a store template among them, got its companies with the store, and those are never a real product's maker.
  "src/server/products.ts": "template",
};

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) sources(full, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

const files = sources(path.join(ROOT, "src"));
const code = (file: string) =>
  readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join("\n");

describe("demo stores are not real stores (D175)", () => {
  it("finds the modules", () => {
    expect(files.length).toBeGreaterThan(200);
  });

  it("never says 'not the template' without the starter", () => {
    const bare = files.filter((f) => /\bnot\s+(\w+\.)?is_template\b/i.test(code(f))).map((f) => path.relative(ROOT, f));
    expect(bare).toEqual([]);
  });

  it("lists every reader of is_template with what it means", () => {
    const readers = files
      .filter((f) => /\bis_template\b|\.isTemplate\b/.test(code(f)))
      .map((f) => path.relative(ROOT, f))
      .sort();
    expect(readers).toEqual(Object.keys(READERS).sort());
  });

  it("leaves starters out wherever a reader means 'a real store'", () => {
    const missing = Object.entries(READERS)
      .filter(([, meaning]) => meaning === "real" || meaning === "both")
      .filter(([file]) => !/\bstarter\b/.test(code(path.join(ROOT, file))))
      .map(([file]) => file);
    expect(missing).toEqual([]);
  });

  it("copies a new store only from the source the database decides", () => {
    const copiers = files.filter((f) => /commerce\.clone_store\(/.test(code(f))).map((f) => path.relative(ROOT, f)).sort();
    // design-presets.ts makes a design profile's workspace (D177) from the default template, `starter_source(null)`; demo-stores.ts makes a
    // demo store (D277) from published starting content; submission-content.ts a theme submission's pages' store (D388) from the default
    // template; a store template's frozen copy is made in SQL (`commerce.freeze_starter()`), never here.
    expect(copiers).toEqual([
      "src/server/demo-stores.ts",
      "src/server/design-presets.ts",
      "src/server/platform.ts",
      "src/server/store-starters.ts",
      "src/server/submission-content.ts",
    ]);
    for (const file of copiers) {
      const calls = code(path.join(ROOT, file)).match(/commerce\.clone_store\(\s*[^,]+/g) ?? [];
      for (const call of calls) expect(call, file).toMatch(/commerce\.starter_source\(/);
    }
  });
});

/**
 * The page builder's sandboxes (D457, `docs/builder-sandbox.md` 4.6) are not real stores either: every reader above that means a real store
 * leaves them out too (names `sandbox`), and so does every reader that leaves store templates out by `not s.starter` alone; or it is listed
 * here with the reason it need not. A sandbox is still limited (D314's exemption is the templates' alone) and still private.
 */
const ADMIN_ONLY = "A page of a store's admin: a sandbox's only member is the sandbox account, which never signs in.";
const NOT_OPEN = "Runs only for a store open for jobs (`commerce.store_is_active()`), which a sandbox never is.";
const MEMBERS = "Lists a person's stores through their membership: a sandbox's only member is the sandbox account, which never signs in.";
const SANDBOX_KEPT: Record<string, string> = {
  "src/app/admin/(gated)/[store]/settings/seo/page.tsx": ADMIN_ONLY,
  "src/app/admin/(gated)/[store]/settings/private/page.tsx": ADMIN_ONLY,
  "src/app/admin/(gated)/[store]/settings/design/page.tsx": ADMIN_ONLY,
  "src/app/admin/(gated)/[store]/settings/design/share/page.tsx": ADMIN_ONLY,
  "src/app/s/[store]/(chooser)/layout.tsx": "A sandbox never finishes setting up, so its storefront is never indexed.",
  "src/app/s/[store]/[market]/layout.tsx": "A sandbox never finishes setting up, so its storefront is never indexed.",
  "src/components/store-layout.tsx": "A sandbox never finishes setting up, so its storefront says it is a preview.",
  "src/server/account-erasure.ts": "An account's own erasure: the sandbox account is never erased.",
  "src/server/automations.ts": NOT_OPEN,
  "src/server/buy-facts.ts": NOT_OPEN,
  "src/server/broadcasts.ts": `${NOT_OPEN} And email.ts suppresses every email of a sandbox.`,
  "src/server/stock-requests.ts": NOT_OPEN,
  "src/server/review-requests.ts": NOT_OPEN,
  "src/server/review-picture-store.ts": NOT_OPEN,
  "src/server/reviews.ts": NOT_OPEN,
  "src/server/usage-alerts.ts": NOT_OPEN,
  "src/server/review-import.ts": "Importing reviews is a store admin's action, which no sandbox has.",
  "src/server/autopilot-goals.ts": "Counts stores that finished setting up, which a sandbox never does.",
  "src/server/cookie-scans.ts": "Scans stores that finished setting up, which a sandbox never does.",
  "src/server/private-mode.ts": "A sandbox is private as a real store may be; the database keeps it so (`stores.sandbox_private`).",
  "src/server/store-facts.ts": "Reads a private store's version: a sandbox is private as a real store may be.",
  "src/server/challenge-smoke.ts": "A sandbox is always private, so the front pages a deploy warms leave it out by the private rule.",
  "src/server/seo.ts": "A sandbox is private and never finishes setting up, so it is never indexable.",
  "src/server/setup-tools.ts": "The AI manager's setup tools, never offered in a sandbox.",
  "src/server/page-looks.ts": "The AI manager's eyes, never offered in a sandbox.",
  "src/server/shopping-agent-settings.ts": "The database refuses shopping agents for a sandbox (`stores.sandbox_closed_doors`).",
  "src/server/store-trial.ts": "Makes private only a store that finished setting up and is public, which a sandbox never is.",
  "src/server/support-kaizen.ts": MEMBERS,
  "src/server/store-mcp.ts": MEMBERS,
  "src/server/work-owner.ts": MEMBERS,
};

describe("sandboxes are not real stores (D457)", () => {
  const mentions = (file: string) => /\bsandbox\b/.test(code(path.join(ROOT, file)));
  const realReaders = Object.entries(READERS)
    .filter(([, meaning]) => meaning === "real" || meaning === "both")
    .map(([file]) => file);
  const starterOnly = files
    .filter((f) => /\bnot\s+s\.starter\b/.test(code(f)))
    .map((f) => path.relative(ROOT, f))
    .filter((f) => !(f in READERS));

  it("leaves sandboxes out wherever a reader means a real store, or says why not", () => {
    const missing = [...realReaders, ...starterOnly].filter((file) => !mentions(file) && !(file in SANDBOX_KEPT));
    expect(missing).toEqual([]);
  });

  it("keeps the list true: every file on it reads stores and names no sandbox", () => {
    const readers = new Set([...realReaders, ...starterOnly]);
    expect(Object.keys(SANDBOX_KEPT).filter((file) => !readers.has(file) || mentions(file))).toEqual([]);
  });

  it("never exempts a sandbox from the limits, as templates are", () => {
    const limits = code(path.join(ROOT, "src/server/limits.ts"));
    expect(limits).toMatch(/s\.is_template or s\.starter or s\.house as exempt/);
    expect(limits).not.toMatch(/sandbox[^\n]*as exempt|as exempt[^\n]*sandbox/);
  });

  it("sends no email from a sandbox, of any kind", () => {
    expect(code(path.join(ROOT, "src/server/email.ts"))).toMatch(/if \(store\.sandbox\) return "suppressed: a sandbox sends no email";/);
  });
});

/**
 * Kaizena Flow's own store (D466, `docs/platform-parity-plan.md` seam 1) is a real store, but not a customer: it has no plan, no limits and
 * no trial, and is never counted among Kaizena Flow's stores. Every reader that leaves templates, store templates and sandboxes out all
 * together (a customer's store) names `house` too, or is listed here with why Kaizena Flow's store counts there as any store does.
 */
const AS_ANY_STORE = "A store's own working, which Kaizena Flow's store has as any store does.";
const HOUSE_COUNTS: Record<string, string> = {
  "src/server/api-tokens.ts": "Its own Admin API tokens (D355), as any store's.",
  "src/server/auth.ts": "The stores a person works in: Kaizena Flow's store is in the platform admins' switcher.",
  "src/server/design-presets.ts": "Theme updates reach its installed themes as any store's (D245).",
  "src/server/experiments-running.ts": "The proxy's store for A/B tests: Kaizena Flow tests its own pages (step 5).",
  "src/server/platform-unit-tests.ts": AS_ANY_STORE,
  "src/server/store-features.ts": "Deals open for it as a pilot, as for any store (D464).",
  "src/server/style-reading.ts": "The style text its own store adds is read as any store's (step 1.23); Kaizena Flow's site is the row besides.",
  "src/server/vat-admin.ts": "A country its market is in is in use, as any store's.",
  "src/server/wordpress.ts": AS_ANY_STORE,
  "src/server/plugin-sign-in.ts": "The stores a person may connect the Figma plugin to: Kaizena Flow's store, for its own pages, as any store (D898 F1).",
};

describe("Kaizena Flow's own store is not a customer (D466)", () => {
  const CUSTOMER = /is_template or s?\.?starter or s?\.?sandbox\)|starter or s\.is_template or s\.sandbox/;
  const readers = files.filter((f) => CUSTOMER.test(code(f))).map((f) => path.relative(ROOT, f));
  const mentions = (file: string) => /\bhouse\b/.test(code(path.join(ROOT, file)));

  it("leaves it out wherever the stores are a customer's, or says why it counts", () => {
    expect(readers.filter((file) => !mentions(file) && !(file in HOUSE_COUNTS))).toEqual([]);
  });

  it("keeps the list true: every file on it reads customers' stores and names no house", () => {
    expect(Object.keys(HOUSE_COUNTS).filter((file) => !readers.includes(file) || mentions(file))).toEqual([]);
  });

  it("exempts it from the limits, bills it nowhere and lists it among no plans", () => {
    expect(code(path.join(ROOT, "src/server/billing.ts"))).toMatch(/not s\.house(?: and not s\.workspace)?`\s*:\s*sql`s\.status <> 'closed' and not s\.starter and not s\.sandbox and not s\.house/);
  });
});
