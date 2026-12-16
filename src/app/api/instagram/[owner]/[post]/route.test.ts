import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * The Instagram picture proxy (D560): what it answers for each thing Instagram's servers say. An address Instagram refuses (it expired
 * while the account could not be read again) is a gone picture, 404, not a 502 the error log counts as ours (incident 73123e68).
 */
vi.mock("server-only", () => ({}));
vi.mock("@/server/instagram", () => ({
  postMedia: async (_owner: string | null, post: string) => (post === "1" ? "https://scontent.cdninstagram.com/v/p.jpg?oe=6B1872A2" : null),
}));

import { GET } from "./route";

const call = (post = "1", search = "") =>
  GET(new Request(`https://shop.test/api/instagram/kaizen/${post}${search}`), { params: Promise.resolve({ owner: "kaizen", post }) } as never);
const upstream = (response: Response | Error) =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
    if (response instanceof Error) throw response;
    return response;
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the Instagram picture proxy", () => {
  it("passes a picture on with a day's cache", async () => {
    upstream(new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg", "content-length": "3" } }));
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toContain("max-age=86400");
  });

  it("answers 404 for a post the owner does not keep", async () => {
    expect((await call("2")).status).toBe(404);
  });

  it.each([403, 404, 410])("answers 404 for an address Instagram answers %i to (expired or gone), cached an hour", async (status) => {
    upstream(new Response("URL signature expired", { status, headers: { "content-type": "text/plain" } }));
    const res = await call();
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toContain("max-age=3600");
  });

  it("keeps 502 for Instagram failing or not answering", async () => {
    upstream(new Response("down", { status: 503 }));
    expect((await call()).status).toBe(502);
    vi.restoreAllMocks();
    upstream(new Error("timeout"));
    expect((await call()).status).toBe(502);
  });

  it("keeps 502 for something that is not a picture", async () => {
    upstream(new Response("<html>", { headers: { "content-type": "text/html" } }));
    expect((await call()).status).toBe(502);
  });
});
