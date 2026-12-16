import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb } from "@/db/client";
import { TV_LINKS_MAX, tvLinkOf } from "@/lib/tv-board";

import { auditRows, makeStore } from "./trust-fixtures";

vi.mock("server-only", () => ({}));

const tv = await import("./tv-screens");

/**
 * A link to the TV board (D1020) on Postgres: made connected, its token the whole access, read by that token and never by a TV's cookie, nor
 * a TV by a token; named `Link n` apart from the TVs, at most `TV_LINKS_MAX` an owner, and turned off only by its own owner.
 */

type Owner = Parameters<typeof tv.makeLink>[0];
let store: Awaited<ReturnType<typeof makeStore>>;
let owner: Owner;
const ownerOf = (s: Awaited<ReturnType<typeof makeStore>>): Owner => ({ kind: "store", storeId: s.id, accountId: s.account.id });

beforeAll(async () => {
  store = await makeStore("tv-links");
  owner = ownerOf(store);
});

afterAll(async () => {
  await closeDb();
});

describe("a link to the board (D1020)", () => {
  it("opens its store's board by its token, and no cookie opens it, nor a token a TV", async () => {
    const made = await tv.makeLink(owner, { theme: "stadium", lang: "nb", name: "" }, "Link");
    expect(made).toMatchObject({ ok: true, name: "Link 1" });
    if (!made.ok) return;
    const listed = (await tv.listScreens(store.id)).find((s) => s.id === made.id)!;
    expect(listed).toMatchObject({ name: "Link 1", theme: "stadium", lang: "nb", lastSeenAt: null });
    const token = listed.link!;
    expect(tvLinkOf(`#${token}`)).toBe(token);

    expect(await tv.screenOf({ kind: "link", value: token })).toMatchObject({ id: made.id, storeId: store.id, platform: false, theme: "stadium", lang: "nb" });
    expect((await tv.listScreens(store.id)).find((s) => s.id === made.id)?.lastSeenAt).not.toBeNull();
    // The token as a TV's cookie opens nothing; a waiting TV's secret opens no link, only its own row.
    expect(await tv.screenOf({ kind: "tv", value: token })).toBeNull();
    const waiting = (await tv.startScreen(undefined))!;
    expect(await tv.screenOf({ kind: "link", value: waiting.secret })).toBeNull();
    expect(await tv.screenOf({ kind: "tv", value: waiting.secret })).toMatchObject({ storeId: null, platform: false });
    expect(await auditRows(store.id, "analytics.tv_linked")).toHaveLength(1);

    // Another store's owner cannot turn it off; its own can, and the token opens nothing after.
    const other = await makeStore("tv-links-other");
    expect(await tv.disconnectScreen(ownerOf(other), made.id)).toBeNull();
    expect(await tv.disconnectScreen(owner, made.id)).toEqual({ name: "Link 1", link: true });
    expect(await tv.screenOf({ kind: "link", value: token })).toBeNull();
  });

  it("names a link apart from the TVs, keeps a name typed, and holds an owner to TV_LINKS_MAX", async () => {
    const shop = await makeStore("tv-links-max");
    const mine = ownerOf(shop);
    expect(await tv.makeLink(mine, { theme: "nope", lang: "xx", name: "  Lobby  " }, "Link")).toMatchObject({ ok: true, name: "Lobby" });
    for (let n = 2; n <= TV_LINKS_MAX; n++) {
      expect(await tv.makeLink(mine, { theme: "ink", lang: "en", name: "" }, "Lenke")).toMatchObject({ ok: true, name: `Lenke ${n}` });
    }
    expect(await tv.makeLink(mine, { theme: "ink", lang: "en", name: "" }, "Link")).toEqual({ ok: false, problem: "many" });
    const links = (await tv.listScreens(shop.id)).filter((s) => s.link !== null);
    expect(links).toHaveLength(TV_LINKS_MAX);
    // An unknown look and language are the defaults.
    expect(links[0]).toMatchObject({ name: "Lobby", theme: "ink", lang: "en" });
  });
});
