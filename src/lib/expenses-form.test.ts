import { describe, expect, it } from "vitest";

import { budgetInputOf, budgetItemInputOf, expenseInputOf, regularInputOf, sortInputOf } from "./expenses-form";
import { parseMoneyText } from "./work-calc";

describe("an expense added by hand (D953)", () => {
  it("is a day, an amount above nought, a category or no expense, who was paid and a note", () => {
    expect(expenseInputOf({ day: "2026-12-02", amount: "249,50", category: "office", payee: " Clas Ohlson ", note: "" }, "NOK", parseMoneyText)).toEqual({
      ok: true,
      input: { day: "2026-12-02", amountMinor: 24_950, category: "office", payee: "Clas Ohlson", note: null },
      paidIn: "NOK",
    });
    expect(expenseInputOf({ day: "2026-12-02", amount: "10", category: "not_expense", payee: "Me", note: "Savings" }, "NOK", parseMoneyText)).toMatchObject({
      ok: true,
      input: { category: "not_expense", note: "Savings" },
    });
  });

  it("names every field that is wrong", () => {
    expect(expenseInputOf({ day: "2026-02-30x", amount: "0", category: "Office", payee: "", note: "x".repeat(501) }, "NOK", parseMoneyText)).toEqual({
      ok: false,
      problems: ["day", "amount", "category", "payee", "note"],
    });
    expect(expenseInputOf({}, "NOK", parseMoneyText)).toMatchObject({ ok: false });
  });
});

describe("an expense paid in another currency (D1009)", () => {
  it("is in the currency chosen, read with that currency's decimals, the store's when none is chosen", () => {
    expect(expenseInputOf({ day: "2026-12-14", amount: "20", currency: "usd", category: "software", payee: "Vercel" }, "NOK", parseMoneyText)).toMatchObject({
      ok: true,
      input: { amountMinor: 2_000 },
      paidIn: "USD",
    });
    expect(expenseInputOf({ day: "2026-12-14", amount: "15,50", currency: "EUR", category: "software", payee: "x" }, "NOK", parseMoneyText)).toMatchObject({ input: { amountMinor: 1_550 }, paidIn: "EUR" });
    expect(expenseInputOf({ day: "2026-12-14", amount: "20", currency: "", category: "software", payee: "x" }, "NOK", parseMoneyText)).toMatchObject({ paidIn: "NOK" });
  });

  it("is refused in a currency without a rate", () => {
    expect(expenseInputOf({ day: "2026-12-14", amount: "20", currency: "XYZ", category: "software", payee: "x" }, "NOK", parseMoneyText)).toEqual({ ok: false, problems: ["currency"] });
    expect(expenseInputOf({ day: "2026-12-14", amount: "20", currency: "JPY", category: "software", payee: "x" }, "NOK", parseMoneyText)).toEqual({ ok: false, problems: ["currency"] });
  });
});

describe("a category's budget", () => {
  it("is one amount every month, a year's spread over its months, or each month on its own", () => {
    expect(budgetInputOf({ category: "rent", per: "month", amount: "12 000" }, "NOK", parseMoneyText)).toEqual({ ok: true, category: "rent", months: Array(12).fill(1_200_000) });
    const year = budgetInputOf({ category: "rent", per: "year", amount: "1000" }, "NOK", parseMoneyText);
    expect(year.ok && year.months.reduce((s, m) => s + m, 0)).toBe(100_000);
    const each = budgetInputOf({ category: "travel", each: "on", "month-1": "100", "month-7": "5000" }, "NOK", parseMoneyText);
    expect(each).toEqual({ ok: true, category: "travel", months: [10_000, 0, 0, 0, 0, 0, 500_000, 0, 0, 0, 0, 0] });
    expect(budgetInputOf({ category: "rent", per: "month", amount: "" }, "NOK", parseMoneyText)).toEqual({ ok: true, category: "rent", months: Array(12).fill(0) });
  });

  it("is refused for no expense, an unknown category, or an amount that is no amount", () => {
    expect(budgetInputOf({ category: "not_expense", amount: "1" }, "NOK", parseMoneyText)).toEqual({ ok: false, problems: ["category"] });
    expect(budgetInputOf({ category: "rent", amount: "lots" }, "NOK", parseMoneyText)).toEqual({ ok: false, problems: ["months"] });
    expect(budgetInputOf({ category: "rent", each: "on", "month-3": "-5" }, "NOK", parseMoneyText)).toEqual({ ok: false, problems: ["months"] });
  });
});

