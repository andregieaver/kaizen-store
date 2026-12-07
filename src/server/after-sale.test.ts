import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined }));

/** The stand-in connection: each test says what its nth read answers. */
type Answer = (n: number) => Promise<unknown[]>;
const reads: { count: number; answer: Answer } = { count: 0, answer: async () => [] };
const execute = async (): Promise<unknown[]> => reads.answer(++reads.count);

// The real retry around the stand-in: `db()` fails as the connection does, `readDb()` tries once more as it does in production.
vi.mock("@/db/client", async (original) => {
  const actual = await original<typeof import("@/db/client")>();
  return { ...actual, db: () => ({ execute }), readDb: () => ({ execute: () => actual.retryTransient(execute) }) };
});

import { afterSaleOf } from "./after-sale";

/** A failed read as Drizzle wraps the driver's error. */
function failed(message: string, code: string): Error {
  return Object.assign(new Error("Failed query: select o.id as order_id"), { cause: Object.assign(new Error(message), { code }) });
}

const STORE = "00000000-0000-4000-8000-000000000001";
/** The two reads start together, the counts first. */
const COUNTS = [{ open_returns: 2, time_zone: "Europe/Oslo", settings: null }];

describe("afterSaleOf (incident 0f974c86)", () => {
  beforeEach(() => {
    reads.count = 0;
  });

  it("tries a read once more when the pooler is full for a moment, instead of failing the page", async () => {
    reads.answer = async (n) => {
      if (n === 1) return COUNTS;
      // What Supabase's pooler answers with every connection taken.
      if (n === 2) throw failed("(EMAXCONN) max client connections reached, limit: 200", "XX000");
      return [];
    };
    await expect(afterSaleOf(STORE)).resolves.toEqual({ withdrawable: 0, openReturns: 2 });
    expect(reads.count).toBe(3);
  });

  it("still fails on an error that is not a passing one", async () => {
    reads.answer = async (n) => {
      if (n === 1) return COUNTS;
      throw failed("syntax error", "42601");
    };
    await expect(afterSaleOf(STORE)).rejects.toThrow("Failed query");
    expect(reads.count).toBe(2);
  });
});
