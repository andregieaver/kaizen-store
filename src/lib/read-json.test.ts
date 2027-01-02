import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { readJson } from "./read-json";

const post = (body: BodyInit | null) => new Request("https://shop.example/api", { method: "POST", body, duplex: "half" } as RequestInit);

describe("readJson", () => {
  it("reads JSON of up to the limit, counted in characters", async () => {
    const text = JSON.stringify("æøå€");
    expect(await readJson(post(text), text.length)).toEqual({ ok: true, value: "æøå€" });
    expect(await readJson(post(text), text.length - 1)).toEqual({ ok: false, status: 413 });
  });

  it("counts the limit in bytes for a route that asks for it", async () => {
    const text = JSON.stringify("æøå€");
    const bytes = new TextEncoder().encode(text).length;
    expect(await readJson(post(text), bytes, "bytes")).toEqual({ ok: true, value: "æøå€" });
    expect(await readJson(post(text), bytes - 1, "bytes")).toEqual({ ok: false, status: 413 });
  });

  it("joins a letter split between two chunks", async () => {
    const bytes = new TextEncoder().encode('"€"');
    const chunks = [bytes.slice(0, 2), bytes.slice(2)];
    const body = new ReadableStream<Uint8Array>({
      pull: (c) => {
        const next = chunks.shift();
        if (next) c.enqueue(next);
        else c.close();
      },
    });
    expect(await readJson(post(body), 100)).toEqual({ ok: true, value: "€" });
  });

  it("refuses no body, an empty one and what is not JSON", async () => {
    for (const body of [null, "", "{", "hello"]) expect(await readJson(post(body), 100)).toEqual({ ok: false, status: 400 });
  });

  it("answers 400 when the body breaks off", async () => {
    const body = new ReadableStream<Uint8Array>({ pull: (c) => c.error(new Error("gone")) });
    expect(await readJson(post(body), 100)).toEqual({ ok: false, status: 400 });
  });

  it("stops reading a body past the limit", async () => {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull: (c) => {
        sent += 1;
        if (sent > 1000) c.close();
        else c.enqueue(new Uint8Array(100).fill(32));
      },
    });
    expect(await readJson(post(body), 500)).toEqual({ ok: false, status: 413 });
    expect(sent).toBeLessThan(20);
  });

  it("is how the shopper's forms, the recommendations, the beacons, consent, the docs', the live editor's, the assistants', the cart APIs', the supplier's, the incident log's, the A/B tests', the chat's and the AI manager's routes read a body", () => {
    const forms = ["blog/comments", "forms", "product-question", "quotes", "stock-requests", "recommendations", "recommendations/events", "docs/feedback", "docs/guide"];
    const beacons = ["visit", "visit/touch", "visit/error", "visit/speed", "visit/speed/own", "signals/heat", "signals/forget", "admin-use/heat", "shop/viewed"];
    const editor = ["page-comments", "page-comments/review", "platform/editor/css", "platform/editor/showroom", "platform/editor/text"];
    const storefront = ["cart", "carts", "carts/[cart]/lines", "carts/[cart]/lines/[variant]", "checkout"].map((path) => `storefront/v1/[store]/${path}`);
    const apis = [...storefront, "mcp", "ucp/[store]/mcp", "wordpress/v1/stores/[slug]/cart/handoff", "wordpress/v1/stores/[slug]/cart/quote"];
    const routes = [...forms, ...beacons, ...editor, ...apis, "consent", "csp-report", "ads/signals", "docs/read", "docs/search/miss", "supply/v1/[...path]", "guide", "platform/v1/incidents/[[...path]]"];
    const shared = ["src/server/chat-body.ts", "src/server/assistant-route.ts", "src/server/ab-request.ts", "src/server/plugin-route.ts", "src/app/admin/(gated)/(owner)/account/kaizen-support/turn/route.ts"];
    const files = [...routes.map((route) => `src/app/api/${route}/route.ts`), ...shared];
    const byHand = files.filter((file) => /request\.(?:text|json)\(\)/.test(readFileSync(file, "utf8")));
    expect(byHand, "Read it with readJson() (src/lib/read-json.ts).").toEqual([]);
  });
});
