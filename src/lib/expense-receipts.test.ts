import { describe, expect, it } from "vitest";

import { placeReceipts, receiptPayee, receiptTitle, type Receipt } from "./expense-receipts";
import type { BankOut } from "./expenses";

const receipt = (o: Partial<Receipt> & Pick<Receipt, "id">): Receipt => ({
  receivedOn: "2026-12-02",
  from: "billing@example.com",
  subject: null,
  fileName: "invoice.pdf",
  source: "email",
  number: null,
  amountMinor: null,
  currency: null,
  expenseId: null,
  ...o,
});

const line = (o: Partial<BankOut> & Pick<BankOut, "id">): BankOut => ({ day: "2026-12-03", amountMinor: -21_900, currency: "NOK", text: "", counterparty: null, reference: null, ...o });

describe("placeReceipts", () => {
  const vercel = receipt({ id: "r-vercel", from: "Vercel", subject: "Vercel invoice VC-1001", source: "vercel", number: "VC-1001", amountMinor: 2000, currency: "USD" });
  const supabase = receipt({ id: "r-supabase", from: '"Supabase" <billing@supabase.io>', subject: "Your Supabase receipt", receivedOn: "2026-12-05" });
  const lone = receipt({ id: "r-lone", from: "shop@example.org", subject: "Order 123", receivedOn: "2026-12-04" });

  it("puts a receipt on its payment by its words, never by its amount, and keeps the rest waiting", () => {
    const lines = [line({ id: "l-vercel", text: "VERCEL INC. SAN FRANCISCO", amountMinor: -21_900 }), line({ id: "l-supabase", day: "2026-12-06", text: "SUPABASE PRO", amountMinor: -27_000 })];
    const places = placeReceipts([vercel, supabase, lone], lines, []);
    expect(places.byLine.get("l-vercel")?.id).toBe("r-vercel");
    expect(places.byLine.get("l-supabase")?.id).toBe("r-supabase");
    // Newest payment first, with what left the bank and who it went to.
    expect(places.onPayments.map((p) => [p.lineId, p.amountMinor])).toEqual([
      ["l-supabase", 27_000],
      ["l-vercel", 21_900],
    ]);
    expect(places.waiting.map((r) => r.id)).toEqual(["r-lone"]);
  });

  it("gives a receipt added as an expense to that expense, and its payment to no other receipt", () => {
    const tied = receipt({ ...vercel, id: "r-tied", expenseId: "e-1" });
    const places = placeReceipts([tied, vercel], [line({ id: "l-vercel", text: "VERCEL INC" })], [], new Set(["l-vercel"]));
    expect(places.byExpense.get("e-1")?.id).toBe("r-tied");
    expect(places.byLine.size).toBe(0);
    expect(places.waiting.map((r) => r.id)).toEqual(["r-vercel"]);
  });

  it("matches a regular expense's words, and nothing more than ten days away or paid in", () => {
    const claude = receipt({ id: "r-claude", from: "Anthropic <invoice@mail.anthropic.com>", subject: "Your receipt from Anthropic" });
    const regulars = [{ matchText: "anthropic", startedOn: "2026-01-01", endedOn: null, amountMinor: 22_000 }];
    const card = line({ id: "l-card", text: "VISA 1234 ANTHROPIC CLAUDE.AI" });
    expect(placeReceipts([claude], [card], regulars).byLine.get("l-card")?.id).toBe("r-claude");
    expect(placeReceipts([claude], [{ ...card, day: "2026-12-20" }], regulars).waiting.map((r) => r.id)).toEqual(["r-claude"]);
    expect(placeReceipts([claude], [{ ...card, amountMinor: 22_000 }], regulars).waiting.map((r) => r.id)).toEqual(["r-claude"]);
  });
});

describe("a receipt's words", () => {
  it("is called by its subject, else its file", () => {
    expect(receiptTitle({ subject: " Vercel invoice VC-1001 ", fileName: "a.pdf" })).toBe("Vercel invoice VC-1001");
    expect(receiptTitle({ subject: null, fileName: "a.pdf" })).toBe("a.pdf");
  });

  it("is paid to its vendor, else to the name the sender gave", () => {
    expect(receiptPayee({ source: "vercel", from: "Vercel" })).toBe("Vercel");
    expect(receiptPayee({ source: "email", from: '"Supabase" <billing@supabase.io>' })).toBe("Supabase");
    expect(receiptPayee({ source: "email", from: "Fly Ltd <ap@fly.example>" })).toBe("Fly Ltd");
    expect(receiptPayee({ source: "email", from: "ap@fly.example" })).toBe("ap@fly.example");
  });
});
