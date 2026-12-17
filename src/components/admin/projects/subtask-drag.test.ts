import { describe, expect, it } from "vitest";

import { ownSorting, subtaskDrop } from "./subtask-drag";

const steps = {
  a: [{ id: "a1" }, { id: "a2" }, { id: "a3" }],
  b: [{ id: "b1" }, { id: "b2" }],
  c: [],
};

describe("where a dragged subtask lands (D1039)", () => {
  it("takes the place of the subtask it is dropped on, in another task", () => {
    expect(subtaskDrop(steps, "a2", "subtask:b2")).toEqual({
      from: "a",
      to: "b",
      next: { a: [{ id: "a1" }, { id: "a3" }], b: [{ id: "b1" }, { id: "a2" }, { id: "b2" }] },
      ids: ["b1", "a2", "b2"],
    });
  });

  it("goes to the end of a task it is dropped on, open or folded, also one without subtasks", () => {
    expect(subtaskDrop(steps, "a1", "item:b")?.ids).toEqual(["b1", "b2", "a1"]);
    expect(subtaskDrop(steps, "b2", "item:c")).toMatchObject({ next: { b: [{ id: "b1" }], c: [{ id: "b2" }] }, ids: ["b2"] });
  });

  it("reorders within its own task, and changes nothing dropped on itself or on its own task", () => {
    expect(subtaskDrop(steps, "a1", "subtask:a3")).toEqual({ from: "a", to: "a", next: { a: [{ id: "a2" }, { id: "a3" }, { id: "a1" }] }, ids: ["a2", "a3", "a1"] });
    expect(subtaskDrop(steps, "a3", "subtask:a1")?.ids).toEqual(["a3", "a1", "a2"]);
    expect(subtaskDrop(steps, "a1", "subtask:a1")).toBeNull();
    expect(subtaskDrop(steps, "a1", "item:a")).toBeNull();
  });

  it("does nothing for a section, an unknown subtask or one of another list", () => {
    expect(subtaskDrop(steps, "a1", "section:s")).toBeNull();
    expect(subtaskDrop(steps, "zz", "item:b")).toBeNull();
    expect(subtaskDrop(steps, "a1", "subtask:zz")).toBeNull();
  });
});

describe("a list's sorting while something is dragged", () => {
  const rects = [0, 40, 80].map((top) => ({ top, left: 0, width: 100, height: 40, bottom: top + 40, right: 100 }));
  const base = { rects, activeNodeRect: rects[0], index: 1 };

  it("moves its own rows aside", () => {
    expect(ownSorting({ ...base, activeIndex: 0, overIndex: 2 })).not.toBeNull();
  });

  it("moves nothing for a row of another list, or over one", () => {
    expect(ownSorting({ ...base, activeIndex: -1, overIndex: 1 })).toBeNull();
    expect(ownSorting({ ...base, activeIndex: 0, overIndex: -1 })).toBeNull();
  });
});
