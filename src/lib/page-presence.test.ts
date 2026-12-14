import { describe, expect, it } from "vitest";

import { baseOf, NO_VERSION } from "./page-presence";

describe("the version a save was made on (D987)", () => {
  it("is a version's id, none for a page without one, and nothing to check otherwise", () => {
    const id = "0B3F6C1E-3C9A-4F0B-9E7A-2D5B8C1A4E6F";
    expect(baseOf({ base: id })).toBe(id.toLowerCase());
    expect(baseOf({ base: NO_VERSION })).toBeNull();
    // Saved over a newer version: no base, so nothing is checked; and nothing that is not an id is taken for one.
    expect(baseOf({})).toBeUndefined();
    expect(baseOf({ base: "latest" })).toBeUndefined();
    expect(baseOf({ base: 42 })).toBeUndefined();
    expect(baseOf(null)).toBeUndefined();
  });
});
