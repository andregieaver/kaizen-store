/**
 * A TV board's week, month and year (D1014, D1017), worked out once for a store's board and for Kaizena Flow's: from today's sales and
 * every earlier day's, the cards against last year and the day's goal. Pure, and read only by the servers (`src/server/tv-board.ts`,
 * `src/server/tv-platform.ts`): the TV itself never imports it, so its bundle does not carry the calendar's words.
 */
import { addDays, addYears, daysBetween, startOfMonth, startOfWeek } from "./analytics-period";
import { dayGoal, LIST_MONTHS, type PeriodCard } from "./tv-board";

/** The first day a board's history is read from: the first of January last year, or the same week last year when that is earlier. */
export function historyStart(today: string): string {
  const lastYear = `${Number(today.slice(0, 4)) - 1}-01-01`;
  const sameWeek = addDays(startOfWeek(today), -364);
  return sameWeek < lastYear ? sameWeek : lastYear;
}

/** The last `LIST_MONTHS` months as `YYYY-MM`, oldest first, this month last: the months the list's curve is drawn at. */
export function listMonths(today: string): string[] {
  const months: string[] = [];
  for (let month = startOfMonth(today); months.length < LIST_MONTHS; month = startOfMonth(addDays(month, -1))) months.unshift(month.slice(0, 7));
  return months;
}

export type BoardPeriods = { week: PeriodCard; month: PeriodCard; year: PeriodCard; dayGoalMinor: number | null };

/**
 * The week's, month's and year's cards and the day's goal. The week is set against the 364 days before (the weekdays match), the month
 * and the year against the calendar's year before; the goal is what is left of the month's target over the days left, today's included.
 */
export function boardPeriods(input: { today: string; todayMinor: number; days: ReadonlyMap<string, number>; targetMinor: number | null }): BoardPeriods {
  const { today, todayMinor, days } = input;
  const minorOn = (day: string) => (day === today ? todayMinor : (days.get(day) ?? 0));
  const monthStart = startOfMonth(today);
  const daysOfMonth = daysBetween(monthStart, startOfMonth(addDays(monthStart, 32)));
  const before = daysBetween(monthStart, today);
  const monthBeforeToday = sum(Array.from({ length: before }, (_, i) => days.get(addDays(monthStart, i)) ?? 0));
  return {
    week: card(today, startOfWeek(today), 7, (d) => addDays(d, -364), minorOn, days),
    month: card(today, monthStart, daysOfMonth, (d) => addYears(d, -1), minorOn, days),
    year: yearCard(today, minorOn, days),
    dayGoalMinor: dayGoal({ targetMinor: input.targetMinor, monthBeforeTodayMinor: monthBeforeToday, daysLeft: daysOfMonth - before }),
  };
}

/** A week's or a month's card: a bar per day from `first`, each against the day `back()` gives; the sums are of the days so far. */
function card(today: string, first: string, length: number, back: (day: string) => string, minorOn: (day: string) => number, days: ReadonlyMap<string, number>): PeriodCard {
  const all = Array.from({ length }, (_, i) => addDays(first, i));
  const bars = all.map((d) => (d <= today ? minorOn(d) : 0));
  const lastYearBars = all.map((d) => days.get(back(d)) ?? 0);
  const elapsed = all.filter((d) => d <= today).length;
  return { minor: sum(bars), lastYearMinor: sum(lastYearBars.slice(0, elapsed)), bars, lastYearBars, elapsed };
}

/** The year's card: a bar per month; this year so far against last year to the same date. */
function yearCard(today: string, minorOn: (day: string) => number, days: ReadonlyMap<string, number>): PeriodCard {
  const year = Number(today.slice(0, 4));
  const bars = new Array<number>(12).fill(0);
  const lastYearBars = new Array<number>(12).fill(0);
  let lastYearSoFar = 0;
  const lastYearToday = addYears(today, -1);
  for (const [day, minor] of days) {
    const y = Number(day.slice(0, 4));
    const m = Number(day.slice(5, 7)) - 1;
    if (y === year) bars[m] += minor;
    else if (y === year - 1) {
      lastYearBars[m] += minor;
      if (day <= lastYearToday) lastYearSoFar += minor;
    }
  }
  bars[Number(today.slice(5, 7)) - 1] += minorOn(today);
  return { minor: sum(bars), lastYearMinor: lastYearSoFar, bars, lastYearBars, elapsed: Number(today.slice(5, 7)) };
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
