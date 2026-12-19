import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  EXTENSION_IDS,
  extensionBanners,
  extensionChangesAt,
  extensionLife,
  extensionOn,
  extensionOfPath,
  signUpWantsStore,
  extensionState,
  readAllowances,
  readExtensionFacts,
  TAGGED_LIFE,
  TOPIC_EXTENSIONS,
  topicOffered,
  trialReminderDue,
  type ExtensionRow,
  type StateFacts,
} from "./extensions";
import { WEBHOOK_TOPICS } from "./webhook-topics";

/** An account's standing with one extension (D748, `docs/extensions.md` 4.1). */

const now = new Date("2027-03-01T12:00:00Z");
const days = (n: number) => new Date(now.getTime() + n * 86_400_000);
const launched = days(-100);
const facts = (over: Partial<StateFacts> = {}): StateFacts => ({ platform: false, launchedAt: launched, included: false, row: null, ...over });
const row = (over: Partial<ExtensionRow>): ExtensionRow => ({ source: "bought", trialEndsAt: null, graceEndsAt: null, endedAt: null, ...over });

describe("extensionState", () => {
  it("gives Kaizena Flow's own account every extension, launched or not", () => {
    expect(extensionState(facts({ platform: true }), now)).toEqual({ state: "platform", source: "platform" });
    expect(extensionState(facts({ platform: true, launchedAt: null }), now)).toEqual({ state: "platform", source: "platform" });
  });

  it("gives a complimentary account every extension, before any plan, trial or row of its own (D1046)", () => {
    expect(extensionState(facts({ complimentary: true }), now)).toEqual({ state: "active", source: "complimentary" });
    expect(extensionState(facts({ complimentary: true, launchedAt: null }), now)).toEqual({ state: "active", source: "complimentary" });
    const ended = row({ source: "trial", trialEndsAt: days(-30), graceEndsAt: days(-16) });
    expect(extensionState(facts({ complimentary: true, row: ended }), now)).toEqual({ state: "active", source: "complimentary" });
    const read = readExtensionFacts({ platform: false, complimentary: true, launchedAt: launched.toISOString(), included: [], rows: [] });
    expect(EXTENSION_IDS.every((id) => extensionOn(read, id, now))).toBe(true);
    expect(EXTENSION_IDS.map((id) => extensionChangesAt(read, id, now))).toEqual(EXTENSION_IDS.map(() => null));
  });

  it("gives every account every extension until extensions are sold", () => {
    expect(extensionState(facts({ launchedAt: null }), now)).toEqual({ state: "active", source: "legacy" });
    expect(extensionState(facts({ launchedAt: days(1) }), now)).toEqual({ state: "active", source: "legacy" });
  });

  it("follows the plan before the account's own row", () => {
    expect(extensionState(facts({ included: true, row: row({ source: "trial", trialEndsAt: days(-30) }) }), now)).toEqual({ state: "active", source: "plan" });
  });

  it("is absent without a plan's grant or a row", () => {
    expect(extensionState(facts(), now)).toEqual({ state: "absent", source: null });
  });

  it("runs a trial to its end, then the grace period, then read-only", () => {
    expect(extensionState(facts({ row: row({ source: "trial", trialEndsAt: days(3) }) }), now).state).toBe("trial");
    expect(extensionState(facts({ row: row({ source: "trial", trialEndsAt: days(-1), graceEndsAt: days(13) }) }), now).state).toBe("grace");
    expect(extensionState(facts({ row: row({ source: "trial", trialEndsAt: days(-15), graceEndsAt: days(-1) }) }), now).state).toBe("read_only");
    expect(extensionState(facts({ row: row({ source: "trial", trialEndsAt: days(-1) }) }), now).state).toBe("read_only");
  });

  it("keeps a bought extension or bundle active until it ends, then grace, then read-only", () => {
    expect(extensionState(facts({ row: row({ source: "bought" }) }), now)).toEqual({ state: "active", source: "bought" });
    expect(extensionState(facts({ row: row({ source: "bundle", endedAt: days(2) }) }), now)).toEqual({ state: "active", source: "bundle" });
    expect(extensionState(facts({ row: row({ source: "bought", endedAt: days(-1), graceEndsAt: days(13) }) }), now).state).toBe("grace");
    expect(extensionState(facts({ row: row({ source: "bought", endedAt: days(-20), graceEndsAt: days(-6) }) }), now).state).toBe("read_only");
  });
});

