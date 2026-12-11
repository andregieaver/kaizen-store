import { describe, expect, it } from "vitest";

import { EXPENSES_ROOT, expenseSectionOf, expensesBase, periodOf, periodQuery, periodStep, storeOfExpensesPath } from "./expense-paths";

describe("Expenses' addresses (D953)", () => {
  it("sit beside Income at the owner's level, a store's under /s/", () => {
    expect(EXPENSES_ROOT).toBe("/admin/account/expenses");
    expect(expensesBase("human-web")).toBe("/admin/account/expenses/s/human-web");
    expect(storeOfExpensesPath("/admin/account/expenses/s/human-web/budget")).toEqual({ slug: "human-web", rest: "/budget" });
    expect(storeOfExpensesPath("/admin/account/expenses/s/human-web")).toEqual({ slug: "human-web", rest: "" });
    expect(storeOfExpensesPath("/admin/account/expenses")).toBeNull();
    expect(storeOfExpensesPath("/admin/account/income/s/human-web")).toBeNull();
  });

  it("know the section of a store's address", () => {
    expect(expenseSectionOf("")).toBe("overview");
    expect(expenseSectionOf("/sort")).toBe("sort");
    expect(expenseSectionOf("/budget?year=2027")).toBe("budget");
    expect(expenseSectionOf("/nowhere")).toBe("overview");
  });
});

describe("the period an address asks for", () => {
  const today = "2026-12-10";

  it("is a month, a year, or this month", () => {
    expect(periodOf({ month: "2026-11" }, today)).toEqual({ year: 2026, month: 11 });
    expect(periodOf({ year: "2027" }, today)).toEqual({ year: 2027, month: null });
    expect(periodOf({}, today)).toEqual({ year: 2026, month: 12 });
    for (const month of ["2026-13", "2026-1", "1999-05", "x"]) expect(periodOf({ month }, today)).toEqual({ year: 2026, month: 12 });
    expect(periodOf({ year: "3000" }, today)).toEqual({ year: 2026, month: 12 });
    expect(periodOf({ month: ["2026-11"] }, today)).toEqual({ year: 2026, month: 12 });
  });

  it("is written back as the query, and steps a month or a year", () => {
    expect(periodQuery({ year: 2026, month: 3 })).toBe("month=2026-03");
    expect(periodQuery({ year: 2026, month: null })).toBe("year=2026");
    expect(periodStep({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(periodStep({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(periodStep({ year: 2026, month: null }, 1)).toEqual({ year: 2027, month: null });
  });
});
