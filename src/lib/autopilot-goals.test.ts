import { describe, expect, it } from "vitest";

import {
  aimsAtSignups,
  GOAL_TARGETS,
  goalMet,
  goalTargetInput,
  HELD_GOAL_TARGETS,
  suggestedSignupPercent,
  targetFromInput,
  targetProgress,
  TOOL_GOAL_TARGETS,
  type GoalFigures,
} from "./autopilot-goals";
import { parsePrice } from "./product-input";

/** The autopilot's goals (D309, `docs/ai-autopilot.md` 7.1): targets typed by the model, and progress worked out in code. */

const figures = (over: Partial<GoalFigures> = {}): GoalFigures => ({
  revenue30d: 4_250_000,
  currency: "NOK",
  orders30d: 87,
  conversion30d: 1.5,
  openedOn: "2026-09-01",
  today: "2026-10-25",
  products: 12,
  pages: 4,
  stores: null,
  contribution30d: 850_000,
  margin30d: 20,
  since: { "2026-10-01": { revenue: 3_000_000, contribution: 600_000 } },
  signupRate30d: null,
  leadRate30d: null,
  missing: {},
  ...over,
});

describe("targetFromInput", () => {
  it("reads an amount in the main currency's major units into minor units", () => {
    expect(targetFromInput({ kind: "revenue_30d", amount: "50 000" }, "store", "NOK", parsePrice)).toEqual({ ok: true, target: { kind: "revenue_30d", amount_minor: 5_000_000, currency: "NOK" } });
    expect(targetFromInput({ kind: "revenue_30d", amount: "lots" }, "store", "NOK", parsePrice)).toMatchObject({ ok: false });
  });

  it("refuses a target the scope cannot measure, or one missing its number", () => {
    expect(targetFromInput({ kind: "stores", count: 10 }, "store", "NOK", parsePrice)).toMatchObject({ ok: false });
    expect(targetFromInput({ kind: "revenue_30d", amount: "1" }, "platform", null, parsePrice)).toMatchObject({ ok: false });
    expect(targetFromInput({ kind: "orders_30d" }, "store", "NOK", parsePrice)).toMatchObject({ ok: false, problem: "orders_30d needs a count." });
    expect(targetFromInput({ kind: "pages", count: 5 }, "platform", null, parsePrice)).toEqual({ ok: true, target: { kind: "pages", count: 5 } });
  });
});

describe("targetProgress", () => {
  it("compares the store's own figures with the target", () => {
    expect(targetProgress({ kind: "revenue_30d", amount_minor: 5_000_000, currency: "NOK" }, figures(), "en-GB")).toMatchObject({ met: false });
    expect(targetProgress({ kind: "orders_30d", count: 80 }, figures())).toMatchObject({ met: true, now: "87" });
    expect(targetProgress({ kind: "products", count: 12 }, figures())).toMatchObject({ met: true });
    expect(targetProgress({ kind: "open_by", date: "2026-10-01" }, figures())).toMatchObject({ met: true, now: "Open since 2026-09-01" });
    expect(targetProgress({ kind: "open_by", date: "2026-10-01" }, figures({ openedOn: null }))).toMatchObject({ met: false, now: "Not open, and the date has passed" });
  });

  it("says not measured, never zero and never met, when a figure cannot be known", () => {
    const off = targetProgress({ kind: "conversion_30d", percent: 2 }, figures({ conversion30d: null, missing: { conversion_30d: "Visit counting is off." } }));
    expect(off).toEqual({ kind: "conversion_30d", target: "2 % of visits order", now: "not measured", met: null, missing: "Visit counting is off." });
    const otherCurrency = targetProgress({ kind: "revenue_30d", amount_minor: 100, currency: "EUR" }, figures());
    expect(otherCurrency).toMatchObject({ met: null, missing: expect.stringContaining("EUR") });
  });

  it("calls a goal met only when it has targets and every one is met", () => {
    expect(goalMet([])).toBe(false);
    expect(goalMet([{ kind: "pages", target: "", now: "", met: true }, { kind: "products", target: "", now: "", met: null }])).toBe(false);
    expect(goalMet([{ kind: "pages", target: "", now: "", met: true }])).toBe(true);
  });
});

