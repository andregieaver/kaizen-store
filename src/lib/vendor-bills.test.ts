import { describe, expect, it } from "vitest";

import {
  anthropicCostPage,
  anthropicSpendOf,
  decimalToMinor,
  decimalUnits,
  isVercelTeam,
  keyProblem,
  lastDayOf,
  monthOf,
  problemOfStatus,
  projectedMinor,
  vercelInvoiceOf,
  vercelInvoicePage,
  vercelSpendOf,
} from "./vendor-bills";

describe("keys and teams", () => {
  it("takes a token as pasted, and only an Admin key for Anthropic", () => {
    expect(keyProblem("vercel", "vcp_0123456789abcdefABCDEF")).toBeNull();
    expect(keyProblem("vercel", "short")).toBe("key");
    expect(keyProblem("vercel", "vcp_0123456789 abcdef")).toBe("key");
    expect(keyProblem("anthropic", "sk-ant-admin01-0123456789abcdef")).toBeNull();
    expect(keyProblem("anthropic", "sk-ant-api03-0123456789abcdef")).toBe("key");
  });

  it("knows a Vercel team's id", () => {
    expect(isVercelTeam("team_abc123XYZ")).toBe(true);
    expect(isVercelTeam("team_")).toBe(false);
    expect(isVercelTeam("abc123")).toBe(false);
    expect(isVercelTeam("team_abc-123")).toBe(false);
  });
});

describe("decimal amounts", () => {
  it("reads text and numbers in whole units, half away from nought", () => {
    expect(decimalUnits("10.5", 2)).toBe(1050);
    expect(decimalUnits("0.000123", 6)).toBe(123);
    expect(decimalUnits(20, 2)).toBe(2000);
    expect(decimalUnits(0.1, 2)).toBe(10);
    expect(decimalUnits("1.005", 2)).toBe(101);
    expect(decimalUnits("-1.005", 2)).toBe(-101);
    expect(decimalUnits("41280.000000", 6)).toBe(41_280_000_000);
  });

  it("refuses what is not a plain decimal, or past what a number holds exactly", () => {
    expect(decimalUnits("1e3", 2)).toBeNull();
    expect(decimalUnits("12,50", 2)).toBeNull();
    expect(decimalUnits(null, 2)).toBeNull();
    expect(decimalUnits(Number.NaN, 2)).toBeNull();
    expect(decimalUnits("999999999999999", 6)).toBeNull();
  });

  it("counts in the currency's minor units", () => {
    expect(decimalToMinor("20.00", "USD")).toBe(2000);
    expect(decimalToMinor("1500", "JPY")).toBeNull();
  });
});

describe("Vercel's invoices", () => {
  const raw = {
    id: "inv_abc123",
    invoiceNumber: "VC-1001",
    status: "paid",
    currency: "usd",
    total: "20.00",
    issuedAt: "2026-11-01T08:00:00.000Z",
    statusTransitions: { paidAt: "2026-11-02T09:30:00.000Z" },
    pdfDownloadUrl: "https://invoice.example.com/inv_abc123.pdf",
  };

  it("keeps an invoice by the day it was paid, with its total in minor units", () => {
    expect(vercelInvoiceOf(raw)).toEqual({
      id: "inv_abc123",
      number: "VC-1001",
      status: "paid",
      currency: "USD",
      totalMinor: 2000,
      at: "2026-11-02T09:30:00.000Z",
      pdfUrl: "https://invoice.example.com/inv_abc123.pdf",
    });
  });

  it("falls back to the day it was issued or made, and takes milliseconds", () => {
    expect(vercelInvoiceOf({ ...raw, statusTransitions: null })?.at).toBe("2026-11-01T08:00:00.000Z");
    expect(vercelInvoiceOf({ ...raw, statusTransitions: undefined, issuedAt: undefined, createdAt: Date.UTC(2026, 9, 31) })?.at).toBe("2026-10-31T00:00:00.000Z");
  });

  it("keeps an invoice in a currency money here does not count in, without its total", () => {
    expect(vercelInvoiceOf({ ...raw, currency: "jpy", total: "3000" })).toMatchObject({ id: "inv_abc123", currency: null, totalMinor: null });
  });

  it("refuses a file that is not on https, and an invoice it cannot read", () => {
    expect(vercelInvoiceOf({ ...raw, pdfDownloadUrl: "http://invoice.example.com/a.pdf" })?.pdfUrl).toBeNull();
    expect(vercelInvoiceOf({ ...raw, id: "../etc" })).toBeNull();
    expect(vercelInvoiceOf({ ...raw, total: "twenty" })).toBeNull();
    expect(vercelInvoiceOf({ ...raw, statusTransitions: null, issuedAt: null, createdAt: null })).toBeNull();
  });

  it("reads a page and its next cursor, skipping what it cannot read", () => {
    const page = vercelInvoicePage({ data: [raw, { id: "nope" }], hasMore: true, nextCursor: "c2" });
    expect(page?.invoices.map((i) => i.id)).toEqual(["inv_abc123"]);
    expect(page?.next).toBe("c2");
    expect(vercelInvoicePage({ data: [raw], hasMore: false, nextCursor: "c2" })?.next).toBeNull();
    expect(vercelInvoicePage({ data: [], hasMore: true, nextCursor: "c2" })?.next).toBeNull();
    expect(vercelInvoicePage("nope")).toBeNull();
  });
});

