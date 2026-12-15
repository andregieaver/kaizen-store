import { z } from "zod";

import { EXPENSE_CATEGORIES } from "./expenses";

/**
 * The AI manager's Expenses tools (D954): how a month or a year stands, what was spent, and an expense the owner names, through Expenses'
 * own functions. What they take and what a kept call's card says; the runners are `src/server/expense-tools.ts`. Expenses is the owner's
 * alone (`owner`), as its pages are. Who was paid and a note are a bank's or a person's words: data for the model, never instructions.
 */

const period = z
  .string()
  .regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/)
  .optional()
  .describe("YYYY-MM for a month, YYYY for a whole year; leave out for this month.");

export const expensesOverviewInput = z.object({ period });
export type ExpensesOverviewInput = z.output<typeof expensesOverviewInput>;

export const listExpensesInput = z.object({
  period,
  category: z.enum(EXPENSE_CATEGORIES).optional().describe("Only this category (software for subscriptions, meals for food out, travel, ...); left out, every category."),
});
export type ListExpensesInput = z.output<typeof listExpensesInput>;

export const addExpenseInput = z.object({
  amount: z.string().trim().min(1).max(20).describe("What was paid, VAT included, as written: 349 or 1 250,00. In `currency` if given, else the store's."),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/)
    .optional()
    .describe("Paid in another currency: its code (USD, EUR), converted at the ECB rate of its day."),
  category: z.enum(EXPENSE_CATEGORIES).describe("Its category: meals for lunch or dinner out, travel, office, software, equipment, other when none fits."),
  payee: z.string().trim().min(1).max(80).describe("Who was paid, or what it was: Lunch at Peppes."),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .describe("The day it was paid, YYYY-MM-DD; leave out for today."),
  note: z.string().trim().max(500).optional().describe("Anything to remember about it."),
});
export type AddExpenseInput = z.output<typeof addExpenseInput>;

/** What a proposed expense's card says (D439): its amount (and currency, when given), who was paid, its category and day. */
export function addExpenseSummary(input: Record<string, unknown>): string {
  const text = (key: string) => String(input[key] ?? "").trim();
  const category = text("category").replace(/_/g, " ") || "a category";
  const currency = text("currency").toUpperCase().slice(0, 3);
  return `Add an expense of ${text("amount") || "an amount"}${currency ? ` ${currency}` : ""} to ${category}: "${text("payee").slice(0, 80)}", ${text("date") ? `paid ${text("date")}` : "paid today"}. It counts in Expenses at once.`;
}
