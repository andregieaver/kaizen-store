import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));

const { importBankStatement } = await import("./bank-statements");
const expenses = await import("./expenses");
const { suggestExpenseCategories } = await import("./expense-suggestions");

import type { Membership } from "./auth";

type Row = Record<string, unknown>;

/**
 * A store's Expenses (D953) against a real database: the bank's payments to sort in groups, a group sorted by a rule for its words, a
 * regular expense knowing its payments, an expense added by hand tied to the payment that is it, a line sorted on its own over a rule,
 * the budget made from the year behind, and the AI's suggestions kept until accepted, never over the owner's rule. Each store sees only
 * its own.
 */

const run = Date.now().toString(36);
afterAll(async () => closeDb());

async function storeWithBooks(tag: string): Promise<{ storeId: string; member: Membership }> {
  const name = `${tag}-${run}`;
  const [request] = await db().execute<Row>(sql`insert into commerce.access_requests (email, name, store_name) values (${`${name}@example.com`}, 'W', 'Exp') returning id`);
  await db().execute(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${name}, 'Exp', null)`);
  const [owner] = await db().execute<Row>(sql`select id from commerce.accounts where email = ${`${name}@example.com`}`);
  const [store] = await db().execute<Row>(sql`select id from commerce.stores where slug = ${name}`);
  const storeId = String(store.id);
  const [book] = await db().execute<Row>(sql`
    insert into commerce.ledger_books (store_id, legal_name, country, currency, opened_on, opened_by)
    values (${storeId}::uuid, 'Exp AS', 'NO', 'NOK', '2025-08-01', ${String(owner.id)}::uuid) returning id`);
  await db().execute(sql`
    insert into commerce.ledger_accounts (store_id, book_id, number, name, standard, kind)
    values (${storeId}::uuid, ${String(book.id)}::uuid, 1920, 'Bank', '1920', 'asset')`);
  const member = { account: { id: String(owner.id) }, store: { id: storeId, slug: name, timeZone: "Europe/Oslo", markets: [] } } as unknown as Membership;
  return { storeId, member };
}

const entry = (ref: string, day: string, amount: string, words: string) =>
  `<Ntry><Amt Ccy="NOK">${amount}</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>${day}</Dt></BookgDt><AcctSvcrRef>${run}-${ref}</AcctSvcrRef><AddtlNtryInf>${words}</AddtlNtryInf></Ntry>`;

const statement = (entries: string[]) =>
  new TextEncoder().encode(
    `<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt>
      <Acct><Id><IBAN>NO9386011117947</IBAN></Id><Ccy>NOK</Ccy></Acct>${entries.join("")}</Stmt></BkToCstmrStmt></Document>`,
  );

const today = "2026-11-20";
const thisMonth = { year: 2026, month: 11 };

describe("Expenses (D953)", () => {
  it("sorts the bank's payments by rule, regular expense and hand, counts each once, and makes a budget from them", async () => {
    const { storeId, member } = await storeWithBooks("exp");
    const lines = [
      entry("m1", "2026-09-10", "1000.00", "Kontoregulering 1111 Mobil Overføring"),
      entry("m2", "2026-10-10", "1500.00", "Kontoregulering 2222 Mobil Overføring"),
      entry("m3", "2026-11-10", "2000.00", "Kontoregulering 3333 Mobil Overføring"),
      entry("f1", "2026-09-03", "1339.00", "Giro 6219 Viken Fiber AS Efaktura"),
      entry("f2", "2026-10-03", "1339.00", "Giro 6220 Viken Fiber AS Efaktura"),
      entry("f3", "2026-11-03", "1339.00", "Giro 6221 Viken Fiber AS Efaktura"),
      entry("c1", "2026-11-12", "249.00", "Varekjøp *4321 Clas Ohlson Tønsberg"),
      entry("t1", "2026-11-14", "89.00", "Varekjøp *4321 Rema 1000 Tønsberg"),
    ];
    expect(await importBankStatement(member, { name: "konto.xml", bytes: statement(lines) })).toMatchObject({ ok: true, newLines: 8 });

    const first = await expenses.expensesView(member.store, thisMonth, today);
    expect(first.currency).toBe("NOK");
    expect(first.expenses).toEqual([]);
    expect(first.groups.map((g) => [g.payee, g.lines.length, g.totalMinor])).toEqual([
      ["Kontoregulering Mobil Overføring", 3, 450_000],
      ["Viken Fiber AS", 3, 401_700],
      ["Clas Ohlson Tønsberg", 1, 24_900],
      ["Rema Tønsberg", 1, 8_900],
    ]);
    // The fibre comes back each month: offered as a regular expense.
    expect(first.likely.map((l) => [l.name, l.amountMinor, l.count])).toEqual([["Viken Fiber", 133_900, 3]]);

    // The transfers are no expense: one press, a rule for their words.
    const transfers = first.groups[0];
    expect(await expenses.sortGroup(member, transfers.words, "not_expense", [])).toEqual({ ok: true, count: 0 });
    // The fibre is a regular expense, so its payments are sorted by themselves.
    expect(await expenses.saveRegular(member, { name: "Fibre", matchText: "Viken Fiber", category: "phone", every: "month", amountMinor: 133_900, startedOn: "2026-01-01", vat: "usual" }, "NOK")).toMatchObject({ ok: true });
    // The Clas Ohlson purchase was added by hand already: the bank's payment is tied to it.
    const hand = await expenses.addExpense(member, { day: "2026-11-11", amountMinor: 24_900, category: "office", payee: "Clas Ohlson", note: null }, "NOK");
    const second = await expenses.expensesView(member.store, thisMonth, today);
    const clas = second.groups.find((g) => g.payee === "Clas Ohlson Tønsberg")!;
    expect(clas.sameAs?.id).toBe(hand.id);
    expect(await expenses.tieToExpense(member, clas.lines[0].id, hand.id)).toEqual({ ok: true });
    // Tied once only.
    expect(await expenses.tieToExpense(member, clas.lines[0].id, hand.id)).toEqual({ ok: false, problem: "not_found" });

    const third = await expenses.expensesView(member.store, thisMonth, today);
    expect(third.groups.map((g) => g.payee)).toEqual(["Rema Tønsberg"]);
    const november = third.expenses.filter((e) => e.day >= "2026-11-01");
    expect(november.map((e) => [e.payee, e.category, e.by, e.amountMinor])).toEqual([
      ["Clas Ohlson", "office", "own", 24_900],
      ["Kontoregulering Mobil Overføring", "not_expense", "rule", 200_000],
      ["Viken Fiber AS", "phone", "regular", 133_900],
    ]);
    // What is no expense counts nowhere; the fibre's next payment is in December, so November's forecast holds no more of it.
    expect(third.overview.total.spentMinor).toBe(24_900 + 133_900);
    expect(third.regulars.map((r) => [r.cost.name, r.cost.category, r.nextDay])).toEqual([["Fibre", "phone", "2026-12-03"]]);
    // The register keeps it as the books read it: a purchase of the phone kind at its usual VAT.
    const [cost] = await db().execute<Row>(sql`select kind, vat_rate, reverse_charge from commerce.recurring_costs where store_id = ${storeId}::uuid`);
    expect(cost).toEqual({ kind: "phone", vat_rate: 25, reverse_charge: false });

    // The Rema line sorted on its own; then one transfer moved to Other over the rule.
    const rema = third.groups[0].lines[0];
    expect(await expenses.sortLine(member, rema.id, "meals")).toEqual({ ok: true, count: 1 });
    const transfer = third.expenses.find((e) => e.by === "rule" && e.day === "2026-11-10")!;
    expect(await expenses.sortLine(member, transfer.bankLineId!, "other")).toEqual({ ok: true, count: 1 });
    const fourth = await expenses.expensesView(member.store, thisMonth, today);
    expect(fourth.unsorted).toEqual([]);
    const moved = fourth.expenses.find((e) => e.bankLineId === transfer.bankLineId)!;
    expect(moved).toMatchObject({ category: "other", by: "own", payee: "Kontoregulering Mobil Overføring" });
    // Changed again, then removed: the line is sorted by the rule again.
    expect(await expenses.changeExpenseCategory(member, moved.id, "salaries")).toEqual({ ok: true });
    expect(await expenses.removeExpense(member, moved.id)).toEqual({ ok: true });
    const fifth = await expenses.expensesView(member.store, thisMonth, today);
    expect(fifth.expenses.find((e) => e.bankLineId === transfer.bankLineId)).toMatchObject({ category: "not_expense", by: "rule" });
    expect(await expenses.removeExpense(member, moved.id)).toEqual({ ok: false, problem: "not_found" });

    // The budget made from the year behind: the fibre every month, the rest of each category over the months there are payments for.
    // Made in December: the twelve whole months behind are December 2025 to November 2026, with payments from September (three months).
    expect(await expenses.makeExpenseBudget(member, 2027, "2026-12-05")).toEqual({ ok: true, count: 3 });
    const budgets = await expenses.expenseBudgets(storeId, 2027);
    expect(budgets.map((b) => [b.category, b.months[0]])).toEqual([
      ["phone", 134_000],
      ["meals", 3_000],
      ["office", 9_000],
    ]);
    expect(await expenses.saveExpenseBudget(member, 2027, "meals", Array(12).fill(0), "NOK")).toEqual({ ok: true });
    expect((await expenses.expenseBudgets(storeId, 2027)).map((b) => b.category)).toEqual(["phone", "office"]);
    expect(await expenses.saveExpenseBudget(member, 2027, "meals", [1, 2, 3], "NOK")).toEqual({ ok: false, problem: "months" });

    // Another store sees none of it.
    const other = await storeWithBooks("exp-other");
    const theirs = await expenses.expensesView(other.member.store, thisMonth, today);
    expect([theirs.expenses.length, theirs.unsorted.length, theirs.regulars.length, theirs.rules.length]).toEqual([0, 0, 0, 0]);
    expect(await expenses.sortLine(other.member, rema.id, "meals")).toEqual({ ok: false, problem: "not_found" });
    expect(await expenses.tieToExpense(other.member, rema.id, hand.id)).toEqual({ ok: false, problem: "not_found" });

    // Every change is in the audit log.
    const actions = (await db().execute<Row>(sql`select action from commerce.audit_log where store_id = ${storeId}::uuid and action like 'expenses.%' order by created_at`)).map((r) => r.action);
    expect(new Set(actions)).toEqual(new Set(["expenses.rule_saved", "expenses.regular_added", "expenses.expense_added", "expenses.line_tied", "expenses.line_sorted", "expenses.expense_changed", "expenses.expense_removed", "expenses.budget_made", "expenses.budget_saved"]));
  });

  it("keeps the AI's suggestions until the owner accepts them, never over the owner's rule", async () => {
    const { member } = await storeWithBooks("exp-ai");
    await importBankStatement(member, {
      name: "konto.xml",
      bytes: statement([entry("a1", "2026-11-02", "120.00", "Varekjøp *4321 Spotify AB"), entry("a2", "2026-11-04", "560.00", "Varekjøp *4321 Circle K Tønsberg")]),
    });
    expect(await suggestExpenseCategories(member, { connection: null })).toEqual({ ok: false, problem: "no_ai" });

    await expenses.sortGroup(member, "varekjøp circle k tønsberg", "travel", []);
    expect(await expenses.keepSuggestions(member.store.id, [{ words: "varekjøp spotify ab", category: "software" }, { words: "varekjøp circle k tønsberg", category: "meals" }])).toBe(1);
    const view = await expenses.expensesView(member.store, thisMonth, today);
    // A suggestion sorts nothing; the owner's rule stood.
    expect(view.groups.map((g) => [g.payee, g.guess])).toEqual([["Spotify AB", "software"]]);
    expect(view.expenses.map((e) => [e.payee, e.category, e.by])).toEqual([["Circle K Tønsberg", "travel", "rule"]]);
    expect(await expenses.acceptSuggestions(member)).toEqual({ ok: true, count: 1 });
    expect(await expenses.acceptSuggestions(member)).toEqual({ ok: false, problem: "nothing" });
    const after = await expenses.expensesView(member.store, thisMonth, today);
    expect(after.unsorted).toEqual([]);
    expect(after.expenses.find((e) => e.payee === "Spotify AB")).toMatchObject({ category: "software", by: "rule" });
  });
});
