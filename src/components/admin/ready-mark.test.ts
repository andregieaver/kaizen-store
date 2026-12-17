import { describe, expect, it } from "vitest";

import { readyParts, withReadyPart } from "./ready-mark";

describe("the ready mark", () => {
  it("adds a part once and keeps the others", () => {
    expect(withReadyPart(undefined, "builder", true)).toBe("builder");
    expect(withReadyPart("account-menu", "builder", true)).toBe("account-menu builder");
    expect(withReadyPart("account-menu builder", "builder", true)).toBe("account-menu builder");
  });

  it("takes a part away and leaves the others", () => {
    expect(withReadyPart("account-menu builder switcher", "builder", false)).toBe("account-menu switcher");
    expect(withReadyPart("builder", "builder", false)).toBe("");
    expect(withReadyPart(undefined, "switcher", false)).toBe("");
  });

  it("reads the words, ignoring extra spaces", () => {
    expect(readyParts("  builder   switcher ")).toEqual(["builder", "switcher"]);
    expect(readyParts("")).toEqual([]);
  });
});
