import { z } from "zod";

import { isCurrency, minorUnitDigits } from "./money";

/**
 * Vendors' bills in Expenses (D957): what Vercel's and Anthropic's APIs answer, read into whole numbers. Pure, so a test holds every shape.
 * An amount is the vendor's own, in its own currency, never converted; arithmetic happens here in integers, never in a page or a model.
 *
 * - Vercel: the paid invoices of a team (`GET /v1/invoices`, the endpoint Vercel's own CLI lists and downloads them with: `vercel billing
 *   invoices`), each with its PDF, and the team's charges per day (`GET /v1/billing/charges`, FOCUS 1.3 as JSON lines) for the spend of the
 *   billing period so far.
 * - Anthropic: the organization's cost so far this month (`GET /v1/organizations/analytics/cost`, an Admin key), in cents as decimal text.
 */

export const VENDORS = ["vercel", "anthropic"] as const;
export type Vendor = (typeof VENDORS)[number];
export const isVendor = (value: unknown): value is Vendor => (VENDORS as readonly unknown[]).includes(value);

/** A vendor's name as people know it; never translated. */
export const VENDOR_NAMES: Record<Vendor, string> = { vercel: "Vercel", anthropic: "Claude API" };

/** Whether a vendor's invoices are fetched (Vercel) or only its spend is read (Anthropic has no invoice API). */
export const FETCHES_INVOICES: Record<Vendor, boolean> = { vercel: true, anthropic: false };

/** How often a connection is read again once it is up to date. */
export const VENDOR_EVERY_HOURS = 6;

/** The most invoices one reading keeps; the rest are kept by the next readings, a few minutes apart. */
export const INVOICES_PER_RUN = 10;

/** A key as it is pasted: Vercel's access tokens and Anthropic's Admin keys (`sk-ant-admin…`). */
export function keyProblem(vendor: Vendor, key: string): "key" | null {
  if (key.length < 16 || key.length > 400 || /\s/.test(key)) return "key";
  if (vendor === "anthropic" && !key.startsWith("sk-ant-admin")) return "key";
  return null;
}

/** A Vercel team's id as Vercel shows it (Settings → General): `team_` and letters and digits. */
export const isVercelTeam = (value: string): boolean => /^team_[A-Za-z0-9]{1,64}$/.test(value);

/**
 * A decimal amount in whole units of `scale` decimals: `"10.5"` at 2 is 1050, `0.000123` at 6 is 123. Text or a number (a number is read
 * through its shortest text form); half away from nought. Null for anything else, or past what a number holds exactly.
 */
export function decimalUnits(value: unknown, scale: number): number | null {
  const text = typeof value === "number" ? (Number.isFinite(value) ? value.toFixed(Math.min(20, scale + 4)) : "") : typeof value === "string" ? value.trim() : "";
  const m = /^(-?)(\d{1,15})(?:\.(\d+))?$/.exec(text);
  if (!m) return null;
  const fraction = (m[3] ?? "").padEnd(scale + 1, "0");
  const whole = Number(m[2]) * 10 ** scale + Number(fraction.slice(0, scale) || "0");
  const units = whole + (Number(fraction[scale]) >= 5 ? 1 : 0);
  if (!Number.isSafeInteger(units)) return null;
  return m[1] === "-" && units !== 0 ? -units : units;
}

/** A decimal amount in a currency's minor units: `"20.00"` USD is 2000. Null in a currency money here does not count in. */
export const decimalToMinor = (value: unknown, currency: string): number | null => (isCurrency(currency) ? decimalUnits(value, minorUnitDigits(currency)) : null);

/** An instant as Vercel sends one (ISO text or milliseconds), as ISO text; null when it is neither. */
function instantOf(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return new Date(value).toISOString();
  if (typeof value === "string" && !Number.isNaN(Date.parse(value))) return new Date(Date.parse(value)).toISOString();
  return null;
}

const INVOICE = z.object({
  id: z.string().regex(/^inv_[A-Za-z0-9_-]{1,190}$/),
  invoiceNumber: z.string().nullish(),
  status: z.string(),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  total: z.union([z.string(), z.number()]),
  issuedAt: z.union([z.string(), z.number()]).nullish(),
  createdAt: z.union([z.string(), z.number()]).nullish(),
  statusTransitions: z.object({ paidAt: z.union([z.string(), z.number()]).nullish() }).partial().nullish(),
  pdfDownloadUrl: z.string().nullish(),
});

/** A Vercel invoice as Expenses keeps it. */
export type VercelInvoice = {
  id: string;
  number: string | null;
  status: string;
  /** Its total and currency as Vercel states them; both null in a currency money here does not count in (the invoice is still kept). */
  currency: string | null;
  totalMinor: number | null;
  /** When it was paid, else issued, else made: the day it lands in the inbox. */
  at: string;
  pdfUrl: string | null;
};