describe("profit targets (docs/100-day-challenge.md E2)", () => {
  it("reads contribution, margin and totals since a first day from what the model types", () => {
    expect(targetFromInput({ kind: "contribution_30d", amount: "8 000" }, "store", "NOK", parsePrice)).toEqual({ ok: true, target: { kind: "contribution_30d", amount_minor: 800_000, currency: "NOK" } });
    expect(targetFromInput({ kind: "margin_30d", percent: 18 }, "store", "NOK", parsePrice)).toEqual({ ok: true, target: { kind: "margin_30d", percent: 18 } });
    expect(targetFromInput({ kind: "revenue_since", amount: "30000", since: "2026-10-01" }, "store", "NOK", parsePrice)).toEqual({
      ok: true,
      target: { kind: "revenue_since", amount_minor: 3_000_000, currency: "NOK", since: "2026-10-01" },
    });
    expect(targetFromInput({ kind: "contribution_since", amount: "30000" }, "store", "NOK", parsePrice)).toMatchObject({ ok: false, problem: expect.stringContaining("first day") });
    expect(targetFromInput({ kind: "margin_30d", percent: 18 }, "platform", null, parsePrice)).toMatchObject({ ok: false });
  });

  it("measures them from the figures, and never meets one it cannot know", () => {
    expect(targetProgress({ kind: "contribution_30d", amount_minor: 800_000, currency: "NOK" }, figures())).toMatchObject({ met: true });
    expect(targetProgress({ kind: "margin_30d", percent: 25 }, figures())).toMatchObject({ met: false, now: "20 %" });
    expect(targetProgress({ kind: "contribution_since", amount_minor: 500_000, currency: "NOK", since: "2026-10-01" }, figures())).toMatchObject({ met: true });
    expect(targetProgress({ kind: "revenue_since", amount_minor: 5_000_000, currency: "NOK", since: "2026-10-01" }, figures())).toMatchObject({ met: false });
    // A first day still to come counts nothing yet.
    expect(targetProgress({ kind: "revenue_since", amount_minor: 1, currency: "NOK", since: "2027-01-04" }, figures())).toMatchObject({ met: null, now: "Counting starts on 2027-01-04" });
    const unknown = figures({ contribution30d: null, margin30d: null, since: { "2026-10-01": { revenue: 3_000_000, contribution: null, missing: "Too few costs." } }, missing: { contribution_30d: "Too few costs." } });
    expect(targetProgress({ kind: "contribution_30d", amount_minor: 1, currency: "NOK" }, unknown)).toMatchObject({ met: null, now: "not measured", missing: "Too few costs." });
    expect(targetProgress({ kind: "contribution_since", amount_minor: 1, currency: "NOK", since: "2026-10-01" }, unknown)).toMatchObject({ met: null, missing: "Too few costs." });
    expect(targetProgress({ kind: "contribution_30d", amount_minor: 1, currency: "EUR" }, figures())).toMatchObject({ met: null });
  });
});

