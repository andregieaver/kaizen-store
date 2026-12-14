import { afterEach, describe, expect, it, vi } from "vitest";

import { isLiveTopic } from "@/lib/page-presence";

vi.mock("server-only", () => ({}));

const { liveChannel } = await import("./page-live");

const PAGE = "11111111-1111-4111-8111-111111111111";
const ME = { id: "22222222-2222-4222-8222-222222222222", name: "  Eva Owner " };
const DAY = new Date("2026-12-14T10:00:00Z");

describe("liveChannel", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("names a page's channel for the day, the same for every editor, and who this editor is", () => {
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", Buffer.alloc(32, 3).toString("base64"));
    const live = liveChannel("store-a", PAGE, ME, DAY);
    expect(live && isLiveTopic(live.topic)).toBe(true);
    expect(live?.me).toEqual({ id: ME.id, name: "Eva Owner" });
    expect(liveChannel("store-a", PAGE, { id: "other", name: null }, new Date("2026-12-14T23:59:00Z"))?.topic).toBe(live?.topic);
    expect(liveChannel("store-a", PAGE, { id: "other", name: "" }, DAY)?.me.name).toBeNull();
  });

  it("is another channel for another page, owner or day, and none without the key", () => {
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", Buffer.alloc(32, 3).toString("base64"));
    const topic = liveChannel("store-a", PAGE, ME, DAY)?.topic;
    expect(liveChannel("store-b", PAGE, ME, DAY)?.topic).not.toBe(topic);
    expect(liveChannel(null, PAGE, ME, DAY)?.topic).not.toBe(topic);
    expect(liveChannel("store-a", "33333333-3333-4333-8333-333333333333", ME, DAY)?.topic).not.toBe(topic);
    expect(liveChannel("store-a", PAGE, ME, new Date("2026-12-15T00:00:00Z"))?.topic).not.toBe(topic);
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", "");
    expect(liveChannel("store-a", PAGE, ME, DAY)).toBeNull();
  });
});
