import { describe, expect, it } from "vitest";

import { LIST_MONTHS } from "./tv-board";
import { boardPeriods, historyStart, listMonths } from "./tv-periods";

describe("a TV board's week, month and year (D1014, D1017)", () => {
  it("reads history from the first of January last year, or from the same week last year when that is earlier", () => {
    expect(historyStart("2026-11-27")).toBe("2025-01-01");
    // 1 January 2026 is a Thursday: its week began on 29 December 2025, and 364 days before that is 30 December 2024.
    expect(historyStart("2026-01-01")).toBe("2024-12-30");
  });

  it("names the list's last months, oldest first, this month last", () => {
    const months = listMonths("2026-03-15");
    expect(months).toHaveLength(LIST_MONTHS);
    expect(months[0]).toBe("2025-04");
    expect(months.at(-1)).toBe("2026-03");
  });

  it("sets the week against 364 days before, the month and year against the calendar's year before, and spreads what is left of the target", () => {
    // Friday 27 November 2026: the week began Monday 23rd; 364 days before that is Monday 24 November 2025.
    const days = new Map<string, number>([
      ["2026-11-23", 100],
      ["2026-11-26", 50],
      ["2026-11-01", 1_000],
      ["2025-11-24", 40],
      ["2025-11-29", 999],
      ["2025-11-27", 30],
      ["2025-03-10", 500],
      ["2026-03-10", 700],
    ]);
    const periods = boardPeriods({ today: "2026-11-27", todayMinor: 25, days, targetMinor: 2_150 });
    expect(periods.week.minor).toBe(175);
    expect(periods.week.elapsed).toBe(5);
    // Last year's week to the same weekday (Friday the 28th): Monday the 24th and Thursday the 27th; Saturday the 29th is not yet.
    expect(periods.week.lastYearMinor).toBe(70);
    expect(periods.week.bars).toHaveLength(7);
    expect(periods.month.minor).toBe(1_175);
    expect(periods.month.bars).toHaveLength(30);
    expect(periods.month.lastYearMinor).toBe(70);
    expect(periods.year.minor).toBe(1_875);
    expect(periods.year.lastYearMinor).toBe(570);
    expect(periods.year.elapsed).toBe(11);
    // 2,150 less the 1,150 sold before today, over the 4 days left with today: 250 a day.
    expect(periods.dayGoalMinor).toBe(250);
  });

  it("has no goal without a target", () => {
    expect(boardPeriods({ today: "2026-11-27", todayMinor: 0, days: new Map(), targetMinor: null }).dayGoalMinor).toBeNull();
  });
});
