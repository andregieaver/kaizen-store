import "server-only";

import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { INBOX_DAYS } from "@/lib/books-inbox";
import { placeReceipts, type Receipt, type ReceiptPlaces } from "@/lib/expense-receipts";
import type { BankOut, OwnExpense } from "@/lib/expenses";
import type { Chargeable } from "@/lib/recurring-costs";

import { audit, type Membership } from "./auth";
import { booksAddressOf } from "./books-inbox";
import type { ExpenseInput } from "./expenses";
import { owned } from "./owned";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Receipts in Expenses (D957, `src/lib/expense-receipts.ts`): the documents waiting in the books' inbox (D504), mailed to the store's books
 * address or fetched from a vendor (`src/server/vendor-bills.ts`), placed on their payments, and an expense added from one that has none.
 * Owners only, as all of Expenses; a document is read through `readInboxDocument()`, set aside through `dismissInboxDocument()`.
 */

const RECEIPT = z.object({
  id: col.uuid,
  received_on: col.text,
  from_address: col.text,
  subject: col.textOrNull,
  file_name: col.text,
  source: col.text,
  document_number: col.textOrNull,
  amount_minor: col.minorOrNull,
  currency: z.string().nullable(),
  expense_id: z.uuid().nullable(),
});

/** The documents waiting in the store's inbox, as Expenses reads them, the newest first. */
export async function expenseReceipts(storeId: string, timeZone: string): Promise<Receipt[]> {
  const rows = await typedRows(
    RECEIPT,
    sql`select id, (received_at at time zone ${timeZone})::date::text as received_on, from_address, subject, file_name, source, document_number,
               amount_minor, currency, expense_id
          from commerce.books_inbox where ${owned(storeId)} and status = 'waiting' order by received_at desc, id limit 200`,
  );
  return rows.map((r) => ({
    id: r.id,
    receivedOn: r.received_on,
    from: r.from_address,
    subject: r.subject,
    fileName: r.file_name,
    source: r.source === "vercel" ? "vercel" : "email",
    number: r.document_number,
    amountMinor: r.amount_minor,
    currency: r.currency?.trim() ?? null,
    expenseId: r.expense_id,
  }));
}

const LINE = z.object({ id: col.uuid, day: col.text, amount_minor: col.minor, currency: col.currency, text: col.text, counterparty: col.textOrNull, reference: col.textOrNull });

const shift = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The bank's payments out from `INBOX_DAYS` before the oldest receipt to as many after the newest: the only ones a receipt can be on. */
async function linesAround(storeId: string, receipts: readonly Receipt[]): Promise<BankOut[]> {
  if (receipts.length === 0) return [];
  const days = receipts.map((r) => r.receivedOn).sort();
  const rows = await typedRows(
    LINE,
    sql`select id, booked_on::text as day, amount_minor, currency, text, counterparty, reference from commerce.bank_lines
         where ${owned(storeId)} and amount_minor < 0 and booked_on between ${shift(days[0], -INBOX_DAYS)}::date and ${shift(days.at(-1)!, INBOX_DAYS)}::date
         order by booked_on desc, id`,
  );
  return rows.map((r) => ({ id: r.id, day: r.day, amountMinor: r.amount_minor, currency: r.currency, text: r.text, counterparty: r.counterparty, reference: r.reference }));
}

/** The store's receipts placed (`placeReceipts()`), with the address to forward them to (null while receiving mail is not set up). */
export async function receiptsOf(
  store: Membership["store"],
  regulars: readonly Chargeable[],
  own: readonly Pick<OwnExpense, "id" | "bankLineId">[],
): Promise<ReceiptPlaces & { address: string | null; all: Receipt[] }> {
  const [address, receipts] = await Promise.all([booksAddressOf(store.id), expenseReceipts(store.id, store.timeZone)]);
  const lines = await linesAround(store.id, receipts);
  const withReceipt = new Set(receipts.flatMap((r) => (r.expenseId ? [r.expenseId] : [])));
  const tied = new Set(own.flatMap((e) => (e.bankLineId && withReceipt.has(e.id) ? [e.bankLineId] : [])));
  return { ...placeReceipts(receipts, lines, regulars, tied), address, all: receipts };
}

/**
 * Adds an expense from a receipt no payment has (one paid by card abroad, or from an account Books does not have): the expense as the form
 * says, in the store's currency, and the receipt tied to it, in one transaction. Refused when the receipt is another store's, used, set aside
 * or tied already. Audited.
 */
export async function addExpenseFromReceipt(member: Membership, receiptId: string, input: ExpenseInput, currency: string): Promise<{ ok: true; id: string } | { ok: false }> {
  if (!z.uuid().safeParse(receiptId).success) return { ok: false };
  const storeId = member.store.id;
  const id = randomUUID();
  const done = await db().transaction(async (tx) => {
    const free = await typedRow(
      z.object({ id: col.uuid }),
      sql`select id from commerce.books_inbox
           where store_id = ${storeId}::uuid and id = ${receiptId}::uuid and status = 'waiting' and expense_id is null for update`,
      tx,
    );
    if (!free) return false;
    await tx.execute(sql`
      insert into commerce.expenses (id, store_id, spent_on, amount_minor, currency, category, payee, note, created_by)
      values (${id}::uuid, ${storeId}::uuid, ${input.day}::date, ${input.amountMinor}, ${currency}, ${input.category}, ${input.payee}, ${input.note},
              ${member.account.id}::uuid)`);
    await tx.execute(sql`update commerce.books_inbox set expense_id = ${id}::uuid where store_id = ${storeId}::uuid and id = ${receiptId}::uuid`);
    return true;
  });
  if (!done) return { ok: false };
  await audit(member.account.id, storeId, "expenses.receipt_added", { expenseId: id, documentId: receiptId, category: input.category, amountMinor: input.amountMinor });
  return { ok: true, id };
}
