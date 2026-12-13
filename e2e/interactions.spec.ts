import { expect, test, type Page } from "@playwright/test";

import { testDb } from "./db";

/**
 * Interactions (D966): a part's looks while pointed at and while switched on, and what a click on it does (show or hide another part,
 * switch its own look, one of a group at a time, scroll to a part). Arranged in the database, as the page builder saves it. What matters:
 * a part hidden until a click shows it is there without scripts, the keyboard works every click, and a button's own link stays on the page.
 */

const heading = (id: string, text: string, extra: Record<string, unknown> = {}) => ({ id, type: "heading", text, level: 2, ...extra });
const button = (id: string, label: string, extra: Record<string, unknown> = {}) => ({ id, type: "button", label, href: "/annet-sted", ...extra });
const row = (id: string, blocks: unknown[], extra: Record<string, unknown> = {}) => ({
  id,
  type: "row",
  layout: "1",
  columns: [{ id: `${id}-c`, blocks }],
  ...extra,
});

const MORE = "Her er mer å lese";
const FAR = "Langt nede på siden";

const ROWS = [
  row("top", [
    button("b-show", "Vis mer", { motion: { click: { do: "toggle", to: "more" } } }),
    heading("more", MORE, { motion: { states: { hidden: true } } }),
    heading("look", "Trykk på meg", {
      motion: { click: { do: "toggle" }, states: { hover: { color: "#ff0000" }, on: { background: "#00ff00" } } },
    }),
    heading("t1", "Fane én", { motion: { click: { do: "show" }, states: { group: "faner", startOn: true, on: { background: "#0000ff" } } } }),
    heading("t2", "Fane to", { motion: { click: { do: "show" }, states: { group: "faner", on: { background: "#0000ff" } } } }),
    button("b-far", "Til bunnen", { motion: { click: { do: "scroll", to: "far" } } }),
  ]),
  row("middle", [heading("filler", "Mellomrom")], { fullHeight: true }),
  row("far", [heading("far-h", FAR)], { fullHeight: true }),
];

async function arrange(rows: unknown[]): Promise<string> {
  const slug = `klikk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const sql = testDb();
  try {
    const [request] = await sql`
      insert into commerce.access_requests (email, name, store_name)
      values (${`${slug}@example.com`}, 'Siri', 'Klikkbutikk') returning id`;
    const [{ id: storeId }] = await sql`select commerce.approve_access_request(${request.id}, ${slug}, 'Klikkbutikk', null) as id`;
    const content = {
      title: "Klikk",
      slug: "klikk",
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows,
    };
    await sql`
      insert into commerce.pages (store_id, type, slug, draft, published, published_at)
      values (${storeId}, 'page', 'klikk', ${sql.json(content as never)}, ${sql.json(content as never)}, now())`;
  } finally {
    await sql.end();
  }
  return `/s/${slug}/no/klikk`;
}

let url = "";
test.beforeAll(async () => {
  url = await arrange(ROWS);
});

const part = (page: Page, id: string) => page.locator(`.kz-${id}`).first();
const background = (page: Page, id: string) => part(page, id).evaluate((el) => getComputedStyle(el).backgroundColor);

test("a button shows and hides a part, and its link stays on the page", async ({ page }) => {
  await page.goto(url);
  await expect(page.getByText(MORE)).toBeHidden();
  const show = page.getByRole("link", { name: "Vis mer" });
  // The click script is fetched after hydration; the part says what it opens once it is there.
  await expect(part(page, "b-show")).toHaveAttribute("aria-expanded", "false");
  await show.click();
  await expect(page.getByText(MORE)).toBeVisible();
  await expect(part(page, "b-show")).toHaveAttribute("aria-expanded", "true");
  await show.click();
  await expect(page.getByText(MORE)).toBeHidden();
  await expect(part(page, "b-show")).toHaveAttribute("aria-expanded", "false");
  // Still this page: the button's link (Next's) found its click handled.
  expect(new URL(page.url()).pathname).toMatch(/\/klikk$/);
});

test("a part switches its own look by the pointer and the keyboard", async ({ page }) => {
  await page.goto(url);
  const look = part(page, "look");
  await expect(look).toHaveAttribute("role", "button");
  await expect(look).toHaveAttribute("aria-pressed", "false");
  await look.hover();
  await expect.poll(() => look.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(255, 0, 0)");
  await look.focus();
  await page.keyboard.press("Enter");
  await expect(look).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => background(page, "look")).toBe("rgb(0, 255, 0)");
  await page.keyboard.press(" ");
  await expect(look).toHaveAttribute("aria-pressed", "false");
});

test("one part of a group is on at a time", async ({ page }) => {
  await page.goto(url);
  await expect(part(page, "t1")).toHaveAttribute("data-kz-on", "");
  await expect.poll(() => background(page, "t1")).toBe("rgb(0, 0, 255)");
  await expect(part(page, "t2")).toHaveAttribute("aria-pressed", "false");
  await part(page, "t2").click();
  await expect(part(page, "t2")).toHaveAttribute("data-kz-on", "");
  await expect(part(page, "t1")).not.toHaveAttribute("data-kz-on", "");
});

test("a button scrolls to a part further down", async ({ page }) => {
  await page.goto(url);
  await expect(part(page, "b-far")).toHaveAttribute("data-kz-do", "scroll");
  await expect(page.getByText(FAR)).not.toBeInViewport();
  // The script is there once the button that shows a part has said what it opens.
  await expect(part(page, "b-show")).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("link", { name: "Til bunnen" }).click();
  await expect(page.getByText(FAR)).toBeInViewport();
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("a part hidden until a click is shown, so nothing is out of reach", async ({ page }) => {
    await page.goto(url);
    await expect(page.getByText(MORE)).toBeVisible();
  });
});
