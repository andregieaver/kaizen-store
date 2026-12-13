import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb } from "@/db/client";
import { newPageContent } from "@/lib/page-content";

import { makeStore, ownerOf, type Fixture } from "./invoice-test-fixture";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {}, after: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

const { savePage } = await import("./pages");
const { makePreviewLink, previewLinkOf } = await import("./preview-links");
const { addPageComment, deletePageComment, listPageComments, resolvePageComment } = await import("./page-comments");

/**
 * Comments on a page (D975): the team sees every comment with its writer, a client through a link only that link's, and only the team
 * resolves; a person who may only see the page deletes only their own; one store's comment is never reached through another's.
 */

let fx: Fixture;
let other: Fixture;
let page: string;
const run = Date.now().toString(36);

beforeAll(async () => {
  fx = await makeStore("comments");
  other = await makeStore("comments-other");
  const { account } = await ownerOf(fx);
  const saved = await savePage(account, fx.storeId, null, { ...newPageContent(), title: "Draft", slug: `review-${run}` }, { publish: false, type: "page" });
  if (!saved.ok) throw new Error(saved.problems.join(" "));
  page = saved.id;
}, 120_000);

afterAll(async () => {
  await closeDb();
});

describe("a page's comments", () => {
  it("keep the team's and a client's apart, each seeing what is theirs", async () => {
    const { account } = await ownerOf(fx);
    const team = await addPageComment(fx.storeId, page, { account }, { blockId: "hero", body: "Bigger picture here." });
    expect(team).toMatchObject({ ok: true, comment: { blockId: "hero", client: false, mine: true } });

    const made = await makePreviewLink(account, fx.storeId, { page, type: "page" }, 7);
    if (!made.ok) throw new Error(made.problem);
    const open = await previewLinkOf(made.token);
    if (!open || open.kind !== "page") throw new Error("The link opens nothing.");
    const client = await addPageComment(fx.storeId, page, { link: open.linkId, name: "Kari" }, { blockId: null, body: "Love the colours." });
    expect(client).toMatchObject({ ok: true, comment: { by: "Kari", client: true } });

    const all = await listPageComments(fx.storeId, page, { account: account.id });
    expect(all.map((c) => [c.body, c.client, c.mine])).toEqual([
      ["Bigger picture here.", false, true],
      ["Love the colours.", true, false],
    ]);
    const theirs = await listPageComments(fx.storeId, page, { link: open.linkId });
    expect(theirs.map((c) => c.body)).toEqual(["Love the colours."]);
    // Another store's view of the same page finds nothing.
    expect(await listPageComments(other.storeId, page, { account: account.id })).toEqual([]);
  });

  it("are resolved and reopened by the team that may change the page, in its own store only", async () => {
    const { account } = await ownerOf(fx);
    const [first] = await listPageComments(fx.storeId, page, { account: account.id });
    const access = { account, owner: fx.storeId, write: true };
    const at = await resolvePageComment(access, page, first.id, true);
    expect(typeof at).toBe("string");
    expect(await resolvePageComment({ ...access, write: false }, page, first.id, false)).toBe(false);
    expect(await resolvePageComment({ ...access, owner: other.storeId }, page, first.id, false)).toBe(false);
    expect(await resolvePageComment(access, page, first.id, false)).toBeNull();
  });

  it("are deleted by their writer, or by anyone who may change the page", async () => {
    const { account } = await ownerOf(fx);
    const [, clientComment] = await listPageComments(fx.storeId, page, { account: account.id });
    const reader = { account, owner: fx.storeId, write: false };
    expect(await deletePageComment(reader, page, clientComment.id)).toBe(false);
    expect(await deletePageComment({ ...reader, write: true, owner: other.storeId }, page, clientComment.id)).toBe(false);
    expect(await deletePageComment({ ...reader, write: true }, page, clientComment.id)).toBe(true);
    const own = await addPageComment(fx.storeId, page, { account }, { blockId: null, body: "Mine to take back." });
    if (!own.ok) throw new Error(own.problem);
    expect(await deletePageComment(reader, page, own.comment.id)).toBe(true);
  });
});
