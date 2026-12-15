import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));

const { importBankStatement, importExpenseStatement } = await import("./bank-statements");
const expenses = await import("./expenses");
const { suggestExpenseCategories } = await import("./expense-suggestions");
const { addBill } = await import("./supplier-invoices");
const { expenseAttention } = await import("./expense-attention");
const { controlCenter } = await import("./control-center");
const tools = await import("./expense-tools");
const { getStore } = await import("./stores");

import type { Account, Membership } from "./auth";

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

/** A store that keeps no books, its money in kroner. */
async function storeWithoutBooks(tag: string): Promise<{ storeId: string; member: Membership }> {
  const name = `${tag}-${run}`;
  const [request] = await db().execute<Row>(sql`insert into commerce.access_requests (email, name, store_name) values (${`${name}@example.com`}, 'W', 'Exp') returning id`);
  await db().execute(sql`select commerce.approve_access_request(${String(request.id)}::uuid, ${name}, 'Exp', null)`);
  const [owner] = await db().execute<Row>(sql`select id from commerce.accounts where email = ${`${name}@example.com`}`);
  const [store] = await db().execute<Row>(sql`select id from commerce.stores where slug = ${name}`);
  const storeId = String(store.id);
  const member = {
    account: { id: String(owner.id) },
    store: { id: storeId, slug: name, timeZone: "Europe/Oslo", markets: [{ nativeCurrency: "NOK" }] },
  } as unknown as Membership;
  return { storeId, member };
}

const entry = (ref: string, day: string, amount: string, words: string, side: "DBIT" | "CRDT" = "DBIT") =>
  `<Ntry><Amt Ccy="NOK">${amount}</Amt><CdtDbtInd>${side}</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>${day}</Dt></BookgDt><AcctSvcrRef>${run}-${ref}</AcctSvcrRef><AddtlNtryInf>${words}</AddtlNtryInf></Ntry>`;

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

