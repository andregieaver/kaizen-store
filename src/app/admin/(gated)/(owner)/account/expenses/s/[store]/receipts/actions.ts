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
 * Receipts' one action in Expenses (D957): connecting a vendor with a key, fetching it now, disconnecting it, adding an expense from a
 * receipt no payment has, and setting a receipt aside, the step bound by the form. One action and not five, as every action is an entry
 * of the server-reference manifest (`scripts/route-budget.mjs`). Each step runs for the store's owner only, through `storeAction()`, and
 * answers in the owner's language; a key never comes back in an answer.
 */

/** What a Receipts form does: a step with a vendor, or with a receipt. */
export type ReceiptsStep = { do: "connect" | "fetch" | "disconnect"; vendor: Vendor } | { do: "add" | "aside"; receipt: string };

type Words = ExpensesWords;

const AUDIT = {
  connect: "expenses.vendor_connect",
  fetch: "expenses.vendor_fetch",
  disconnect: "expenses.vendor_disconnect",
  add: "expenses.receipt_add",
  aside: "expenses.receipt_set_aside",
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The bound step read again as it came: anything else is no step. */
function stepOf(value: unknown): ReceiptsStep | null {
  if (typeof value !== "object" || value === null) return null;
  const { do: step, vendor, receipt } = value as Record<string, unknown>;
  if ((step === "connect" || step === "fetch" || step === "disconnect") && typeof vendor === "string" && isVendor(vendor)) return { do: step, vendor };
  if ((step === "add" || step === "aside") && typeof receipt === "string" && UUID.test(receipt)) return { do: step, receipt };
  return null;
}

const text = (formData: FormData, name: string): string => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

const problemText = (problem: ConnectProblem, vendor: Vendor, w: Words): string => fillWords(w.receipts.problem[problem], { vendor: VENDOR_NAMES[vendor] });

export async function receiptsAction(slug: string, bound: ReceiptsStep, _state: FormState, formData: FormData): Promise<FormState> {
  const step = stepOf(bound);
  return asOwner(slug, step ? AUDIT[step.do] : "expenses.receipts", async (member, w) => {
    if (!step) return refused([w.problems.not_found]);
    switch (step.do) {
      // Connects a vendor with the key pasted, or replaces its key; Vercel's first invoices are fetched at once.
      case "connect": {
        const result = await connectVendor(member, step.vendor, text(formData, "key"), text(formData, "team"));
        if (!result.ok) return refused([problemText(result.problem, step.vendor, w)]);
        return done(step.vendor === "vercel" ? countWords(result.kept, w.receipts.connectedNow) : w.receipts.connectedSpend);
      }
      // *Fetch now*: the vendor read at once, as the scheduled run would.
      case "fetch": {
        const read = await syncNow(member, step.vendor);
        if (!read) return refused([w.problems.not_found]);
        if (read.problem) return refused([problemText(read.problem, step.vendor, w)]);
        return done(read.kept > 0 ? countWords(read.kept, w.receipts.fetched) : w.receipts.nothingNew);
      }
      // Its key goes, the invoices it fetched stay.
      case "disconnect":
        return (await disconnectVendor(member, step.vendor)) ? done(w.receipts.disconnected) : refused([w.problems.not_found]);
      // An expense from a receipt no payment has, as the form says, with the receipt on it.
      case "add": {
        const currency = await expenseCurrency(member.store);
        const parsed = expenseInputOf(fields(formData), currency, parseMoneyText);
        if (!parsed.ok) return refused(parsed.problems.map((p) => w.problems[p]));
        const added = await addExpenseFromReceipt(member, step.receipt, parsed.input, currency);
        return added.ok ? done(w.receipts.added) : refused([w.problems.not_found]);
      }
      // Not one of the business's: its file gone (the books' inbox's *Not for the books*).
      case "aside":
        return (await dismissInboxDocument(member, step.receipt)) ? done(w.receipts.setAsideDone) : refused([w.problems.not_found]);
    }
  });
}