describe("readAllowances", () => {
  it("keeps known keys with whole numbers of zero or more", () => {
    expect(readAllowances({ contacts: 2500, emails_per_contact: 10, people: -1, ai_conversations: 1.5, other: 3 })).toEqual({ contacts: 2500, emails_per_contact: 10 });
    expect(readAllowances(null)).toEqual({});
    expect(readAllowances([1])).toEqual({});
  });
});

describe("TOPIC_EXTENSIONS", () => {
  it("names only real topics, and offers an extension's topics only while the account has it", () => {
    const ids = new Set<string>(WEBHOOK_TOPICS.map((t) => t.id));
    expect(Object.keys(TOPIC_EXTENSIONS).filter((id) => !ids.has(id))).toEqual([]);
    const without = { extensionFacts: { platform: false, launchedAt: "2026-01-01T00:00:00Z", included: ["work"], rows: [] } };
    expect(topicOffered(without, "deal.won", now)).toBe(false);
    expect(topicOffered(without, "work_invoice.paid", now)).toBe(true);
    expect(topicOffered(without, "order.created", now)).toBe(true);
    expect(topicOffered({ extensionFacts: null }, "deal.won", now)).toBe(true);
    // D902, D901 P29: activities and leads are offered with Deals, as deals are.
    for (const topic of ["activity.created", "activity.done", "lead.dismissed", "lead.deal_made"]) expect(topicOffered(without, topic, now)).toBe(false);
  });
});

describe("extensionOfPath", () => {
  it("finds the extension whose folder a store admin path is in", () => {
    expect(extensionOfPath("/deals/123")).toBe("deals");
    expect(extensionOfPath("settings/books")).toBe("work");
    expect(extensionOfPath("/settings/company")).toBeNull();
    expect(extensionOfPath("/support-settings")).toBeNull();
  });
});

describe("extensionBanners", () => {
  it("names an extension in its grace period, with its end, and one that is read-only", () => {
    const facts = {
      platform: false,
      launchedAt: launched,
      included: ["work" as const],
      rows: [
        { extensionId: "deals" as const, row: row({ source: "trial", trialEndsAt: days(-2), graceEndsAt: days(12) }) },
        { extensionId: "support_desk" as const, row: row({ source: "bought", endedAt: days(-30), graceEndsAt: days(-16) }) },
      ],
    };
    expect(extensionBanners(facts, now)).toEqual([
      { extension: "support_desk", state: "read_only", until: null },
      { extension: "deals", state: "grace", until: days(12).toISOString() },
    ]);
    expect(extensionBanners({ ...facts, launchedAt: null }, now)).toEqual([]);
  });
});

