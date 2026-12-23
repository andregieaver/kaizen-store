import { describe, expect, it } from "vitest";

import { keepSame, sameKeeper } from "./keep-same";

const page = () => [
  { id: "a", columns: [{ id: "a1", blocks: [{ id: "h", text: "One" }, { id: "t", text: "Two" }] }] },
  { id: "b", columns: [{ id: "b1", blocks: [{ id: "i", text: "Three" }] }] },
];

describe("keepSame", () => {
  it("is the very same value when nothing differs", () => {
    const before = page();
    expect(keepSame(before, page())).toBe(before);
  });

  it("makes only the path to a change new", () => {
    const before = page();
    const next = page();
    next[0].columns[0].blocks[0].text = "Changed";
    const kept = keepSame(before, next);
    expect(kept).toEqual(next);
    expect(kept[0]).not.toBe(before[0]);
    expect(kept[0].columns[0].blocks[1]).toBe(before[0].columns[0].blocks[1]);
    expect(kept[1]).toBe(before[1]);
  });

  it("finds a moved or pushed-down part by its id", () => {
    const before = page();
    const kept = keepSame(before, [{ id: "new", columns: [] }, ...page()]);
    expect(kept.map((row) => row.id)).toEqual(["new", "a", "b"]);
    expect(kept[1]).toBe(before[0]);
    expect(kept[2]).toBe(before[1]);
  });

  it("sees a part taken out, and a setting added, taken away or set to undefined", () => {
    const before = [{ id: "a", x: 1 } as Record<string, unknown>, { id: "b" }];
    expect(keepSame(before, [{ id: "a", x: 1 }])).toEqual([{ id: "a", x: 1 }]);
    expect(keepSame({ x: 1 }, {})).toEqual({});
    expect(keepSame<object>({}, { x: undefined })).toStrictEqual({ x: undefined });
    expect(keepSame<object>({ y: 1 }, { x: undefined })).toStrictEqual({ x: undefined });
    expect(keepSame<unknown>([], {})).toEqual({});
    expect(keepSame<unknown>({ a: 1 }, null)).toBeNull();
  });

  it("changes neither value it is given", () => {
    const before = page();
    const next = page();
    next[1].columns[0].blocks[0].text = "Changed";
    const kept = keepSame(before, next);
    expect(before).toEqual(page());
    expect(next[0]).not.toBe(before[0]);
    expect(kept).not.toBe(next);
  });
});

describe("sameKeeper", () => {
  it("compares with the value before", () => {
    const keep = sameKeeper<ReturnType<typeof page>>();
    const first = keep(page());
    expect(keep(page())).toBe(first);
  });
});
