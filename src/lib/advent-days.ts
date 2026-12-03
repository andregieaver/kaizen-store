import { addCalendarDays, daysBetween, isDay, parseDay, type Day } from "./work-dates";

/**
 * The Christmas calendar's days (D___): its first day, which door is today's and the day each door opens, counted in calendar days in the
 * store's time zone by the server and the page (never in the browser, whose clock and zone are the shopper's).
 */

/** The calendar's first day: the owner's own (`start`), else 1 December of the year `today` is in. */
export function adventStart(start: string | undefined, today: Day): Day {
  if (start && isDay(start)) return start;
  const year = parseDay(today)?.year ?? new Date().getUTCFullYear();
  return `${year}-12-01`;
}

/**
 * Which door is today's (`day`), counted from the first day: 1 on the first day, 24 on the last. Below 1 before the calendar starts (no
 * door opens), above 24 after it ends (every door is open and no day price runs).
 */
export function adventDay(start: Day, today: Day): number {
  return daysBetween(start, today) + 1;
}

/** The calendar day door `door` opens on. */
export const doorDate = (start: Day, door: number): Day => addCalendarDays(start, door - 1);
