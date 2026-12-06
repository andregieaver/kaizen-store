import { describe, expect, it } from "vitest";

import { onlyStore } from "./one-store";

const nowhere = { workspaces: 0, hostings: 0, team: false };
const one = [{ slug: "fjord" }];

describe("one store, one level (D938)", () => {
  it("is the store of a person with one store and nowhere else to go", () => {
    expect(onlyStore(one, nowhere)).toBe(one[0]);
  });

  it("is nobody's with no store, or with a second one", () => {
    expect(onlyStore([], nowhere)).toBeNull();
    expect(onlyStore([...one, { slug: "nordlys" }], nowhere)).toBeNull();
  });

  it("is nobody's with another place to go: a workspace, a hosting, Kaizena Flow's team", () => {
    expect(onlyStore(one, { ...nowhere, workspaces: 1 })).toBeNull();
    expect(onlyStore(one, { ...nowhere, hostings: 1 })).toBeNull();
    expect(onlyStore(one, { ...nowhere, team: true })).toBeNull();
  });
});
