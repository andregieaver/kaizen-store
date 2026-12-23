import { expect, test, type Page } from "@playwright/test";

import { awake } from "../awake";
import { testDb } from "../db";

import { E2E_STORE, OWNER } from "./accounts";
import { openBlockSettings } from "./builder-tools";

/**
 * A keystroke draws the edited component again and leaves the rest of the canvas as it is (code review FB2, incident 201465b3), so a long
 * page stays quick to edit. React tells its developer tools of every commit; this test listens there and counts the rows, columns and
 * components React drew, which no change in the page would show.
 */
test.use({ storageState: OWNER.state, viewport: { width: 1600, height: 1000 } });

const SLUG = `tegning-${Date.now().toString(36)}`;
const ROWS = 30;
let pageId = "";

const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

const row = (n: number) => ({
  id: `row-${n}`,
  type: "row",
  layout: "2",
  columns: [
    { id: `col-${n}-a`, blocks: [{ id: `head-${n}`, type: "heading", text: `Heading ${n}`, level: 2 }, { id: `text-${n}`, type: "richText", doc: paragraph(`Words ${n}`) }] },
    { id: `col-${n}-b`, blocks: [{ id: `side-${n}`, type: "heading", text: `Beside ${n}`, level: 3 }] },
  ],
});

test.beforeAll(async () => {
  const sql = testDb();
  try {
    const [store] = await sql`select id from commerce.stores where slug = ${E2E_STORE}`;
    const content = {
      title: "Tegning",
      slug: SLUG,
      thumbnail: null,
      seo: { title: "", description: "" },
      searchEngines: true,
      aiAssistants: true,
      categories: [],
      tags: [],
      rows: Array.from({ length: ROWS }, (_, n) => row(n + 1)),
    };
    const [made] = await sql`
      insert into commerce.pages (store_id, slug, draft, published, published_at)
      values (${store.id}, ${SLUG}, ${sql.json(content)}, ${sql.json(content)}, now()) returning id`;
    pageId = String(made.id);
  } finally {
    await sql.end();
  }
});

test.afterAll(async () => {
  const sql = testDb();
  try {
    await sql`delete from commerce.pages where id = ${pageId}`;
  } finally {
    await sql.end();
  }
});

type Drawn = { commits: number; rows: string[]; columns: string[]; blocks: string[] };

/** Listens to React's commits from before the page's first script, counting the canvas's parts drawn in each. */
const listen = (page: Page) =>
  page.addInitScript(() => {
    type Fiber = { tag: number; flags: number; memoizedProps: Record<string, unknown> | null; alternate: Fiber | null; child: Fiber | null; sibling: Fiber | null };
    const seen = { commits: 0, rows: [] as string[], columns: [] as string[], blocks: [] as string[] };
    const idOf = (value: unknown) => String((value as { id?: string }).id);
    const walk = (first: Fiber | null) => {
      for (let fiber = first; fiber; fiber = fiber.sibling) {
        const props = fiber.memoizedProps;
        // A function component (0), or one behind `memo` (14 and 15), that ran in this commit (PerformedWork, 1).
        if ((fiber.tag === 0 || fiber.tag === 14 || fiber.tag === 15) && fiber.flags & 1 && props && "actions" in props && "dragging" in props) {
          if (props.block) seen.blocks.push(idOf(props.block));
          else if (props.column) seen.columns.push(idOf(props.column));
          else if (props.row) seen.rows.push(idOf(props.row));
        }
        // Children React left alone are the very same fibers as before.
        if (fiber.child !== fiber.alternate?.child) walk(fiber.child);
      }
    };
    Object.assign(window, {
      __drawn: seen,
      __REACT_DEVTOOLS_GLOBAL_HOOK__: {
        supportsFiber: true,
        renderers: new Map(),
        inject: () => 1,
        onCommitFiberRoot: (_id: number, root: { current: Fiber }) => {
          seen.commits += 1;
          walk(root.current);
        },
        onCommitFiberUnmount: () => {},
        onPostCommitFiberRoot: () => {},
      },
    });
  });

const forget = (page: Page) =>
  page.evaluate(() => {
    const seen = (window as unknown as { __drawn: { commits: number; rows: string[]; columns: string[]; blocks: string[] } }).__drawn;
    seen.commits = 0;
    seen.rows.length = seen.columns.length = seen.blocks.length = 0;
  });
const drawn = (page: Page) => page.evaluate(() => (window as unknown as { __drawn: Drawn }).__drawn);

test("a keystroke in a heading's settings draws that heading again, not the page's other components", async ({ page }) => {
  await listen(page);
  await page.goto(`/admin/${E2E_STORE}/pages/${pageId}`);
  await awake(page, "builder");
  const canvas = page.locator("[data-builder-page]");
  const block = (id: string) => canvas.locator(`[data-builder-item="block"][data-builder-id="${id}"]`);
  await openBlockSettings(page, block("head-3"));
  const field = page.locator("[data-settings-panel]").getByRole("textbox").first();
  await field.click();
  await page.keyboard.press("End");
  // The first letter also marks the page as changed: the second is a keystroke like all the rest.
  await page.keyboard.type("x");
  await expect(block("head-3")).toContainText("Heading 3x");
  await forget(page);

  await page.keyboard.type("yzyzyzyzyz");
  await expect(block("head-3")).toContainText("Heading 3xyzyzyzyzyz");
  const after = await drawn(page);

  // Drawn, so the listener hears React; and nothing else was.
  expect(after.blocks).toContain("head-3");
  expect([...new Set(after.blocks)]).toEqual(["head-3"]);
  expect([...new Set(after.rows)]).toEqual(["row-3"]);
});
