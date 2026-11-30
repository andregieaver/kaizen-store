import { describe, expect, it } from "vitest";

import { accessOf, appAddressOf, appOrigin, appPathsOf } from "./access";
import { handoffOpensProduct, handoffParts, handoffPath, handoffSignature, handoffValid } from "./access-handoff";

/** Access in a store's own app (D922): the rules that need no database. */
describe("a subscription's access", () => {
  const end = "2026-12-29T10:00:00.000Z";

  it("is given while the subscription is active, until the period's end, and renews", () => {
    expect(accessOf({ status: "active", cancelAtPeriodEnd: false, cancelAt: null, currentPeriodEnd: end })).toEqual({ active: true, state: "active", until: end, renews: true });
  });

  it("is kept until the period's end when a cancellation waits, and does not renew", () => {
    expect(accessOf({ status: "active", cancelAtPeriodEnd: true, cancelAt: null, currentPeriodEnd: end })).toEqual({ active: true, state: "ending", until: end, renews: false });
    expect(accessOf({ status: "active", cancelAtPeriodEnd: false, cancelAt: "2027-03-01T00:00:00Z", currentPeriodEnd: end }).until).toBe("2027-03-01T00:00:00.000Z");
  });

  it("is taken away by a failed payment, a pause or an end, and never given before the first payment", () => {
    const facts = { cancelAtPeriodEnd: false, cancelAt: null, currentPeriodEnd: end };
    expect(accessOf({ status: "past_due", ...facts })).toEqual({ active: false, state: "payment_due", until: null, renews: false });
    expect(accessOf({ status: "paused", ...facts }).state).toBe("paused");
    expect(accessOf({ status: "cancelled", ...facts }).state).toBe("ended");
    expect(accessOf({ status: "expired", ...facts }).state).toBe("ended");
    expect(accessOf({ status: "pending", ...facts })).toEqual({ active: false, state: "pending", until: null, renews: false });
  });
});

describe("the signed hand-off", () => {
  const secret = "whsec_test";
  const app = "7d1f3c2e-0000-4000-8000-000000000001";
  const now = 1_800_000_000;
  const signed = (ref: string, ts: number) => ({ app, ref, ts: String(ts), sig: handoffSignature(secret, app, ref, ts) });

  it("is the app's when signed with its secret and made within ten minutes", () => {
    const parts = handoffParts(signed("user-42", now - 30))!;
    expect(handoffValid(parts, secret, now)).toBe(true);
  });

  it("is refused with another secret, another reference, or once it has run out", () => {
    expect(handoffValid(handoffParts(signed("user-42", now))!, "whsec_other", now)).toBe(false);
    expect(handoffValid({ ...handoffParts(signed("user-42", now))!, ref: "user-43" }, secret, now)).toBe(false);
    expect(handoffValid(handoffParts(signed("user-42", now - 601))!, secret, now)).toBe(false);
    expect(handoffValid(handoffParts(signed("user-42", now + 120))!, secret, now)).toBe(false);
  });

  it("has every part, of the right shape", () => {
    expect(handoffParts({ app, ref: null, ts: "1", sig: "a".repeat(64) })).toBeNull();
    expect(handoffParts({ app: "not-an-id", ref: "u", ts: "1", sig: "a".repeat(64) })).toBeNull();
    expect(handoffParts({ app, ref: "has space", ts: "1", sig: "a".repeat(64) })).toBeNull();
    expect(handoffParts({ app, ref: "u", ts: "soon", sig: "a".repeat(64) })).toBeNull();
    expect(handoffParts({ app, ref: "u", ts: "1", sig: "short" })).toBeNull();
  });

  it("opens a product's page even for someone with a plan, and the plan's page for anything else", () => {
    expect(handoffOpensProduct("/p/ai-credits")).toBe(true);
    expect(handoffOpensProduct("/p/ai-credits?variant=1")).toBe(true);
    expect(handoffOpensProduct("/plans")).toBe(false);
    expect(handoffOpensProduct("/p/")).toBe(false);
    expect(handoffOpensProduct("/")).toBe(false);
  });

  it("sends the shopper to a path of the store only", () => {
    expect(handoffPath("/plans")).toBe("/plans");
    expect(handoffPath("//evil.example")).toBe("/");
    expect(handoffPath("https://evil.example")).toBe("/");
    expect(handoffPath(null)).toBe("/");
  });
});

describe("the app's address and its paths", () => {
  it("is an https origin", () => {
    expect(appOrigin("https://App.KaizenaLife.com/app/today")).toBe("https://app.kaizenalife.com");
    expect(appOrigin("http://app.kaizenalife.com")).toBeNull();
    expect(appOrigin("https://10.0.0.1")).toBeNull();
    expect(appOrigin("https://localhost")).toBeNull();
  });

  it("keeps paths of its own, never the front page or the store's own machinery", () => {
    expect(appPathsOf("/app, /sign-in\n/auth/")).toEqual(["/app", "/sign-in", "/auth"]);
    expect(appPathsOf("")).toEqual([]);
    expect(appPathsOf("/")).toBeNull();
    expect(appPathsOf("/api/x")).toBeNull();
    expect(appPathsOf("app")).toBeNull();
  });

  it("sends a request under one of them to the app, with its path and query", () => {
    const apps = [{ origin: "https://app.kaizenalife.com", paths: ["/app", "/sign-in"] }];
    expect(appAddressOf(apps, "/app/today", "?x=1")).toBe("https://app.kaizenalife.com/app/today?x=1");
    expect(appAddressOf(apps, "/sign-in")).toBe("https://app.kaizenalife.com/sign-in");
    expect(appAddressOf(apps, "/apples")).toBeNull();
    expect(appAddressOf(apps, "/plans")).toBeNull();
  });
});
