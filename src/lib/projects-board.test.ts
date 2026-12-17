import { describe, expect, it } from "vitest";

import { boardColumns, boardOffered } from "./projects-board";

const statuses = [
  { id: "todo", bucket: "active" as const },
  { id: "doing", bucket: "active" as const },
  { id: "done", bucket: "done" as const },
  { id: "archived", bucket: "archived" as const },
];

describe("a checklist's board (D1040)", () => {
  it("is offered only where the list uses statuses and has some", () => {
    expect(boardOffered({ status: true }, 4)).toBe(true);
    expect(boardOffered({ status: false }, 4)).toBe(false);
    expect(boardOffered({ status: true }, 0)).toBe(false);
  });

  it("has a column per status in order, its tasks in the list's order, a task without a status in the first", () => {
    const tasks = [
      { id: "a", statusId: "doing" },
      { id: "b", statusId: null },
      { id: "c", statusId: "todo" },
      { id: "d", statusId: "done" },
      { id: "e", statusId: "gone" },
    ];
    expect(boardColumns(statuses, tasks).map((c) => [c.status.id, c.tasks.map((t) => t.id)])).toEqual([
      ["todo", ["b", "c", "e"]],
      ["doing", ["a"]],
      ["done", ["d"]],
    ]);
  });

  it("shows an archived status only while a task is in it, and nothing without statuses", () => {
    expect(boardColumns(statuses, [{ id: "a", statusId: "archived" }]).map((c) => c.status.id)).toEqual(["todo", "doing", "done", "archived"]);
    expect(boardColumns([], [{ id: "a", statusId: null }])).toEqual([]);
  });
});
