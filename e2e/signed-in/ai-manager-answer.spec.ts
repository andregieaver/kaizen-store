import { expect, test, type Page } from "@playwright/test";

import { encryptSecret, parseKey } from "../../src/lib/secret-box";
import { testDb } from "../db";

import { OWNER } from "./accounts";

/**
 * The AI manager's answer, formatted and with its pictures (D1012): an answer kept in a conversation is drawn from its Markdown (bold, lists,
 * a table, links), its ```stats, ```chart and ```diagram blocks as figure tiles, a chart and boxes with arrows, a block that does not read
 * says so, and HTML stays the characters typed. The chat is never asked: the conversation is written to the database.
 */
test.use({ storageState: OWNER.state });

const RICH_ANSWER = [
  "### Where the store stands",
  "**Payments are in test mode.** Shoppers cannot really pay yet.",
  "Switch this on at [Payments](/admin/{store}/settings/payments) before you promote anything.",
  "",
  "```stats",
  '[{"label":"Revenue","value":"€4,820.00","change":"+18% on last week","tone":"good"},{"label":"Orders","value":"37","change":"−3 on last week","tone":"bad"},{"label":"Average order","value":"€130.27"}]',
  "```",
  "",
  "Revenue rose every week this month:",
  "```chart",
  '{"type":"area","title":"Revenue by week","labels":["16 Nov","23 Nov","30 Nov","7 Dec","14 Dec"],"series":[{"name":"Revenue","values":[2140,2610,3050,4090,4820]}],"format":"money","currency":"EUR"}',
  "```",
  "",
  "Most of it came from two countries:",
  "```chart",
  '{"type":"share","title":"Revenue by country","rows":[{"label":"Norway","value":2610},{"label":"Sweden","value":1290},{"label":"Denmark","value":620},{"label":"Finland","value":300}],"format":"money","currency":"EUR"}',
  "```",
  "",
  "How an order moves once it is paid:",
  "```mermaid",
  "flowchart TD",
  "  A[Paid] --> B[Packed]",
  "  B -->|label printed| C(Shipped)",
  "  C --> D{Delivered?}",
  "  D -- yes --> E[Done]",
  "  D -- no --> F[Ask the carrier]",
  "```",
  "",
  "| Step | Where |",
  "|---|---|",
  "| Add products | Products |",
  "| Turn on payments | Settings → Payments |",
  "",
  "1. **Add your first products.**",
  "2. **Collect email sign-ups** and turn on the welcome email.",
  "",
  "<b>not bold</b>",
  "```chart",
  '{"type":"radar"}',
  "```",
].join("\n");

async function storeWithAnswer(content: (slug: string) => string): Promise<{ slug: string; conversation: string }> {
  const sql = testDb();
  try {
    const slug = `ai-answer-${Date.now().toString(36)}`;
    const [access] = await sql`insert into commerce.access_requests (email, name, store_name) values (${`${slug}@example.com`}, 'Kari', 'Lampebutikken') returning id`;
    const [{ id: storeId }] = await sql`select commerce.approve_access_request(${access.id}, ${slug}, 'Lampebutikken', null) as id`;
    const [owner] = await sql`select id from commerce.accounts where email = ${OWNER.email}`;
    await sql`insert into commerce.store_members (store_id, account_id, role) values (${storeId}, ${owner.id}, 'owner')`;
    const key = parseKey(process.env.SETTINGS_ENCRYPTION_KEY)!;
    await sql`
      insert into commerce.ai_providers (store_id, provider, base_url, api_key_encrypted, api_key_hint, text_model, enabled)
      values (${storeId}, 'custom', 'http://127.0.0.1:9/v1', ${encryptSecret("sk-stand-in", key)}, '…in', 'stand-in', true)`;
    const [conversation] = await sql`
      insert into commerce.assistant_conversations (store_id, account_id, title) values (${storeId}, ${owner.id}, 'How is the store doing?') returning id`;
    await sql`
      insert into commerce.assistant_messages (store_id, conversation_id, role, content, created_at)
      values (${storeId}, ${conversation.id}, 'user', 'How is the store doing, and what should I do next?', now() - interval '1 minute'),
             (${storeId}, ${conversation.id}, 'assistant', ${content(slug)}, now())`;
    return { slug, conversation: conversation.id };
  } finally {
    await sql.end();
  }
}

async function openAnswer(page: Page) {
  const { slug, conversation } = await storeWithAnswer((s) => RICH_ANSWER.replace("{store}", s));
  await page.goto(`/admin/${slug}/assistant?c=${conversation}`);
  const answer = page.locator("[data-answer-text]").first();
  await expect(answer).toBeVisible();
  return { slug, answer };
}

test("an answer's Markdown is drawn as formatted text, never as its marks or as HTML", async ({ page }) => {
  const { slug, answer } = await openAnswer(page);
  await expect(answer.locator("strong").filter({ hasText: "Payments are in test mode." })).toBeVisible();
  await expect(answer.getByRole("heading", { name: "Where the store stands" })).toBeVisible();
  await expect(answer.getByRole("link", { name: "Payments", exact: true })).toHaveAttribute("href", `/admin/${slug}/settings/payments`);
  await expect(answer.getByRole("table").getByRole("cell", { name: "Settings → Payments" })).toBeVisible();
  await expect(answer.getByRole("list").filter({ hasText: "Add your first products" }).getByRole("listitem")).toHaveCount(2);
  await expect(answer).not.toContainText("**");
  await expect(answer).not.toContainText("```");
  // HTML from the model is the characters it typed.
  await expect(answer).toContainText("<b>not bold</b>");
  await expect(answer.locator("b")).toHaveCount(0);
});

test("an answer's figure tiles, charts and diagram are drawn, each named, with a chart's figures in its table", async ({ page }) => {
  const { answer } = await openAnswer(page);
  const tiles = answer.locator('[data-answer-visual="stats"]');
  await expect(tiles.getByText("€4,820.00")).toBeVisible();
  await expect(tiles.getByText("+18% on last week")).toBeVisible();

  const revenue = answer.getByRole("img", { name: "Revenue by week" });
  await expect(revenue).toBeVisible();
  const figure = answer.locator("figure").filter({ hasText: "Revenue by week" });
  await figure.getByText("Data table").click();
  await expect(figure.getByRole("row", { name: /14 Dec\s+€4,820/ })).toBeVisible();

  // A share is bars with each part of the whole, worked out in code.
  const share = answer.locator("figure").filter({ hasText: "Revenue by country" });
  await expect(share.getByText("54.1%")).toBeVisible();

  const diagram = answer.getByRole("img", { name: "Diagram" });
  await expect(diagram).toBeVisible();
  await expect(diagram.locator("text").filter({ hasText: "Ask the carrier" })).toHaveCount(1);
  await expect(diagram.locator("desc")).toContainText("Packed → Shipped (label printed)");

  await expect(answer.getByText("This picture could not be drawn.")).toBeVisible();
});
