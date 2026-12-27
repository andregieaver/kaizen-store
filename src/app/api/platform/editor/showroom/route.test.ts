import { afterEach, describe, expect, it, vi } from "vitest";

import type { ShowroomHanging } from "@/lib/showroom-choices";

// What the server module answers is each test's to set; the route's own checks are the real ones.
const asked = vi.hoisted(() => ({
  read: null as unknown,
  saved: null as unknown,
  reads: [] as unknown[],
  saves: [] as unknown[],
  langs: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("@/server/page-showroom-edit", () => ({
  readShowroomLook: async (input: unknown) => {
    asked.reads.push(input);
    return asked.read;
  },
  saveShowroomLook: async (input: unknown) => {
    asked.saves.push(input);
    return asked.saved;
  },
}));
vi.mock("@/server/showroom-words", async () => {
  const { showroomSettingsEn } = await import("@/lib/admin-messages/showroom-settings.en");
  const { showroomSettingsNb } = await import("@/lib/admin-messages/showroom-settings.nb");
  return {
    showroomSettingsWords: async (lang: string) => {
      asked.langs.push(lang);
      return lang === "nb" ? showroomSettingsNb : showroomSettingsEn;
    },
  };
});

const route = await import("./route");

/**
 * The route behind *Customise* inside a showroom's room on the live site (D1067): what it lets through to the server module, and what
 * it answers. Who may is the module's (`page-showroom-edit.int.test.ts`); here, that a request from another site, a place that is not
 * one and a look that is no look never reach it, and that the panel's words go only to someone who may change the page.
 */

const HOST = "min-butikk.kaizenstore.test";
const PAGE = "33333333-3333-4333-8333-333333333333";
const REV = "0123456789abcdef";
const own = { host: HOST, origin: `https://${HOST}`, "sec-fetch-site": "same-origin" };
const get = (query: string, headers: Record<string, string> = own) => route.GET(new Request(`https://${HOST}/api/platform/editor/showroom?${query}`, { headers }));
const post = (body: unknown, headers: Record<string, string> = own) =>
  route.POST(new Request(`https://${HOST}/api/platform/editor/showroom`, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) }));

afterEach(() => {
  asked.read = null;
  asked.saved = null;
  asked.reads = [];
  asked.saves = [];
  asked.langs = [];
});

describe("reading a showroom's look for the person who may change it", () => {
  it("answers the look, its fingerprint and the panel's words in the person's admin language, never who they are", async () => {
    asked.read = { ok: true, look: { walls: "ink" }, rev: REV, made: { w1: { on: "canvas" } }, account: { id: "a1", email: "owner@example.com", adminLocale: "nb-NO" } };
    const response = await get(`store=min-butikk&page=${PAGE}&block=showroom-1&market=no`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json();
    expect(body).toMatchObject({ ok: true, look: { walls: "ink" }, rev: REV, made: { w1: { on: "canvas" } }, words: { lang: "nb", customise: "Tilpass", live: { save: "Lagre" } } });
    expect(JSON.stringify(body)).not.toContain("owner@example.com");
    expect(body).not.toHaveProperty("account");
    // The words of selling and of the builder's own fields stay in the admin.
    expect(body.words).not.toHaveProperty("auction");
    expect(body.words).not.toHaveProperty("intro");
    expect(asked.reads).toEqual([{ store: "min-butikk", page: PAGE, block: "showroom-1", market: "no" }]);
    expect(asked.langs).toEqual(["nb"]);
  });

  it("asks for Kaizena Flow's own page with no store, and answers in English to someone with no language set", async () => {
    asked.read = { ok: true, look: {}, rev: REV, account: { id: "a1" } };
    const body = await (await get(`page=${PAGE}&block=showroom-1`)).json();
    expect(asked.reads).toEqual([{ store: null, page: PAGE, block: "showroom-1" }]);
    expect(body.words).toMatchObject({ lang: "en", customise: "Customise" });
  });

  it("tells someone who may not change the page that, and nothing more: no words, so no button", async () => {
    asked.read = { ok: false, status: 403, code: "forbidden", message: "You cannot edit this page." };
    const response = await get(`store=min-butikk&page=${PAGE}&block=showroom-1`);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, status: 403, code: "forbidden", message: "You cannot edit this page." });
    expect(asked.langs).toEqual([]);
  });

  it("says why not to someone who may change the page, with the words to say it in", async () => {
    asked.read = { ok: false, status: 409, code: "running_test", message: 'This page is in the running A/B test "Room test".', account: { id: "a1", adminLocale: "en" } };
    const response = await get(`store=min-butikk&page=${PAGE}&block=showroom-1`);
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, code: "running_test", words: { customise: "Customise", live: { close: "Close" } } });
    expect(body).not.toHaveProperty("account");
  });

  it("refuses another site's request, and a place that is not one, before anything is looked up", async () => {
    asked.read = { ok: true, look: {}, rev: REV, account: { id: "a1" } };
    expect((await get(`store=min-butikk&page=${PAGE}&block=showroom-1`, { host: HOST, origin: "https://evil.example" })).status).toBe(403);
    expect((await get(`store=min-butikk&page=${PAGE}&block=showroom-1`, { host: HOST, "sec-fetch-site": "cross-site" })).status).toBe(403);
    for (const query of [`store=min-butikk&block=showroom-1`, `store=min-butikk&page=not-a-page&block=showroom-1`, `store=Min%20Butikk&page=${PAGE}&block=showroom-1`, `store=min-butikk&page=${PAGE}`, `store=min-butikk&page=${PAGE}&block=a%20b`]) {
      const response = await get(query);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ ok: false, code: "invalid" });
    }
    expect(asked.reads).toEqual([]);
  });
});