describe("Money left and bills in the forecast (D954)", () => {
  it("counts the payments in that are income, leaves out a transfer back and what the owner marks, and adds the bills to pay", async () => {
    const { storeId, member } = await storeWithBooks("exp-left");
    await importBankStatement(member, {
      name: "konto.xml",
      bytes: statement([
        entry("k1", "2026-11-05", "10000.00", "Innbetaling Kunde AS", "CRDT"),
        entry("l1", "2026-11-06", "50000.00", "Innbetaling Lån DNB", "CRDT"),
        entry("s1", "2026-11-07", "5000.00", "Overføring til sparekonto"),
        entry("s2", "2026-11-09", "5000.00", "Overføring fra sparekonto", "CRDT"),
        entry("r1", "2026-11-08", "300.00", "Varekjøp *4321 Rema 1000 Tønsberg"),
      ]),
    });
    const first = await expenses.expensesView(member.store, thisMonth, today);
    const words = (payee: string) => first.groups.find((g) => g.payee.includes(payee))!.words;
    await expenses.sortGroup(member, words("sparekonto"), "not_expense", []);
    await expenses.sortGroup(member, words("Rema"), "meals", []);

    const view = await expenses.expensesView(member.store, thisMonth, today);
    expect(view.moneyIn.map((l) => [l.text, l.why])).toEqual([
      ["Overføring fra sparekonto", "own_transfer"],
      ["Innbetaling Lån DNB", "counted"],
      ["Innbetaling Kunde AS", "counted"],
    ]);
    expect(view.moneyLeft).toEqual({ inMinor: 6_000_000, outMinor: 30_000, leftMinor: 5_970_000 });

    // The loan is no income: one press, and back again.
    const loan = view.moneyIn.find((l) => l.text.includes("Lån"))!;
    expect(await expenses.markNotIncome(member, loan.id, true)).toEqual({ ok: true, count: 1 });
    expect(await expenses.markNotIncome(member, loan.id, true)).toEqual({ ok: true, count: 1 });
    const marked = await expenses.expensesView(member.store, thisMonth, today);
    expect(marked.moneyIn.find((l) => l.id === loan.id)?.why).toBe("not_income");
    expect(marked.moneyLeft?.inMinor).toBe(1_000_000);
    expect(await expenses.markNotIncome(member, loan.id, false)).toEqual({ ok: true, count: 1 });
    expect((await expenses.expensesView(member.store, thisMonth, today)).moneyLeft?.inMinor).toBe(6_000_000);
    await expenses.markNotIncome(member, loan.id, true);

    // Only a payment in can be marked, and only the store's own.
    const rema = view.expenses.find((e) => e.payee.includes("Rema"))!;
    expect(await expenses.markNotIncome(member, rema.bankLineId!, true)).toEqual({ ok: false, problem: "not_found" });
    const other = await storeWithBooks("exp-left-other");
    expect(await expenses.markNotIncome(other.member, loan.id, false)).toEqual({ ok: false, problem: "not_found" });
    expect((await expenses.expensesView(other.member.store, thisMonth, today)).moneyLeft).toBeNull();

    // A supplier's bill due this month is in the forecast until it is paid.
    const files = new Map<string, Uint8Array>();
    const storage = {
      upload: async (path: string, bytes: Uint8Array) => (files.has(path) ? false : (files.set(path, bytes), true)),
      download: async (path: string) => files.get(path) ?? null,
      remove: async () => true,
    };
    const bill = await addBill(
      member,
      { supplier: "Regnskapsbyrå AS", issuedOn: "2026-11-15", dueOn: "2026-11-28", totalMinor: 750_000, kind: "accounting", vatRate: 25 },
      { name: "faktura.pdf", bytes: new TextEncoder().encode("%PDF-1.7\n%%EOF\n") },
      { storage },
    );
    expect(bill).toMatchObject({ ok: true });
    const withBill = await expenses.expensesView(member.store, thisMonth, today);
    expect(withBill.bills.map((b) => [b.category, b.amountMinor, b.dueOn])).toEqual([["accounting", 750_000, "2026-11-28"]]);
    expect(withBill.overview.total.billsDueMinor).toBe(750_000);
    expect(withBill.overview.lines.find((l) => l.category === "accounting")?.forecastMinor).toBe(750_000);
    // A month that is over takes no bill.
    expect((await expenses.expensesView(member.store, { year: 2026, month: 10 }, today)).overview.total.billsDueMinor).toBe(0);

    const actions = (await db().execute<Row>(sql`select action from commerce.audit_log where store_id = ${storeId}::uuid and action in ('expenses.not_income', 'expenses.income_counted')`)).map((r) => r.action);
    expect(actions.filter((a) => a === "expenses.not_income")).toHaveLength(3);
    expect(actions.filter((a) => a === "expenses.income_counted")).toHaveLength(1);
  });
});

