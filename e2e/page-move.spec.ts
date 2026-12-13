import { expect, type Page, test } from "@playwright/test";

import { newPageContent, pageInput } from "../src/lib/page-content";
import { pageMoveCss } from "../src/lib/page-move";
import { newBlock } from "../src/lib/page-rows";
import { testDb, testStore } from "./db";

/**
 * Moving between pages (D965): a page fades out and the next comes in, a product's picture moves from its card to its page, and nothing
 * moves for a visitor who prefers less motion or where the theme says None. Each view transition the page starts is recorded with the
 * animations it runs, read once it is ready. A theme's other choices are tried by adding their rules after the demo store's own.
 */

type Move = {
  animations: { pseudo: string; name: string | null; duration: number; frames: string }[];
  /** The header's, the bottom bar's and an open dialog's view transition name and class, read as the move starts. */
  kept: { what: string; name: string; group: string }[];
  done?: boolean;
  error?: string;
};

async function recordMoves(page: Page) {
  await page.addInitScript(() => {
    const moves: Move[] = [];
    (window as unknown as { __moves: Move[] }).__moves = moves;
    const start = Document.prototype.startViewTransition;
    if (!start) return;
    Document.prototype.startViewTransition = function (this: Document, ...args: Parameters<Document["startViewTransition"]>) {
      const transition = start.apply(this, args);
      const move: Move = { animations: [], kept: [] };
      moves.push(move);
      transition.ready.then(
        () => {
          for (const element of document.querySelectorAll<HTMLElement>("[data-hiding-header],[data-default-bar],dialog[open]")) {
            if (!element.checkVisibility()) continue;
            const style = getComputedStyle(element);
            const what = element.localName === "dialog" ? "dialog" : element.hasAttribute("data-hiding-header") ? "header" : "bar";
            move.kept.push({ what, name: style.viewTransitionName, group: style.viewTransitionClass });
          }
          for (const animation of document.getAnimations()) {
            const effect = animation.effect as KeyframeEffect | null;
            if (!effect?.pseudoElement?.startsWith("::view-transition")) continue;
            move.animations.push({
              pseudo: effect.pseudoElement,
              name: "animationName" in animation ? (animation as CSSAnimation).animationName : null,
              duration: Number(effect.getComputedTiming().duration) || 0,
              frames: JSON.stringify(effect.getKeyframes()),
            });
          }
        },
        (error: unknown) => {
          move.error = String(error);
        },
      );
      void transition.finished.then(() => {
        move.done = true;
      });
      return transition;
    };
  });
}

const movesOf = (page: Page) => page.evaluate(() => (window as unknown as { __moves: Move[] }).__moves);