describe("saving the look that was chosen", () => {
  const body = { store: "min-butikk", page: PAGE, block: "showroom-1", rev: REV, look: { mood: "evening", wallShine: 0.4, lens: false } };

  it("hands the look to the server module as it came, and answers what was kept", async () => {
    asked.saved = { ok: true, draftKept: true, look: { mood: "evening" }, rev: "fedcba9876543210" };
    const response = await post(body);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual(asked.saved);
    expect(asked.saves).toEqual([body]);
  });

  it("hands on a hanging with all that it holds, or the works nobody gave a size shrink as they are saved", async () => {
    asked.saved = { ok: true, draftKept: true, look: {}, rev: REV };
    // Every key there is (`ShowroomHanging`), so one more has to be added here, and then to the route.
    const hang: Required<ShowroomHanging> = {
      width: 650,
      side: 110,
      works: { [PAGE]: { at: { room: 1, wall: "north", x: -120.5, y: 150 }, scale: 1.25 }, "44444444-4444-4444-8444-444444444444": { scale: 0.5 } },
    };
    expect((await post({ ...body, hang })).status).toBe(200);
    expect((await post({ ...body, hang: null })).status).toBe(200);
    expect(asked.saves).toEqual([{ ...body, hang }, { ...body, hang: null }]);
  });

  it("answers a refusal with its own status and words", async () => {
    asked.saved = { ok: false, status: 409, code: "conflict", message: "This showroom was changed by someone else while you were changing it." };
    const response = await post({ ...body, store: null });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ ok: false, code: "conflict" });
    expect(asked.saves).toEqual([{ ...body, store: null }]);
  });

  it("refuses another site's request, and whatever is not a look read at a fingerprint, before anything is saved", async () => {
    asked.saved = { ok: true, draftKept: false, look: {}, rev: REV };
    expect((await post(body, { host: HOST, origin: "https://evil.example" })).status).toBe(403);
    const wrong: unknown[] = [
      "not json",
      { ...body, rev: "short" },
      { ...body, rev: undefined },
      { ...body, look: "ink" },
      { ...body, look: undefined },
      { ...body, look: { walls: { nested: true } } },
      { ...body, look: { walls: ["ink"] } },
      { ...body, look: { walls: "x".repeat(41) } },
      { ...body, page: "nope" },
      { ...body, block: "a b" },
      { ...body, look: { note: "x".repeat(4000) } },
    ];
    for (const one of wrong) {
      const response = await post(one);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ ok: false, code: "invalid" });
    }
    expect(asked.saves).toEqual([]);
  });
});