describe("a regular expense", () => {
  const form = { name: "Fibre", matchText: "Viken Fiber", category: "phone", every: "month", amount: "1 339", startedOn: "2026-01-01" };

  it("is a name, its words, a category, how often, about how much and from when, its VAT the category's usual unless chosen", () => {
    expect(regularInputOf(form, "NOK", parseMoneyText)).toEqual({
      ok: true,
      input: { name: "Fibre", matchText: "Viken Fiber", category: "phone", every: "month", amountMinor: 133_900, startedOn: "2026-01-01", vat: "usual" },
    });
    expect(regularInputOf({ ...form, vat: "abroad" }, "NOK", parseMoneyText)).toMatchObject({ ok: true, input: { vat: "abroad" } });
    expect(regularInputOf({ ...form, vat: "15" }, "NOK", parseMoneyText)).toMatchObject({ ok: true, input: { vat: 15 } });
    expect(regularInputOf({ ...form, vat: "7" }, "NOK", parseMoneyText)).toMatchObject({ ok: true, input: { vat: "usual" } });
    // A category a purchase never is, such as salaries, is a regular expense too.
    expect(regularInputOf({ ...form, category: "salaries" }, "NOK", parseMoneyText)).toMatchObject({ ok: true, input: { category: "salaries" } });
  });

  it("names every field that is wrong", () => {
    expect(regularInputOf({ name: "", matchText: "ab", category: "not_expense", every: "week", amount: "0", startedOn: "" }, "NOK", parseMoneyText)).toEqual({
      ok: false,
      problems: ["name", "words", "category", "every", "amount", "day"],
    });
  });
});

describe("a payment from the bank changed (D956)", () => {
  it("takes a category, or no expense, and a note of up to 500 characters", () => {
    expect(sortInputOf({ category: "software", note: "  Annual plan " })).toEqual({ ok: true, category: "software", note: "Annual plan" });
    expect(sortInputOf({ category: "not_expense", note: "" })).toEqual({ ok: true, category: "not_expense", note: null });
    expect(sortInputOf({ category: "cars", note: "x".repeat(501) })).toEqual({ ok: false, problems: ["category", "note"] });
  });
});

describe("an item of a category's budget (D956)", () => {
  it("takes a category, a name, an amount above nought, how often and a yearly item's month", () => {
    expect(budgetItemInputOf({ category: "software", name: " Shopify ", amount: "429", every: "month", paidMonth: "5" }, "NOK", parseMoneyText)).toEqual({
      ok: true,
      input: { category: "software", name: "Shopify", amountMinor: 42_900, every: "month", paidMonth: null },
    });
    expect(budgetItemInputOf({ category: "insurance", name: "Business insurance", amount: "12 000", every: "year", paidMonth: "3" }, "NOK", parseMoneyText)).toEqual({
      ok: true,
      input: { category: "insurance", name: "Business insurance", amountMinor: 1_200_000, every: "year", paidMonth: 3 },
    });
    // No *How often* is a month's, and an empty month spreads a year's.
    expect(budgetItemInputOf({ category: "rent", name: "Office", amount: "8000" }, "NOK", parseMoneyText)).toMatchObject({ ok: true, input: { every: "month", paidMonth: null } });
    expect(budgetItemInputOf({ category: "rent", name: "Office", amount: "8000", every: "year", paidMonth: "" }, "NOK", parseMoneyText)).toMatchObject({ ok: true, input: { paidMonth: null } });
    expect(budgetItemInputOf({ category: "not_expense", name: "", amount: "0", every: "week", paidMonth: "13" }, "NOK", parseMoneyText)).toEqual({
      ok: false,
      problems: ["category", "name", "amount", "every"],
    });
    expect(budgetItemInputOf({ category: "rent", name: "Office", amount: "8000", every: "year", paidMonth: "13" }, "NOK", parseMoneyText)).toEqual({ ok: false, problems: ["month"] });
  });
});