/** One invoice of Vercel's answer, or null when it is not one Expenses can read. */
export function vercelInvoiceOf(raw: unknown): VercelInvoice | null {
  const parsed = INVOICE.safeParse(raw);
  if (!parsed.success) return null;
  const i = parsed.data;
  const upper = i.currency.toUpperCase();
  const currency = isCurrency(upper) ? upper : null;
  const totalMinor = currency ? decimalToMinor(i.total, currency) : null;
  const at = instantOf(i.statusTransitions?.paidAt) ?? instantOf(i.issuedAt) ?? instantOf(i.createdAt);
  if ((currency && totalMinor === null) || at === null) return null;
  const number = i.invoiceNumber?.trim().slice(0, 80) || null;
  const pdfUrl = i.pdfDownloadUrl?.startsWith("https://") ? i.pdfDownloadUrl : null;
  return { id: i.id, number, status: i.status, currency: totalMinor === null ? null : currency, totalMinor: totalMinor === null ? null : Math.max(0, totalMinor), at, pdfUrl };
}

const PAGE = z.object({ data: z.array(z.unknown()), hasMore: z.boolean().nullish(), nextCursor: z.string().nullish() });

/** A page of Vercel's invoices: those it can read, and the cursor of the next page where there is one. */
export function vercelInvoicePage(raw: unknown): { invoices: VercelInvoice[]; next: string | null } | null {
  const parsed = PAGE.safeParse(raw);
  if (!parsed.success) return null;
  const invoices = parsed.data.data.flatMap((one) => {
    const invoice = vercelInvoiceOf(one);
    return invoice ? [invoice] : [];
  });
  const next = parsed.data.hasMore && parsed.data.data.length > 0 ? (parsed.data.nextCursor ?? null) : null;
  return { invoices, next };
}

/** What a vendor charged so far in a period, in its own currency. */
export type Spend = {
  currency: string;
  /** Everything charged so far, credits taken off (never below nought). */
  spentMinor: number;
  /** Of it, what metered use cost (the rest, a plan's fee or tax, does not grow with the days). */
  usageMinor: number;
  /** The period, from its first day up to (not including) `until`. */
  from: string;
  until: string;
  /** How far the figures are complete. */
  through: string;
};

/** The day an instant falls on in a time zone, as `YYYY-MM-DD`. */
const dayIn = (iso: string, timeZone: string): string => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

/** Six decimals: Vercel's charges carry fractions of a cent, summed exactly before they are rounded to cents. */
const MICRO = 6;

const CHARGE = z.object({
  BilledCost: z.union([z.number(), z.string()]),
  BillingCurrency: z.string().regex(/^[A-Za-z]{3}$/),
  BillingPeriodStart: z.string(),
  BillingPeriodEnd: z.string(),
  ChargePeriodEnd: z.string(),
  ChargeCategory: z.string().nullish(),
});

/**
 * The spend of the latest billing period in Vercel's charges (FOCUS 1.3, one JSON object a line): every charge of the period whose start is
 * the latest seen, credits included, summed in millionths and rounded to cents once. A period's days start at midnight in Los Angeles, as
 * Vercel bills. Null when no line can be read (no charges yet, or not this shape).
 */
export function vercelSpendOf(jsonl: string): Spend | null {
  const rows = jsonl.split("\n").flatMap((line) => {
    if (!line.trim()) return [];
    try {
      const parsed = CHARGE.safeParse(JSON.parse(line));
      if (!parsed.success || Number.isNaN(Date.parse(parsed.data.BillingPeriodStart)) || Number.isNaN(Date.parse(parsed.data.BillingPeriodEnd))) return [];
      const micro = decimalUnits(parsed.data.BilledCost, MICRO);
      return micro === null ? [] : [{ ...parsed.data, micro }];
    } catch {
      return [];
    }
  });
  if (rows.length === 0) return null;
  const latest = rows.reduce((best, r) => (Date.parse(r.BillingPeriodStart) > Date.parse(best.BillingPeriodStart) ? r : best));
  const period = rows.filter((r) => Date.parse(r.BillingPeriodStart) === Date.parse(latest.BillingPeriodStart));
  const currency = latest.BillingCurrency.toUpperCase();
  if (!isCurrency(currency)) return null;
  const toMinor = (micro: number) => Math.round(micro / 10 ** (MICRO - minorUnitDigits(currency)));
  const sum = (list: typeof period) => list.reduce((s, r) => s + r.micro, 0);
  const spentMinor = Math.max(0, toMinor(sum(period.filter((r) => r.BillingCurrency.toUpperCase() === currency))));
  const usageMinor = Math.min(spentMinor, Math.max(0, toMinor(sum(period.filter((r) => r.ChargeCategory === "Usage" && r.BillingCurrency.toUpperCase() === currency)))));
  const ends = period.map((r) => Date.parse(r.ChargePeriodEnd)).filter((n) => !Number.isNaN(n));
  const through = new Date(ends.length > 0 ? Math.max(...ends) : Date.parse(latest.BillingPeriodStart)).toISOString();
  const zone = "America/Los_Angeles";
  return { currency, spentMinor, usageMinor, from: dayIn(latest.BillingPeriodStart, zone), until: dayIn(latest.BillingPeriodEnd, zone), through };
}

