import { afterEach, expect, it, vi } from "vitest";

import { STOREFRONT_BODY_MAX } from "@/lib/storefront-api";

const made = vi.hoisted(() => ({ lines: [] as unknown[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/server/api-carts", () => ({
  makeApiCart: async (_caller: unknown, lines: unknown) => {
    made.lines.push(lines);
    return { key: "kfc_test" };
  },
  readApiCart: async () => ({ cart: "kfc_test" }),
}));
vi.mock("@/server/storefront-route", () => ({
  asStorefront: async (_request: Request, _store: string, handle: (caller: unknown) => Promise<Response>) => handle({}),
  sfJson: (body: unknown, status = 200) => Response.json(body, { status }),
  sfProblem: (status: number, code: string) => Response.json({ error: { code } }, { status }),
  sfOptions: () => new Response(null, { status: 204 }),
}));

const { POST } = await import("./route");
const send = (body?: string) => POST(new Request("https://shop.example/api", { method: "POST", body }), { params: Promise.resolve({ store: "shop" }) });

afterEach(() => {
  made.lines = [];
});

it("makes an empty cart when no body, or one that is not JSON, is sent, as it always has", async () => {
  for (const body of [undefined, "", "{", "null", "{}"]) expect((await send(body)).status).toBe(201);
  expect(made.lines).toEqual([[], [], [], [], []]);
});

it("refuses a body past the limit instead of making a cart without its lines", async () => {
  const answer = await send(JSON.stringify({ lines: [], note: "x".repeat(STOREFRONT_BODY_MAX) }));
  expect(answer.status).toBe(400);
  expect(await answer.json()).toEqual({ error: { code: "invalid_cart" } });
  expect(made.lines).toEqual([]);
});
