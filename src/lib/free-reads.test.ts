import { describe, expect, it } from "vitest";

import { decodeFreeReads, encodeFreeReads, freeReadMonth, freeReadOf, freeReadsCookieName, pageMark, withFreeRead } from "./free-reads";

/** Free pages a month (D990): the cookie's value, the month, and what a lock with free pages says to a reader. */

const pageA = "a1b2c3d4-0000-4000-8000-000000000001";
const pageB = "b2c3d4e5-0000-4000-8000-000000000002";
const pageC = "c3d4e5f6-0000-4000-8000-000000000003";

describe("free pages a month (D990)", () => {
  it("has a cookie per site and counts calendar months in UTC", () => {
    expect(freeReadsCookieName(null)).toBe("kaizen_free_kaizen");
    expect(freeReadsCookieName(pageA)).toBe(`kaizen_free_${pageA}`);
    expect(freeReadMonth(new Date("2026-12-31T23:30:00Z"))).toBe("2026-12");
    expect(freeReadMonth(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01");
  });

  it("keeps the month and a short mark of each page, and reads nothing from another month or a value it does not know", () => {
    const value = encodeFreeReads("2026-12", withFreeRead(withFreeRead([], pageA), pageB));
    expect(value).toBe("2026-12.a1b2c3d4.b2c3d4e5");
    expect(decodeFreeReads(value, "2026-12")).toEqual([pageMark(pageA), pageMark(pageB)]);
    expect(decodeFreeReads(value, "2027-01")).toEqual([]);
    expect(decodeFreeReads("2026-12.a1b2c3d4.a1b2c3d4", "2026-12")).toEqual(["a1b2c3d4"]);
    for (const bad of ["", "2026-12.xyz", "2026-12;a1b2c3d4", "12-2026.a1b2c3d4", null, undefined]) expect(decodeFreeReads(bad, "2026-12")).toEqual([]);
    expect(withFreeRead(["a1b2c3d4"], pageA)).toEqual(["a1b2c3d4"]);
  });

  it("opens pages while the month has room, counting each page once, and then locks", () => {
    expect(freeReadOf([], pageA, 2, true)).toEqual({ open: true, counts: true, left: 1 });
    const one = withFreeRead([], pageA);
    expect(freeReadOf(one, pageA, 2, true)).toEqual({ open: true, counts: false, left: 1 });
    expect(freeReadOf(one, pageB, 2, true)).toEqual({ open: true, counts: true, left: 0 });
    const two = withFreeRead(one, pageB);
    expect(freeReadOf(two, pageC, 2, true)).toEqual({ open: false, used: 2 });
    expect(freeReadOf(two, pageB, 2, true)).toEqual({ open: true, counts: false, left: 0 });
    // A lock that lets readers open more pages than another counts the same pages.
    expect(freeReadOf(two, pageC, 5, true)).toEqual({ open: true, counts: true, left: 2 });
  });

  it("opens nothing to a reader who has not allowed preference cookies", () => {
    expect(freeReadOf([], pageA, 3, false)).toEqual({ open: false, used: 0 });
    expect(freeReadOf(withFreeRead([], pageA), pageA, 3, false)).toEqual({ open: false, used: 1 });
  });
});