describe("Vercel's spend", () => {
  const line = (o: Record<string, unknown>) =>
    JSON.stringify({
      BilledCost: 0,
      BillingCurrency: "USD",
      BillingPeriodStart: "2026-12-01T08:00:00.000Z",
      BillingPeriodEnd: "2027-01-01T08:00:00.000Z",
      ChargePeriodStart: "2026-12-01T08:00:00.000Z",
      ChargePeriodEnd: "2026-12-02T08:00:00.000Z",
      ChargeCategory: "Usage",
      ...o,
    });

  it("sums the latest period exactly in millionths, rounded to cents once, its days in Los Angeles", () => {
    const jsonl = [
      line({ BilledCost: 20, ChargeCategory: "Purchase" }),
      line({ BilledCost: 0.0049 }),
      line({ BilledCost: 0.0049, ChargePeriodEnd: "2026-12-10T08:00:00.000Z" }),
      line({ BilledCost: 5, BillingPeriodStart: "2026-11-01T07:00:00.000Z", BillingPeriodEnd: "2026-12-01T08:00:00.000Z" }),
      "not json",
      "",
    ].join("\n");
    expect(vercelSpendOf(jsonl)).toEqual({ currency: "USD", spentMinor: 2001, usageMinor: 1, from: "2026-12-01", until: "2027-01-01", through: "2026-12-10T08:00:00.000Z" });
  });

  it("takes credits off, never below nought", () => {
    expect(vercelSpendOf([line({ BilledCost: 3 }), line({ BilledCost: -10, ChargeCategory: "Credit" })].join("\n"))?.spentMinor).toBe(0);
  });

  it("is null without a line it can read", () => {
    expect(vercelSpendOf("")).toBeNull();
    expect(vercelSpendOf('{"a":1}')).toBeNull();
    expect(vercelSpendOf(line({ BilledCost: 3, BillingCurrency: "JPY" }))).toBeNull();
  });
});

describe("Anthropic's spend", () => {
  it("reads a page of cost rows in cents with six decimals", () => {
    const page = anthropicCostPage({
      data: [
        { starting_at: "2026-12-01T00:00:00Z", cost: { currency: "USD", amount: "41280.000000" } },
        { starting_at: "2026-12-02T00:00:00Z", cost: { currency: "USD", amount: "0.500000" } },
      ],
      has_more: true,
      next_page: "p2",
      data_refreshed_at: "2026-12-11T10:00:00Z",
    });
    expect(page).toEqual({ cents: [41_280_000_000, 500_000], currency: "USD", next: "p2", refreshedAt: "2026-12-11T10:00:00Z" });
  });

  it("refuses a page with a row it cannot read or two currencies", () => {
    expect(anthropicCostPage({ data: [{ cost: { currency: "USD", amount: "x" } }] })).toBeNull();
    expect(anthropicCostPage({ data: [{ cost: { currency: "USD", amount: "1" } }, { cost: { currency: "EUR", amount: "1" } }] })).toBeNull();
    expect(anthropicCostPage({ data: [{ cost: { currency: "JPY", amount: "1" } }] })).toBeNull();
    expect(anthropicCostPage({ data: [], has_more: false })).toEqual({ cents: [], currency: null, next: null, refreshedAt: null });
  });

  it("sums the month to cents once, all of it metered use", () => {
    const month = monthOf(new Date("2026-12-11T10:00:00Z"));
    expect(month).toEqual({ from: "2026-12-01", until: "2027-01-01" });
    const spend = anthropicSpendOf([41_280_000_000, 500_000], "USD", month, "2026-12-11T10:00:00Z");
    // 41,280.5 cents is $412.81.
    expect(spend).toEqual({ currency: "USD", spentMinor: 41281, usageMinor: 41281, from: "2026-12-01", until: "2027-01-01", through: "2026-12-11T10:00:00Z" });
  });
});

describe("what a period likely comes to", () => {
  const base = { from: "2026-12-01", until: "2026-12-31", spentMinor: 2600, usageMinor: 600 };

  it("carries metered use on at its pace, a plan's fee as it is", () => {
    // Ten of thirty days gone: 600 of use becomes 1800, the 2000 fee stays.
    expect(projectedMinor({ ...base, through: "2026-12-11T00:00:00Z" })).toBe(3800);
  });

  it("is too soon to say in the first day, and what was charged once the period is over", () => {
    expect(projectedMinor({ ...base, through: "2026-12-01T12:00:00Z" })).toBeNull();
    expect(projectedMinor({ ...base, through: "2027-01-03T00:00:00Z" })).toBe(2600);
    expect(projectedMinor({ ...base, until: "2026-11-30", through: "2026-12-11T00:00:00Z" })).toBeNull();
  });

  it("names the period's last day", () => {
    expect(lastDayOf({ until: "2027-01-01" })).toBe("2026-12-31");
  });
});

describe("a vendor's answer", () => {
  it("says a refused key, a key without access, or the vendor unavailable", () => {
    expect(problemOfStatus(401)).toBe("key");
    expect(problemOfStatus(403)).toBe("access");
    expect(problemOfStatus(404)).toBe("access");
    expect(problemOfStatus(429)).toBe("unavailable");
    expect(problemOfStatus(503)).toBe("unavailable");
  });
});