describe("Expenses' heads-ups on Home (D954)", () => {
  it("tells the owner a category over its budget and a late regular expense, and Home asks only stores that keep a budget or a regular one", async () => {
    const { member } = await storeWithBooks("exp-home");
    const quiet = await storeWithBooks("exp-home-quiet");
    // Home reads the month it is now, in the store's time zone.
    const now = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Oslo" });
    const year = Number(now.slice(0, 4));
    const month = Number(now.slice(5, 7));
    const firstOfMonth = `${now.slice(0, 8)}01`;
    await importBankStatement(member, { name: "konto.xml", bytes: statement([entry("h1", firstOfMonth, "500.00", "Varekjøp *4321 Rema 1000 Tønsberg")]) });
    const first = await expenses.expensesView(member.store, { year, month }, now);
    await expenses.sortGroup(member, first.groups[0].words, "meals", []);
    const months = Array.from({ length: 12 }, (_, i) => (i === month - 1 ? 10_000 : 0));
    expect(await expenses.saveExpenseBudget(member, year, "meals", months, "NOK")).toMatchObject({ ok: true });
    // Rent from four months back that the bank never charged: late.
    const started = new Date(Date.UTC(year, month - 5, 1)).toISOString().slice(0, 10);
    await expenses.saveRegular(member, { name: "Office rent", matchText: "Kontorhuset", category: "rent", every: "month", amountMinor: 1_200_000, startedOn: started, vat: "usual" }, "NOK");

    const items = await expenseAttention(
      [
        { id: member.store.id, slug: member.store.slug },
        { id: quiet.member.store.id, slug: quiet.member.store.slug },
      ],
      "en",
    );
    expect(items.has(quiet.member.store.id)).toBe(false);
    const mine = items.get(member.store.id)!;
    expect(mine.map((i) => [i.href.replace(member.store.slug, "S"), Boolean(i.urgent)])).toEqual([
      ["/admin/account/expenses/s/S", true],
      ["/admin/account/expenses/s/S/regular", false],
    ]);
    expect(mine[0].text).toMatch(/: Meals .* is over its budget this month$/);
    expect(mine[1].text).toMatch(/: Office rent has not been charged when it usually is$/);

    // Home's own query finds the store that keeps Expenses and leaves the quiet one out.
    const owner = { id: member.account.id, email: "o@example.com", name: "O", platformAdmin: false } as Account;
    const home = await controlCenter(owner, member.store.slug);
    expect(home.stores[0].expenses?.map((i) => i.href.replace(member.store.slug, "S"))).toEqual(["/admin/account/expenses/s/S", "/admin/account/expenses/s/S/regular"]);
    const quietOwner = { id: quiet.member.account.id, email: "q@example.com", name: "Q", platformAdmin: false } as Account;
    expect((await controlCenter(quietOwner, quiet.member.store.slug)).stores[0].expenses).toBeUndefined();
  });
});

