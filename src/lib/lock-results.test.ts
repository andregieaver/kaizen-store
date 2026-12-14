import { describe, expect, it } from "vitest";

import { WEBSITE_WORDS } from "./admin-words/website";
import { lockFacts, lockLine, type LockResult } from "./lock-results";

const en = WEBSITE_WORDS.en.list.lock;
const nb = WEBSITE_WORDS.nb.list.lock;

describe("a locked page's results (D988)", () => {
  it("says how many readers opened an email or members page", () => {
    const email: LockResult = { kind: "email", opened: 42, sold: 0, earned: null, free: 0 };
    expect(lockLine(email, en, "en-GB")).toBe("Free with email · 42 opened in 30 days");
    expect(lockLine({ ...email, kind: "members", opened: 1200 }, nb, "nb-NO")).toBe("For medlemmer · 1 200 åpnet de siste 30 dagene");
  });

  it("says what a paid page sold and what it came to, or only how many where a currency has no rate", () => {
    const paid: LockResult = { kind: "pass", opened: 30, sold: 12, earned: { minor: 58_800, currency: "NOK" }, free: 0 };
    expect(lockFacts(paid, nb, "nb-NO")).toMatch(/^12 solgt for 588(,00)? kr de siste 30 dagene$/);
    expect(lockLine({ ...paid, earned: null }, en, "en-GB")).toBe("Pay to read · 12 sold in 30 days");
    expect(lockLine({ ...paid, sold: 0, earned: null }, en, "en-GB")).toBe("Pay to read · 0 sold in 30 days");
  });

  it("adds the pages opened free, when there were some (D990)", () => {
    const email: LockResult = { kind: "email", opened: 5, sold: 0, earned: null, free: 1300 };
    expect(lockLine(email, en, "en-GB")).toBe("Free with email · 5 opened in 30 days · 1,300 read free");
    expect(lockLine({ ...email, kind: "pass", sold: 2, free: 4 }, nb, "nb-NO")).toBe("Betal for å lese · 2 solgt de siste 30 dagene · 4 lest gratis");
  });

  it("has the same words in Norwegian as in English", () => {
    expect(Object.keys(nb).sort()).toEqual(Object.keys(en).sort());
  });
});