describe("Kaizena Flow's sign-ups per visit (ecosystem plan E5.3, D757)", () => {
  it("is a goal of Kaizena Flow's own and its own store's, never another store's", () => {
    expect(aimsAtSignups("platform")).toBe(true);
    expect(aimsAtSignups("house")).toBe(true);
    expect(aimsAtSignups("store")).toBe(false);
    expect(targetFromInput({ kind: "signup_rate_30d", percent: 2.5 }, "platform", null, parsePrice)).toEqual({ ok: true, target: { kind: "signup_rate_30d", percent: 2.5 } });
    expect(targetFromInput({ kind: "signup_rate_30d", percent: 2.5 }, "house", "NOK", parsePrice)).toEqual({ ok: true, target: { kind: "signup_rate_30d", percent: 2.5 } });
    expect(targetFromInput({ kind: "signup_rate_30d", percent: 2.5 }, "store", "NOK", parsePrice)).toEqual({ ok: false, problem: "Only Kaizena Flow and its own store count sign-ups to Kaizena Flow." });
    expect(targetFromInput({ kind: "signup_rate_30d" }, "platform", null, parsePrice)).toMatchObject({ ok: false, problem: "signup_rate_30d needs a percent." });
    // Its own store keeps every target a store has.
    expect(targetFromInput({ kind: "pages", count: 5 }, "house", "NOK", parsePrice)).toMatchObject({ ok: true });
  });

  it("says what it is in words, measured from the share of visits that signed up", () => {
    expect(targetProgress({ kind: "signup_rate_30d", percent: 2 }, figures({ signupRate30d: 2.345 }))).toEqual({
      kind: "signup_rate_30d",
      target: "2 % of visits sign up to Kaizena Flow",
      now: "2.35 %",
      met: true,
    });
    expect(targetProgress({ kind: "signup_rate_30d", percent: 3 }, figures({ signupRate30d: 2.3 }))).toMatchObject({ met: false });
    const off = targetProgress({ kind: "signup_rate_30d", percent: 3 }, figures({ missing: { signup_rate_30d: "Kaizena Flow's store does not count visits." } }));
    expect(off).toMatchObject({ met: null, now: "not measured", missing: "Kaizena Flow's store does not count visits." });
  });

  it("offers the AI manager's set_goal every target once the agents' eval is recorded with it", () => {
    expect(TOOL_GOAL_TARGETS).toEqual(GOAL_TARGETS.filter((k) => !(HELD_GOAL_TARGETS as readonly string[]).includes(k)));
    // A store's enquiries per visit (D1032) joined after the eval was recorded with it (run 21d00cc4): nothing is held.
    expect(HELD_GOAL_TARGETS).toEqual([]);
    expect(goalTargetInput.safeParse({ kind: "lead_rate_30d", percent: 2 }).success).toBe(true);
    expect(goalTargetInput.safeParse({ kind: "signup_rate_30d", percent: 2 }).success).toBe(true);
    expect(goalTargetInput.safeParse({ kind: "conversion_30d", percent: 2 }).success).toBe(true);
  });

  it("offers a fifth more than today's share to aim for, rounded up to a tenth", () => {
    expect(suggestedSignupPercent(2.5)).toBe(3);
    expect(suggestedSignupPercent(0.83)).toBe(1);
    expect(suggestedSignupPercent(1.26)).toBe(1.6);
    expect(suggestedSignupPercent(0.004)).toBe(0.1);
    expect(suggestedSignupPercent(null)).toBe(1);
    expect(suggestedSignupPercent(0)).toBe(1);
    expect(suggestedSignupPercent(95)).toBe(100);
  });
});

describe("a store's enquiries and sign-ups per visit (D1032)", () => {
  it("is every store's target, measured from the share of visits that sent a form or signed up", () => {
    expect(targetFromInput({ kind: "lead_rate_30d", percent: 3 }, "store", "NOK", parsePrice)).toEqual({ ok: true, target: { kind: "lead_rate_30d", percent: 3 } });
    expect(targetFromInput({ kind: "lead_rate_30d" }, "store", "NOK", parsePrice)).toMatchObject({ ok: false, problem: "lead_rate_30d needs a percent." });
    expect(targetProgress({ kind: "lead_rate_30d", percent: 3 }, figures({ leadRate30d: 3.456 }))).toEqual({
      kind: "lead_rate_30d",
      target: "3 % of visits send a form or sign up",
      now: "3.46 %",
      met: true,
    });
    const off = targetProgress({ kind: "lead_rate_30d", percent: 3 }, figures({ missing: { lead_rate_30d: "Visit counting is off." } }));
    expect(off).toMatchObject({ met: null, now: "not measured", missing: "Visit counting is off." });
  });
});