/** Opens the demo store's products and follows the first product's card to its page, once the router has it. */
async function openFirstProduct(page: Page, before?: (page: Page) => Promise<void>) {
  await page.goto("/s/demo/no/products");
  const card = page.locator(".product-card").first();
  await expect(card.locator("img")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await before?.(page);
  await card.locator("h2 a").click();
  await page.waitForURL(/\/s\/demo\/no\/p\//);
  await expect.poll(async () => (await movesOf(page)).some((move) => move.done)).toBe(true);
  const moves = await movesOf(page);
  expect(moves.filter((move) => move.error)).toEqual([]);
  return moves.flatMap((move) => move.animations);
}

test.describe("moving between pages", () => {
  test.use({ reducedMotion: "no-preference" });

  test("the page fades and the product's picture moves from its card to its page", async ({ page }) => {
    await recordMoves(page);
    const animations = await openFirstProduct(page);
    // The old page leaves quickly, the new one comes in after it.
    expect(animations.some((animation) => /^::view-transition-old\(/.test(animation.pseudo) && animation.duration === 150)).toBe(true);
    expect(animations.map((animation) => animation.name)).toContain("kzi");
    // The card's picture (the one under the pointer) has a group of its own, moving to the gallery's frame.
    const picture = animations.find((animation) => animation.pseudo === "::view-transition-group(kzm)");
    expect(picture?.duration).toBeGreaterThan(0);
    const frames = JSON.parse(picture?.frames ?? "[]") as { transform?: string }[];
    expect(frames.at(0)?.transform).not.toBe(frames.at(-1)?.transform);
    // The header keeps a picture of its own, above the pages.
    expect((await movesOf(page)).flatMap((move) => move.kept)).toContainEqual({ what: "header", name: "match-element", group: "kzc" });
    await expect(page.locator("main img").first()).toBeVisible();
  });

  test("the theme's Rise brings the page up", async ({ page }) => {
    await recordMoves(page);
    const animations = await openFirstProduct(page, (p) => p.addStyleTag({ content: pageMoveCss("rise", true) }).then(() => undefined));
    const coming = animations.find((animation) => animation.name === "kzi");
    expect(coming?.frames).toContain("translate");
  });

  test("the theme's None moves nothing", async ({ page }) => {
    await recordMoves(page);
    const animations = await openFirstProduct(page, (p) => p.addStyleTag({ content: pageMoveCss("none", true) }).then(() => undefined));
    expect(animations.filter((animation) => animation.duration > 0)).toEqual([]);
  });
});

test.describe("moving within a page", () => {
  test.use({ reducedMotion: "no-preference" });

  test("a variant's own picture taking the first place, and Add to cart, move nothing", async ({ page }) => {
    await recordMoves(page);
    // The black cup's picture takes the gallery's first place as the page starts.
    await page.goto("/s/demo/no/p/demo-keramikkopp");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Legg i handlekurven" }).first().click();
    await expect(page.getByText("Lagt i handlekurven").first()).toBeVisible();
    expect(await movesOf(page)).toEqual([]);
  });
});

test.describe("the cart drawer on a phone", () => {
  test.use({ reducedMotion: "no-preference", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("comes in above the header and the gallery, not as a page", async ({ page }) => {
    await recordMoves(page);
    await page.goto("/s/demo/no/p/demo-keramikkopp");
    await page.waitForLoadState("networkidle");
    await page.locator('header a[href$="/cart"]:visible').first().click();
    await expect(page.locator("dialog[open]")).toBeVisible();
    await expect.poll(async () => (await movesOf(page)).some((move) => move.done)).toBe(true);
    const moves = await movesOf(page);
    expect(moves.filter((move) => move.error)).toEqual([]);
    // The drawer's picture is of the header's class, so it comes last among them, above both; the page itself does not move.
    expect(moves.flatMap((move) => move.kept)).toContainEqual({ what: "dialog", name: "match-element", group: "kzc" });
    expect(moves.flatMap((move) => move.animations).map((animation) => animation.name)).not.toContain("kzi");
  });
});

test.describe("moving between pages with less motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("nothing moves, and the next page is there", async ({ page }) => {
    await recordMoves(page);
    const animations = await openFirstProduct(page);
    expect(animations.filter((animation) => animation.duration > 0)).toEqual([]);
    // The page left stays in the document, hidden, for going back to it.
    await expect(page.locator("main h1:visible")).toHaveCount(1);
  });
});

test.describe("a card's picture and title move into the page it opens (D973)", () => {
  test.use({ reducedMotion: "no-preference" });
  let store = "";
  const picture = { url: "/demo/lamp.svg", width: 800, height: 600, alt: "En lampe" };

  test.beforeAll(async () => {
    const made = await testStore("flytt");
    store = made.slug;
    // A post's picture has a full address (its schema's), the site's own here.
    const origin = new URL(test.info().project.use.baseURL ?? "http://localhost:3000").origin;
    const post = { ...newPageContent(), title: "Lampa i vinduet", slug: "lampa", thumbnail: { ...picture, url: `${origin}${picture.url}` } };
    expect(pageInput.safeParse(post).error?.issues).toBeUndefined();
    // A grid of one card, the shop's category of lamps with its own picture.
    const grid = {
      ...newBlock("contentGrid", () => "kortene"),
      source: { type: "custom" },
      items: [
        { id: "lamper", title: "Lamper", text: "", picture, link: { kind: "category", slug: "lamper" }, buttonLabel: "", date: null, badge: "", priceText: "", details: [] },
      ],
      show: { image: true, heading: true, excerpt: false, price: false, button: false },
    };
    const cards = { ...newPageContent(), title: "Kort", slug: "kort", rows: [{ id: "rad", type: "row", layout: "1", columns: [{ id: "kolonne", blocks: [grid] }] }] };
    // What the builder saves is what the page's own schema accepts.
    expect(pageInput.safeParse(cards).error?.issues).toBeUndefined();
    const sql = testDb();
    try {
      await sql`
        insert into commerce.pages (store_id, type, slug, draft, published, published_at, first_published_at)
        values (${made.id}, 'article', 'lampa', ${sql.json(post)}, ${sql.json(post)}, now(), now())`;
      await sql`
        insert into commerce.pages (store_id, slug, draft, published, published_at)
        values (${made.id}, 'kort', ${sql.json(cards)}, ${sql.json(cards)}, now())`;
      await sql`
        insert into commerce.terms (store_id, content_type, kind, name, slug, image_url)
        values (${made.id}, 'product', 'category', 'Lamper', 'lamper', ${picture.url})`;
    } finally {
      await sql.end();
    }
  });

  /** Opens `from`, points at its first card and follows its title to `to`, once the router has it; the moves' animations. */
  async function followCard(page: Page, from: string, to: RegExp) {
    await recordMoves(page);
    await page.goto(from);
    const card = page.locator("li[data-item-id]").first();
    await expect(card.locator("img")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await card.hover();
    await card.locator("[data-kz-text=title] a").click();
    await page.waitForURL(to);
    await expect.poll(async () => (await movesOf(page)).some((move) => move.done)).toBe(true);
    const moves = await movesOf(page);
    // Two elements of one name would stop the whole move: none did.
    expect(moves.filter((move) => move.error)).toEqual([]);
    return moves.flatMap((move) => move.animations);
  }

  /** The group of a name moves: from the card's place and size to the page's. */
  function moved(animations: Move["animations"], name: string) {
    const group = animations.find((animation) => animation.pseudo === `::view-transition-group(${name})`);
    expect(group?.duration, name).toBeGreaterThan(0);
    const frames = JSON.parse(group?.frames ?? "[]") as { transform?: string; width?: string }[];
    expect(frames.at(0)?.transform, name).not.toBe(frames.at(-1)?.transform);
  }

  test("a post's card moves its picture and title into the post", async ({ page }) => {
    const animations = await followCard(page, `/s/${store}/no/blog`, /\/blog\/lampa$/);
    moved(animations, "kzm");
    moved(animations, "kzt");
    await expect(page.locator("h1.kzh")).toHaveText("Lampa i vinduet");
  });

  test("a category's card moves its picture and name into the category's page", async ({ page }) => {
    const animations = await followCard(page, `/s/${store}/no/kort`, /\/category\/lamper$/);
    moved(animations, "kzm");
    moved(animations, "kzt");
    await expect(page.locator("h1.kzh")).toHaveText("Lamper");
    await expect(page.locator("img.kzg")).toBeVisible();
  });
});
