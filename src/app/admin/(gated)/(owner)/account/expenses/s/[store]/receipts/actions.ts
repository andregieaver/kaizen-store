"use server";

import type { FormState } from "@/components/admin/action-form";
import { countWords, fillWords } from "@/lib/admin-fill";
import { expenseInputOf } from "@/lib/expenses-form";
import { isVendor, VENDOR_NAMES, type Vendor } from "@/lib/vendor-bills";
import { parseMoneyText } from "@/lib/work-calc";
import { dismissInboxDocument } from "@/server/books-inbox";
import { addExpenseFromReceipt } from "@/server/expense-receipts";
import { expenseCurrency } from "@/server/expenses";
import { connectVendor, disconnectVendor, syncNow, type ConnectProblem } from "@/server/vendor-bills";

import { asOwner, done, fields, refused, type ExpensesWords } from "../answers";

/**
 * Receipts' actions in Expenses (D957): connecting a vendor with a key, fetching it now, disconnecting it, adding an expense from a receipt
 * no payment has, and setting a receipt aside. Each runs for the store's owner only, through `storeAction()`, and answers in the owner's
 * language; a key never comes back in an answer.
 */

type Words = ExpensesWords;

const text = (formData: FormData, name: string): string => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

const problemText = (problem: ConnectProblem, vendor: Vendor, w: Words): string => fillWords(w.receipts.problem[problem], { vendor: VENDOR_NAMES[vendor] });

/** Connects a vendor with the key pasted, or replaces its key; Vercel's first invoices are fetched at once. */
export async function connectVendorAction(slug: string, vendor: string, _state: FormState, formData: FormData): Promise<FormState> {
  return asOwner(slug, "expenses.vendor_connect", async (member, w) => {
    if (!isVendor(vendor)) return refused([w.problems.not_found]);
    const result = await connectVendor(member, vendor, text(formData, "key"), text(formData, "team"));
    if (!result.ok) return refused([problemText(result.problem, vendor, w)]);
    return done(vendor === "vercel" ? countWords(result.kept, w.receipts.connectedNow) : w.receipts.connectedSpend);
  });
}

/** *Fetch now*: the vendor read at once, as the scheduled run would. */
export async function fetchNowAction(slug: string, vendor: string): Promise<FormState> {
  return asOwner(slug, "expenses.vendor_fetch", async (member, w) => {
    if (!isVendor(vendor)) return refused([w.problems.not_found]);
    const read = await syncNow(member, vendor);
    if (!read) return refused([w.problems.not_found]);
    if (read.problem) return refused([problemText(read.problem, vendor, w)]);
    return done(read.kept > 0 ? countWords(read.kept, w.receipts.fetched) : w.receipts.nothingNew);
  });
}

/** Disconnects a vendor: its key goes, the invoices it fetched stay. */
export async function disconnectVendorAction(slug: string, vendor: string): Promise<FormState> {
  return asOwner(slug, "expenses.vendor_disconnect", async (member, w) => {
    if (!isVendor(vendor) || !(await disconnectVendor(member, vendor))) return refused([w.problems.not_found]);
    return done(w.receipts.disconnected);
  });
}

/** Adds an expense from a receipt no payment has, as the form says, with the receipt on it. */
export async function addFromReceiptAction(slug: string, receiptId: string, _state: FormState, formData: FormData): Promise<FormState> {
  return asOwner(slug, "expenses.receipt_add", async (member, w) => {
    const currency = await expenseCurrency(member.store);
    const parsed = expenseInputOf(fields(formData), currency, parseMoneyText);
    if (!parsed.ok) return refused(parsed.problems.map((p) => w.problems[p]));
    const added = await addExpenseFromReceipt(member, receiptId, parsed.input, currency);
    return added.ok ? done(w.receipts.added) : refused([w.problems.not_found]);
  });
}

/** Sets a receipt aside: not one of the business's, its file gone (the books' inbox's *Not for the books*). */
export async function setAsideAction(slug: string, receiptId: string): Promise<FormState> {
  return asOwner(slug, "expenses.receipt_set_aside", async (member, w) => {
    return (await dismissInboxDocument(member, receiptId)) ? done(w.receipts.setAsideDone) : refused([w.problems.not_found]);
  });
}