const COST_ROW = z.object({ cost: z.object({ currency: z.string().regex(/^[A-Za-z]{3}$/), amount: z.string() }) });
const COST_PAGE = z.object({ data: z.array(z.unknown()), has_more: z.boolean().nullish(), next_page: z.string().nullish(), data_refreshed_at: z.string().nullish() });

/** A page of Anthropic's cost analytics: its rows' amounts in cents (decimal text, six places), the next page, and how fresh it is. */
export function anthropicCostPage(raw: unknown): { cents: number[]; currency: string | null; next: string | null; refreshedAt: string | null } | null {
  const parsed = COST_PAGE.safeParse(raw);
  if (!parsed.success) return null;
  let currency: string | null = null;
  const cents: number[] = [];
  for (const one of parsed.data.data) {
    const row = COST_ROW.safeParse(one);
    if (!row.success) return null;
    const micro = decimalUnits(row.data.cost.amount, MICRO);
    if (micro === null) return null;
    currency ??= row.data.cost.currency.toUpperCase();
    if (row.data.cost.currency.toUpperCase() !== currency || !isCurrency(currency)) return null;
    cents.push(micro);
  }
  const refreshedAt = parsed.data.data_refreshed_at && !Number.isNaN(Date.parse(parsed.data.data_refreshed_at)) ? parsed.data.data_refreshed_at : null;
  return { cents, currency, next: parsed.data.has_more ? (parsed.data.next_page ?? null) : null, refreshedAt };
}

/** The first day of the month an instant is in (UTC, as Anthropic counts), and the first of the next. */
export function monthOf(now: Date): { from: string; until: string } {
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const until = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { from: from.toISOString().slice(0, 10), until: until.toISOString().slice(0, 10) };
}

/**
 * Anthropic's spend this month from its cost rows (each in cents with six decimals, in millionths of a cent here): summed, then rounded to
 * cents once. All of it is metered use.
 */
export function anthropicSpendOf(microCents: readonly number[], currency: string, month: { from: string; until: string }, through: string): Spend {
  const cents = Math.round(microCents.reduce((s, c) => s + c, 0) / 10 ** MICRO);
  const minor = Math.max(0, Math.round(cents / 10 ** (2 - minorUnitDigits(currency))));
  return { currency, spentMinor: minor, usageMinor: minor, from: month.from, until: month.until, through };
}

const DAY_MS = 86_400_000;

/**
 * What a period will likely come to: what does not grow with the days (a plan's fee) as it is, and metered use carried on at its pace so far
 * to the period's end. Null in the period's first day (too soon to say); what was charged once the figures reach the end.
 */
export function projectedMinor(spend: Pick<Spend, "spentMinor" | "usageMinor" | "from" | "until" | "through">): number | null {
  const start = Date.parse(`${spend.from}T00:00:00Z`);
  const end = Date.parse(`${spend.until}T00:00:00Z`);
  const through = Math.min(Date.parse(spend.through), end);
  if (Number.isNaN(start) || Number.isNaN(end) || Number.isNaN(through) || end <= start) return null;
  if (through >= end) return spend.spentMinor;
  const elapsed = through - start;
  if (elapsed < DAY_MS) return null;
  return spend.spentMinor - spend.usageMinor + Math.round((spend.usageMinor * (end - start)) / elapsed);
}

/** A period's last day, the day before its `until`. */
export const lastDayOf = (spend: Pick<Spend, "until">): string => new Date(Date.parse(`${spend.until}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

/** How a vendor answered a request, as a connection keeps it: a refused key, a key without the right access, or the vendor unavailable. */
export type VendorProblem = "key" | "access" | "unavailable";

/** The problem an HTTP status says: 401 a refused key, 403 one without access (a key not of the team, not an Admin key), else unavailable. */
export const problemOfStatus = (status: number): VendorProblem => (status === 401 ? "key" : status === 403 || status === 404 ? "access" : "unavailable");
