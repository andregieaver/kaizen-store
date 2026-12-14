import { describe, expect, it } from "vitest";

import type { PageRow } from "./page-content";
import { layoutLockProblem, samePartLayout, sameRowsLayout } from "./layout-lock";

const rows = (heading: string, extra: Record<string, unknown> = {}): PageRow[] =>
  [
    {
      id: "row-1",
      type: "row",
      layout: "1",
      columns: [
        {
          id: "col-1",
          blocks: [
            { id: "head", type: "heading", text: heading, level: 2, ...extra },
            { id: "pic", type: "image", image: { url: "https://example.com/a.webp", width: 800, height: 600 }, alt: "A shoe" },
          ],
        },
      ],
    },
  ] as unknown as PageRow[];

const page = (r: PageRow[], locked = true, more: Record<string, unknown> = {}) => ({ rows: r, layoutLocked: locked ? true : undefined, ...more });

describe("a locked layout (D986)", () => {
  it("lets words, pictures and links change, and nothing else", () => {
    expect(sameRowsLayout(rows("Spring"), rows("Summer"))).toBe(true);
    const picture = rows("Spring");
    (picture[0].columns[0].blocks[1] as unknown as Record<string, unknown>).image = { url: "https://example.com/b.webp", width: 400, height: 400 };
    expect(sameRowsLayout(rows("Spring"), picture)).toBe(true);
    expect(sameRowsLayout(rows("Spring"), rows("Spring", { level: 3 }))).toBe(false);
    expect(sameRowsLayout(rows("Spring"), rows("Spring", { spacing: { padding: { top: 8, right: 8, bottom: 8, left: 8 } } }))).toBe(false);
    const moved = rows("Spring");
    moved[0].columns[0].blocks.reverse();
    expect(sameRowsLayout(rows("Spring"), moved)).toBe(false);
    const fewer = rows("Spring");
    fewer[0].columns[0].blocks.pop();
    expect(sameRowsLayout(rows("Spring"), fewer)).toBe(false);
  });

  it("holds a save to the lock: the layout stays while it is locked, and only who may lock it locks, unlocks or changes it", () => {
    expect(layoutLockProblem(page(rows("Spring")), page(rows("Summer")), false)).toBeNull();
    expect(layoutLockProblem(page(rows("Spring")), page(rows("Spring", { level: 3 })), false)).toBe("layout");
    expect(layoutLockProblem(page(rows("Spring")), page(rows("Spring"), true, { css: ".a{color:red}" }), false)).toBe("layout");
    // Who may lock it changes anything.
    expect(layoutLockProblem(page(rows("Spring")), page(rows("Spring", { level: 3 })), true)).toBeNull();
    // Unlocked, anything goes; locking and unlocking are for who may.
    expect(layoutLockProblem(page(rows("Spring"), false), page(rows("Spring", { level: 3 }), false), false)).toBeNull();
    expect(layoutLockProblem(page(rows("Spring")), page(rows("Spring", { level: 3 }), false), false)).toBe("lock");
    expect(layoutLockProblem(page(rows("Spring")), page(rows("Spring", { level: 3 }), false), true)).toBeNull();
    expect(layoutLockProblem(page(rows("Spring"), false), page(rows("Spring")), false)).toBe("lock");
    expect(layoutLockProblem(null, page(rows("Spring")), false)).toBe("lock");
    expect(layoutLockProblem(null, page(rows("Spring"), false), false)).toBeNull();
  });

  it("counts a use of a global part by where it is, not by what the part holds", () => {
    const using = (text: string) =>
      [{ id: "row-g", type: "row", layout: "1", global: "1b4e28ba-2fa1-11d2-883f-0016d3cca427", columns: [{ id: "c", blocks: [{ id: "b", type: "heading", text, level: text.length }] }] }] as unknown as PageRow[];
    expect(sameRowsLayout(using("One"), using("Three"))).toBe(true);
    // The global's own content, compared where it is changed: its words may, its look may not.
    const part = (text: string, level: number) => ({ id: "b", type: "heading", text, level, global: "1b4e28ba-2fa1-11d2-883f-0016d3cca427" });
    expect(samePartLayout(part("One", 2), { ...part("Two", 2), global: undefined })).toBe(true);
    expect(samePartLayout(part("One", 2), part("One", 3))).toBe(false);
  });
});