describe("extensionChangesAt", () => {
  const account = (
    rows: { extensionId: "ab_testing" | "support_desk"; row: ExtensionRow }[],
    over: { platform?: boolean; launchedAt?: Date | null; included?: ("ab_testing" | "support_desk")[] } = {},
  ) => ({
    platform: false,
    launchedAt: launched,
    included: [],
    rows,
    ...over,
  });

  it("is the first dated moment ahead for that extension, and when it comes the extension's state turns", () => {
    const trial = account([{ extensionId: "ab_testing", row: row({ source: "trial", trialEndsAt: days(3), graceEndsAt: days(17) }) }]);
    expect(extensionChangesAt(trial, "ab_testing", now)).toEqual(days(3));
    expect(extensionChangesAt(trial, "ab_testing", days(3))).toEqual(days(17));
    expect(extensionOn(trial, "ab_testing", days(17))).toBe(false);
    expect(extensionChangesAt(trial, "ab_testing", days(17))).toBeNull();
    const ending = account([{ extensionId: "support_desk", row: row({ endedAt: days(2), graceEndsAt: days(16) }) }]);
    expect(extensionChangesAt(ending, "support_desk", now)).toEqual(days(2));
    expect(extensionChangesAt(ending, "ab_testing", now)).toBeNull();
  });

  it("counts the launch while it is ahead, and nothing for Kaizena Flow's own account, a plan's extension or a paid one", () => {
    const trial = [{ extensionId: "ab_testing" as const, row: row({ source: "trial", trialEndsAt: days(3) }) }];
    // Before the launch every extension works, whatever its rows say: the launch is the one date ahead.
    expect(extensionChangesAt(account(trial, { launchedAt: days(5) }), "ab_testing", now)).toEqual(days(5));
    expect(extensionChangesAt(account(trial, { launchedAt: null }), "ab_testing", now)).toBeNull();
    expect(extensionChangesAt(account(trial, { included: ["ab_testing"] }), "ab_testing", now)).toBeNull();
    expect(extensionOn(account(trial, { included: ["ab_testing"] }), "ab_testing", days(30))).toBe(true);
    expect(extensionChangesAt(account([{ extensionId: "ab_testing", row: row({ source: "trial", trialEndsAt: days(3) }) }], { platform: true }), "ab_testing", now)).toBeNull();
    expect(extensionChangesAt(account([{ extensionId: "ab_testing", row: row({ source: "bought" }) }]), "ab_testing", now)).toBeNull();
  });
});

describe("extensionLife", () => {
  const facts = (trialEndsAt: Date) => ({
    platform: false,
    launchedAt: launched.toISOString(),
    included: [],
    rows: [{ extensionId: "ab_testing", source: "trial", trialEndsAt: trialEndsAt.toISOString(), endedAt: null, graceEndsAt: null }],
  });

  it("is the week while nothing dated is a week ahead, and otherwise ends with the change, a minute at least", () => {
    expect(extensionLife(facts(days(10)), "ab_testing", now)).toBeNull();
    expect(extensionLife(facts(days(3)), "ab_testing", now)).toEqual({ revalidate: 3 * 86_400, expire: TAGGED_LIFE.expire });
    expect(extensionLife(facts(new Date(now.getTime() + 5_000)), "ab_testing", now)?.revalidate).toBe(60);
    expect(extensionLife(facts(days(3)), "support_desk", now)).toBeNull();
    expect(extensionLife(null, "ab_testing", now)).toBeNull();
  });

  it("holds the tagged profile's numbers to next.config.ts", () => {
    const config = readFileSync(join(process.cwd(), "next.config.ts"), "utf8");
    expect(config).toContain(`tagged: { stale: 300, revalidate: ${TAGGED_LIFE.revalidate}, expire: ${TAGGED_LIFE.expire} }`);
  });
});

describe("trialReminderDue", () => {
  const started = days(-1);
  it("reminds a 60-day trial at 30, 14 and 3 days before its end, and a 14-day one at 3", () => {
    const long = days(59);
    expect(trialReminderDue(started, long, days(28))).toBeNull();
    expect(trialReminderDue(started, long, days(29))).toBe(30);
    expect(trialReminderDue(started, long, days(46))).toBe(14);
    expect(trialReminderDue(started, long, days(56))).toBe(3);
    const short = days(13);
    expect(trialReminderDue(started, short, now)).toBeNull();
    expect(trialReminderDue(started, short, days(10))).toBe(3);
  });

  it("sends only the latest reminder after a missed day, and none once the trial has ended", () => {
    expect(trialReminderDue(started, days(59), days(57))).toBe(3);
    expect(trialReminderDue(started, days(59), days(59))).toBeNull();
  });
});

describe("the sign-up for extensions' store (D1065)", () => {
  it("makes a store when its box is ticked, or when an extension that needs one is ticked, and not for the others alone", () => {
    const needs = ["showroom", "ab_testing"];
    expect(signUpWantsStore(false, ["showroom"], needs)).toBe(true);
    expect(signUpWantsStore(false, ["support_desk", "ab_testing"], needs)).toBe(true);
    expect(signUpWantsStore(false, ["support_desk"], needs)).toBe(false);
    expect(signUpWantsStore(true, [], needs)).toBe(true);
  });
});
