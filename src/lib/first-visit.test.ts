import { describe, expect, it } from "vitest";

import { COOKIE_PATTERNS } from "./cookie-patterns";
import { decodeVisit, encodeVisit, FIRST_VISIT_GAP_MINUTES, firstVisitCookieName, isFirstVisit, nextVisit, visitMinute } from "./first-visit";

/** The first-visit cookie (D933): what it keeps, when a return begins, and nothing known without consent. */
describe("a browser's first visit", () => {
  const start = visitMinute(new Date("2026-12-04T10:00:00Z"));

  it("is unknown without consent to preference cookies, whatever the cookie says", () => {
    expect(isFirstVisit(null, false, start)).toBeNull();
    expect(isFirstVisit({ last: start, returned: true }, false, start)).toBeNull();
  });

  it("is the first visit with consent and no cookie yet, and while page views follow within a visit's gap", () => {
    expect(isFirstVisit(null, true, start)).toBe(true);
    let memory = nextVisit(null, start);
    for (const minutes of [5, 20, 45, 70]) {
      // Page views 25 minutes apart at most: one long first visit.
      expect(isFirstVisit(memory, true, start + minutes)).toBe(true);
      memory = nextVisit(memory, start + minutes);
    }
    expect(memory).toEqual({ last: start + 70, returned: false });
  });

  it(`becomes a return after ${FIRST_VISIT_GAP_MINUTES} minutes without a page view, and stays one`, () => {
    const memory = nextVisit(null, start);
    const later = start + FIRST_VISIT_GAP_MINUTES;
    expect(isFirstVisit(memory, true, later - 1)).toBe(true);
    expect(isFirstVisit(memory, true, later)).toBe(false);
    const returned = nextVisit(memory, later);
    expect(returned.returned).toBe(true);
    expect(isFirstVisit(nextVisit(returned, later + 1), true, later + 2)).toBe(false);
  });

  it("keeps two numbers in its cookie and refuses anything else", () => {
    expect(encodeVisit({ last: start, returned: true })).toBe(`${start}.1`);
    expect(decodeVisit(encodeVisit({ last: start, returned: false }))).toEqual({ last: start, returned: false });
    for (const bad of ["", "x", `${start}`, `${start}.2`, `-1.0`, `${start}.0.1`, "12345678901.0"]) expect(decodeVisit(bad)).toBeNull();
    expect(decodeVisit(undefined)).toBeNull();
  });

  it("is a preference cookie of its own site, named like the consent cookie", () => {
    const store = "51b59042-99ac-46ad-be01-5cd60f19a620";
    for (const name of [firstVisitCookieName(store), firstVisitCookieName(null)]) {
      expect(COOKIE_PATTERNS.find((p) => p.pattern.test(name))?.category).toBe("preferences");
    }
    expect(firstVisitCookieName(null)).toBe("kaizen_visit_kaizen");
  });
});
