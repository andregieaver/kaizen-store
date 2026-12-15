import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

vi.mock("server-only", () => ({}));

const { expenseRate } = await import("./expense-rates");

/**
 * The rate an expense in another currency is converted at (D1009): the ECB rates already kept, of the day or the last day before it they
 * were published; a day not kept is asked of the ECB (faked here) once a currency, within the allowance, and kept for the next. The rate
 * table is append-only and shared, so each test uses made-up codes of its own, which the ECB publishes none of.
 */

afterAll(async () => {
  await closeDb();
});

const used = new Set<string>();
const code = () => {
  for (;;) {
    const x = Math.floor(Math.random() * 676);
    const c = `Z${String.fromCharCode(65 + Math.floor(x / 26))}${String.fromCharCode(65 + (x % 26))}`;
    if (!used.has(c)) {
      used.add(c);
      return c;
    }
  }
};
const yes = () => true;
const keep = (day: string, currency: string, rate: string) =>
  db().execute(sql`insert into commerce.ecb_reference_rates (rate_date, currency, rate) values (${day}::date, ${currency}, ${rate}::numeric) on conflict do nothing`);
const store = "00000000-0000-4000-8000-000000000001";

describe("an expense's rate", () => {
  it("is the kept rate of the day, or of the last day before it, for both currencies; nothing is asked of the ECB", async () => {
    const [paid, book] = [code(), code()];
    await keep("2024-03-01", paid, "1.08");
    await keep("2024-03-01", book, "11.5");
    const fetch = vi.fn();
    expect(await expenseRate(store, paid, book, "2024-03-01", { today: "2026-12-15", fetch, isPublished: yes })).toEqual({
      ok: true,
      rate: { rateOn: "2024-03-01", paidPerEur: "1.08", bookPerEur: "11.5" },
    });
    // Saturday and Sunday: Friday's.
    expect(await expenseRate(store, paid, book, "2024-03-03", { today: "2026-12-15", fetch, isPublished: yes })).toMatchObject({ ok: true, rate: { rateOn: "2024-03-01" } });
    expect(await expenseRate(store, "EUR", book, "2024-03-02", { today: "2026-12-15", fetch, isPublished: yes })).toMatchObject({ ok: true, rate: { paidPerEur: "1", bookPerEur: "11.5" } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("asks the ECB for a day not kept, keeps what it answers, and asks no more next time", async () => {
    const paid = code();
    const calls: string[] = [];
    const fetch = (async (url: string) => {
      calls.push(url);
      return new Response(`KEY,CURRENCY,TIME_PERIOD,OBS_VALUE\nEXR,${paid},2024-04-04,1.0835\nEXR,${paid},2024-04-05,1.0840\n`, { status: 200 });
    }) as never;
    const first = await expenseRate(store, paid, "EUR", "2024-04-07", { today: "2026-12-15", fetch, takeSlot: async () => true, isPublished: yes });
    expect(first).toEqual({ ok: true, rate: { rateOn: "2024-04-05", paidPerEur: "1.084", bookPerEur: "1" } });
    expect(calls).toHaveLength(1);
    const again = await expenseRate(store, paid, "EUR", "2024-04-07", { today: "2026-12-15", fetch, takeSlot: async () => true, isPublished: yes });
    expect(again).toEqual(first);
    expect(calls).toHaveLength(1);
  });

  it("asks for the day's own rate when only an older one is kept, and keeps the older one when the ECB has none", async () => {
    const paid = code();
    await keep("2024-06-07", paid, "1.07");
    const calls: string[] = [];
    const fetch = (async (url: string) => {
      calls.push(url);
      return new Response(`KEY,CURRENCY,TIME_PERIOD,OBS_VALUE\nEXR,${paid},2024-06-07,1.0700\nEXR,${paid},2024-06-14,1.0750\n`, { status: 200 });
    }) as never;
    // Friday 14 June: the 7th's is kept, the 14th's is asked for.
    expect(await expenseRate(store, paid, "EUR", "2024-06-14", { today: "2026-12-15", fetch, takeSlot: async () => true, isPublished: yes })).toMatchObject({ ok: true, rate: { rateOn: "2024-06-14", paidPerEur: "1.075" } });
    expect(calls).toHaveLength(1);
    // Today, before the ECB publishes: yesterday's is the rate, and nothing is asked.
    const quiet = vi.fn();
    expect(await expenseRate(store, paid, "EUR", "2024-06-17", { today: "2024-06-17", fetch: quiet, isPublished: yes })).toMatchObject({ ok: true, rate: { rateOn: "2024-06-14" } });
    expect(quiet).not.toHaveBeenCalled();
    // The ECB without the day, or the allowance spent: the older kept one.
    const none = (async () => new Response("", { status: 503 })) as never;
    expect(await expenseRate(store, paid, "EUR", "2024-06-12", { today: "2026-12-15", fetch: none, takeSlot: async () => true, isPublished: yes })).toMatchObject({ ok: true, rate: { rateOn: "2024-06-07" } });
    expect(await expenseRate(store, paid, "EUR", "2024-06-12", { today: "2026-12-15", fetch: none, takeSlot: async () => false, isPublished: yes })).toMatchObject({ ok: true, rate: { rateOn: "2024-06-07" } });
  });

  it("refuses a day to come, a currency without a rate, the allowance spent and an ECB that does not answer", async () => {
    const paid = code();
    const fail = (async () => new Response("", { status: 503 })) as never;
    expect(await expenseRate(store, paid, "EUR", "2026-12-16", { today: "2026-12-15", fetch: fail, isPublished: yes })).toEqual({ ok: false, problem: "future" });
    expect(await expenseRate(store, paid, "EUR", "2026-12-01", { today: "2026-12-15", fetch: fail })).toEqual({ ok: false, problem: "currency" });
    expect(await expenseRate(store, paid, "EUR", "2024-05-02", { today: "2026-12-15", fetch: fail, takeSlot: async () => false, isPublished: yes })).toEqual({ ok: false, problem: "limit" });
    expect(await expenseRate(store, paid, "EUR", "2024-05-02", { today: "2026-12-15", fetch: fail, takeSlot: async () => true, isPublished: yes })).toEqual({ ok: false, problem: "unavailable" });
  });
});