describe("The AI manager's Expenses tools (D954)", () => {
  it("adds an expense the owner names, lists a category's spending and tells how the month stands, the owner's alone", async () => {
    const { member } = await storeWithBooks("exp-tools");
    const store = (await getStore(member.store.slug))!;
    const ctx = { account: { id: member.account.id, email: "o@example.com", name: "O", platformAdmin: false } as Account, store };
    const now = new Date().toLocaleDateString("en-CA", { timeZone: store.timeZone });
    const year = Number(now.slice(0, 4));
    const month = Number(now.slice(5, 7));

    const added = await tools.addExpenseTool(ctx, { amount: "349", category: "meals", payee: "Lunch at Peppes" });
    expect(added.done).toMatch(/^Added .*349.* to Meals( and entertainment)?.*: Lunch at Peppes, paid \d{4}-\d{2}-\d{2}\. It counts in Expenses now\.$/);
    await expect(tools.addExpenseTool(ctx, { amount: "abc", category: "meals", payee: "Lunch" })).rejects.toThrow(/the amount/);
    // In another currency (D1009): converted at the ECB rate of its day, which is said; one without a rate is refused.
    await db().execute(sql`insert into commerce.ecb_reference_rates (rate_date, currency, rate) values ('2023-03-03', 'USD', 1.0615), ('2023-03-03', 'NOK', 11.0145) on conflict do nothing`);
    const [usd, nok] = await Promise.all(
      ["USD", "NOK"].map(async (c) => String((await db().execute<Row>(sql`select rate::text as rate from commerce.ecb_reference_rates where rate_date = '2023-03-03' and currency = ${c}`))[0].rate)),
    );
    const { convertPaid } = await import("@/lib/expense-currency");
    const want = convertPaid(2_000, { rateOn: "2023-03-03", paidPerEur: usd.replace(/0+$/, ""), bookPerEur: nok.replace(/0+$/, "") }, { paid: 2, book: 2 });
    const abroad = await tools.addExpenseTool(ctx, { amount: "20", currency: "usd", category: "software", payee: "Vercel", date: "2023-03-04" });
    expect(abroad.done).toMatch(/^Added .*20.* \(.* at the ECB rate of 2023-03-03, .* NOK per USD\) to Software/);
    const [row] = await db().execute<Row>(sql`select amount_minor, paid_minor, paid_currency, rate_on::text as rate_on from commerce.expenses where store_id = ${member.store.id}::uuid and payee = 'Vercel'`);
    expect(row).toMatchObject({ paid_currency: "USD", rate_on: "2023-03-03" });
    expect(Number(row.amount_minor)).toBe(want.amountMinor);
    expect(Number(row.paid_minor)).toBe(2_000);
    await expect(tools.addExpenseTool(ctx, { amount: "20", currency: "XYZ", category: "software", payee: "x" })).rejects.toThrow(/the currency \(one of/);
    // Someone who is not the store's owner adds nothing.
    const stranger = { ...ctx, account: { ...ctx.account, id: "00000000-0000-4000-8000-000000000000" } };
    await expect(tools.addExpenseTool(stranger, { amount: "10", category: "meals", payee: "Coffee" })).rejects.toThrow(/Only an owner/);

    const listed = await tools.listExpensesTool(ctx, { category: "meals" });
    expect(listed.count).toBe(1);
    expect(listed.expenses[0]).toMatchObject({ day: now, paid_to: "Lunch at Peppes" });
    expect(listed.total).toMatch(/349/);
    expect((await tools.listExpensesTool(ctx, { category: "software" })).count).toBe(0);

    const months = Array.from({ length: 12 }, (_, i) => (i === month - 1 ? 20_000 : 0));
    expect(await expenses.saveExpenseBudget(member, year, "meals", months, "NOK")).toMatchObject({ ok: true });
    const overview = await tools.expensesOverviewTool(ctx, {});
    expect(overview.standing).toMatch(/^Over the budget by .*149/);
    expect(overview.categories.find((c) => c.category.startsWith("Meals"))?.standing).toBe("over");
    expect(overview.money_in).toMatch(/no payment in yet/);
    expect(overview.link).toBe(`/admin/account/expenses/s/${store.slug}?month=${now.slice(0, 7)}`);
    // A whole year reads the same way.
    expect((await tools.expensesOverviewTool(ctx, { period: String(year) })).period).toBe(`the year ${year}`);

    const actions = (await db().execute<Row>(sql`select action from commerce.audit_log where store_id = ${member.store.id}::uuid and action = 'expenses.expense_added'`)).length;
    // Lunch, and the expense paid in dollars.
    expect(actions).toBe(2);
  });
});

describe("Changing Expenses (D956)", () => {
  it("changes an expense added by hand whole and one from the bank its category and note, and deletes a regular expense typed wrong", async () => {
    const { storeId, member } = await storeWithBooks("chg");
    await importBankStatement(member, {
      name: "konto.xml",
      bytes: statement([entry("cf1", "2026-11-03", "1339.00", "Giro 6221 Viken Fiber AS Efaktura"), entry("cf2", "2026-10-03", "1339.00", "Giro 6220 Viken Fiber AS Efaktura")]),
    });
    const added = await expenses.addExpense(member, { day: "2026-11-05", amountMinor: 34_900, category: "meals", payee: "Lunch", note: null }, "NOK");
    expect(await expenses.changeExpense(member, added.id, { day: "2026-11-06", amountMinor: 39_900, category: "office", payee: "Clas Ohlson", note: "Cables" }, "NOK")).toEqual({ ok: true });
    const [typed] = await db().execute<Row>(sql`select spent_on::text as day, amount_minor, category, payee, note from commerce.expenses where id = ${added.id}::uuid`);
    expect(typed).toMatchObject({ day: "2026-11-06", category: "office", payee: "Clas Ohlson", note: "Cables" });
    expect(Number(typed.amount_minor)).toBe(39_900);

    // The fibre sorted by a rule, then one payment of it given a note: it is the owner's own now, its amount the bank's.
    const view = await expenses.expensesView(member.store, thisMonth, today);
    const fibre = view.groups.find((g) => g.payee === "Viken Fiber AS")!;
    await expenses.sortGroup(member, fibre.words, "phone", []);
    const line = fibre.lines.find((l) => l.day === "2026-11-03")!;
    expect(await expenses.sortLine(member, line.id, "phone", "Office line")).toEqual({ ok: true, count: 1 });
    const after = await expenses.expensesView(member.store, thisMonth, today);
    const own = after.expenses.find((e) => e.bankLineId === line.id)!;
    expect(own).toMatchObject({ by: "own", category: "phone", note: "Office line", amountMinor: 133_900 });
    // A rule's sort again keeps the note; the bank's amount, day and payee are not the form's to change.
    await expenses.sortLine(member, line.id, "software");
    expect((await expenses.expensesView(member.store, thisMonth, today)).expenses.find((e) => e.bankLineId === line.id)).toMatchObject({ category: "software", note: "Office line" });
    expect(await expenses.changeExpense(member, own.id, { day: "2026-11-01", amountMinor: 1, category: "phone", payee: "X", note: null }, "NOK")).toEqual({ ok: false, problem: "not_found" });
    expect(await expenses.changeExpenseCategory(member, own.id, "phone", null)).toEqual({ ok: true });
    expect((await expenses.expensesView(member.store, thisMonth, today)).expenses.find((e) => e.id === own.id)).toMatchObject({ category: "phone", note: null });

    // A regular expense typed wrong is deleted, the store's own only.
    const regular = await expenses.saveRegular(member, { name: "Fibre", matchText: "viken fiber", category: "phone", every: "month", amountMinor: 133_900, startedOn: "2026-09-01", vat: "usual" }, "NOK");
    if (!regular.ok) throw new Error("no regular expense");
    const { member: stranger } = await storeWithBooks("chg-other");
    expect(await expenses.removeRegular(stranger, regular.id)).toEqual({ ok: false, problem: "not_found" });
    expect(await expenses.removeRegular(member, regular.id)).toEqual({ ok: true });
    expect(await expenses.removeRegular(member, regular.id)).toEqual({ ok: false, problem: "not_found" });
    const [audited] = await db().execute<Row>(sql`
      select count(*)::int as n from commerce.audit_log where store_id = ${storeId}::uuid and action in ('expenses.expense_changed', 'expenses.regular_removed')`);
    expect(audited.n).toBe(3);
  });

  it("makes a category's budget of its items, keeps it over a typed amount and last year's, and the items go with the budget", async () => {
    const { storeId, member } = await storeWithBooks("items");
    const budget = async (category: string) => (await expenses.expenseBudgets(storeId, 2027)).find((b) => b.category === category)?.months ?? null;
    const shopify = { category: "software" as const, name: "Shopify", amountMinor: 42_900, every: "month" as const, paidMonth: null };
    expect(await expenses.saveBudgetItem(member, 2027, shopify, "NOK")).toEqual({ ok: true });
    expect(await expenses.saveBudgetItem(member, 2027, { category: "software", name: "Figma", amountMinor: 180_000, every: "year", paidMonth: 3 }, "NOK")).toEqual({ ok: true });
    expect((await budget("software"))!.slice(0, 4)).toEqual([42_900, 42_900, 222_900, 42_900]);
    expect(await expenses.saveExpenseBudget(member, 2027, "software", Array(12).fill(1000), "NOK")).toEqual({ ok: false, problem: "items" });

    // Figma moves to Office: each category is the sum of its own.
    const items = await expenses.expenseBudgetItems(storeId, 2027);
    expect(items.map((i) => [i.category, i.name])).toEqual([
      ["software", "Figma"],
      ["software", "Shopify"],
    ]);
    const figma = items.find((i) => i.name === "Figma")!;
    expect(await expenses.saveBudgetItem(member, 2027, { ...figma, category: "office" }, "NOK", figma.id)).toEqual({ ok: true });
    expect(await budget("software")).toEqual(Array(12).fill(42_900));
    expect((await budget("office"))![2]).toBe(180_000);

    // The last item gone, the category has no budget.
    const shop = (await expenses.expenseBudgetItems(storeId, 2027)).find((i) => i.name === "Shopify")!;
    expect(await expenses.removeBudgetItem(member, shop.id, "NOK")).toEqual({ ok: true });
    expect(await budget("software")).toBeNull();
    expect(await expenses.removeBudgetItem(member, shop.id, "NOK")).toEqual({ ok: false, problem: "not_found" });

    // Last year's spending makes the rest, never a category made of items.
    await expenses.addExpense(member, { day: "2026-10-05", amountMinor: 60_000, category: "office", payee: "Clas Ohlson", note: null }, "NOK");
    await expenses.addExpense(member, { day: "2026-10-06", amountMinor: 30_000, category: "meals", payee: "Lunch", note: null }, "NOK");
    expect(await expenses.makeExpenseBudget(member, 2027, today)).toMatchObject({ ok: true });
    expect((await budget("office"))![2]).toBe(180_000);
    expect(await budget("meals")).not.toBeNull();

    // Removing the category's budget takes its items with it.
    expect(await expenses.saveExpenseBudget(member, 2027, "office", Array(12).fill(0), "NOK")).toEqual({ ok: true });
    expect(await expenses.expenseBudgetItems(storeId, 2027)).toEqual([]);
  });

  it("keeps a statement uploaded in Expenses without books once, and the books take its lines over when they open", async () => {
    const { storeId, member } = await storeWithoutBooks("upload");
    const file = { name: "konto.xml", bytes: statement([entry("u1", "2026-11-03", "1339.00", "Giro 1 Viken Fiber AS Efaktura"), entry("u2", "2026-11-14", "89.00", "Varekjøp *4321 Rema 1000 Tønsberg"), entry("u3", "2026-11-15", "5000.00", "Innbetaling Kunde AS", "CRDT")]) };
    expect(await importExpenseStatement(member, file, "NOK")).toEqual({ ok: true, lines: 3, newLines: 3, books: false });
    expect(await importExpenseStatement(member, file, "NOK")).toEqual({ ok: true, lines: 3, newLines: 0, books: false });
    expect(await importExpenseStatement(member, file, "EUR")).toEqual({ ok: false, problem: "expense_currency", currency: "NOK" });

    const view = await expenses.expensesView(member.store, thisMonth, today);
    expect(view.currency).toBe("NOK");
    expect(view.groups.map((g) => g.payee).sort()).toEqual(["Rema Tønsberg", "Viken Fiber AS"]);
    expect(view.moneyLeft).not.toBeNull();
    const rema = view.groups.find((g) => g.payee === "Rema Tønsberg")!.lines[0];
    await expenses.sortLine(member, rema.id, "meals", "Team lunch");

    // The books open and the same statement is uploaded: the lines are theirs now, the same rows, Rema still sorted.
    const [book] = await db().execute<Row>(sql`
      insert into commerce.ledger_books (store_id, legal_name, country, currency, opened_on, opened_by)
      values (${storeId}::uuid, 'Up AS', 'NO', 'NOK', '2025-08-01', ${member.account.id}::uuid) returning id`);
    await db().execute(sql`
      insert into commerce.ledger_accounts (store_id, book_id, number, name, standard, kind)
      values (${storeId}::uuid, ${String(book.id)}::uuid, 1920, 'Bank', '1920', 'asset')`);
    expect(await importExpenseStatement(member, file, "NOK")).toEqual({ ok: true, lines: 3, newLines: 3, books: true });
    const [lines] = await db().execute<Row>(sql`
      select count(*)::int as n, count(*) filter (where book_id = ${String(book.id)}::uuid and ledger_account = 1920)::int as booked
        from commerce.bank_lines where store_id = ${storeId}::uuid`);
    expect(lines).toEqual({ n: 3, booked: 3 });
    expect((await expenses.expensesView(member.store, thisMonth, today)).expenses.find((e) => e.bankLineId === rema.id)).toMatchObject({ category: "meals", note: "Team lunch" });
  });
});
