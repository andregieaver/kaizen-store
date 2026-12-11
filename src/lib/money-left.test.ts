import { describe, expect, it } from "vitest";

import { NOT_EXPENSE, type Expense } from "./expenses";
import { moneyIn, moneyLeftOf, ownTransfers, type BankIn } from "./money-left";

let n = 0;
const paidIn = (day: string, kroner: number, text: string, currency = "NOK"): BankIn => ({ id: `i${++n}`, day, amountMinor: Math.round(kroner * 100), currency, text, counterparty: null });
const outTo = (day: string, kroner: number, category: Expense["category"]): Expense => ({
  id: `o${++n}`,
  day,
  amountMinor: Math.round(kroner * 100),
  category,
  payee: "x",
  note: null,
  bankLineId: `b${n}`,
  by: "rule",
  regularId: null,
});

const december = { year: 2026, month: 12 };

describe("money in (D954)", () => {
  it("counts the period's payments in, newest first, and leaves out other currencies and other periods", () => {
    const lines = [paidIn("2026-12-03", 10_000, "Kunde AS"), paidIn("2026-12-12", 2500, "Stripe utbetaling"), paidIn("2026-11-28", 999, "Kunde AS"), paidIn("2026-12-05", 50, "Refund", "EUR")];
    const result = moneyIn({ lines, expenses: [], notIncome: new Set() }, "NOK", december);
    expect(result.lines.map((l) => l.text)).toEqual(["Stripe utbetaling", "Kunde AS"]);
    expect(result.inMinor).toBe(1_250_000);
    expect(result.lines.every((l) => l.why === "counted")).toBe(true);
  });

  it("leaves out a payment the owner marked not income, and says so", () => {
    const loan = paidIn("2026-12-02", 100_000, "Lån DNB");
    const result = moneyIn({ lines: [loan, paidIn("2026-12-03", 4000, "Kunde AS")], expenses: [], notIncome: new Set([loan.id]) }, "NOK", december);
    expect(result.inMinor).toBe(400_000);
    expect(result.lines.find((l) => l.id === loan.id)?.why).toBe("not_income");
  });

  it("takes money back from the business's own account as no income: a payment out sorted Not an expense, the same amount, days apart", () => {
    const back = paidIn("2026-12-08", 10_000, "Fra sparekonto");
    const sale = paidIn("2026-12-08", 10_000, "Kunde AS");
    // One transfer out of 10 000 answers one payment in, the nearest; the other is income.
    const outs = [outTo("2026-12-05", 10_000, NOT_EXPENSE), outTo("2026-12-05", 10_000, "rent")];
    const result = moneyIn({ lines: [back, sale], expenses: outs, notIncome: new Set() }, "NOK", december);
    expect(result.lines.filter((l) => l.why === "own_transfer")).toHaveLength(1);
    expect(result.inMinor).toBe(1_000_000);
    // Too many days apart, or another amount: income.
    expect(ownTransfers([paidIn("2026-12-20", 10_000, "x"), paidIn("2026-12-06", 9_000, "y")], [outTo("2026-12-05", 10_000, NOT_EXPENSE)]).size).toBe(0);
  });

  it("says what the period leaves, negative when more went out than came in", () => {
    expect(moneyLeftOf(1_000_000, 650_000)).toEqual({ inMinor: 1_000_000, outMinor: 650_000, leftMinor: 350_000 });
    expect(moneyLeftOf(100_000, 250_000).leftMinor).toBe(-150_000);
  });
});
