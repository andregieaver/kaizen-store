import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined, revalidateTag: () => undefined, updateTag: () => undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("./log", () => ({ log: () => undefined }));

/** The stand-in connection: each test says what its nth read answers. */
type Answer = (n: number) => Promise<unknown[]>;
const reads: { count: number; answer: Answer } = { count: 0, answer: async () => [] };
const execute = async (): Promise<unknown[]> => reads.answer(++reads.count);

// The real retry around the stand-in: `db()` fails as the connection does, `readDb()` tries once more as it does in production.
vi.mock("@/db/client", async (original) => {
  const actual = await original<typeof import("@/db/client")>();
  return { ...actual, db: () => ({ execute }), readDb: () => ({ execute: () => actual.retryTransient(execute) }) };
});

import { sandboxSettings } from "./sandbox";

/** A failed read as Drizzle wraps the driver's error. */
function failed(message: string, code?: string): Error {
  return Object.assign(new Error("Failed query: select coalesce(p.sandbox_on, false) as on"), {
    cause: Object.assign(new Error(message), { code }),
  });
}

const row = { on: true, cap: 40, source: null };

describe("the sandbox's switch read (incident 1bf14640)", () => {
  beforeEach(() => {
    reads.count = 0;
  });

  it("tries once more when the connect times out, instead of reading the sandbox as closed", async () => {
    reads.answer = async (n) => {
      if (n === 1) throw failed("Connection terminated due to connection timeout");
      return [row];
    };
    await expect(sandboxSettings()).resolves.toEqual({ on: true, dailyCap: 40, source: null });
    expect(reads.count).toBe(2);
  });

  it("is off, without a second read, on an error that is not a passing one", async () => {
    reads.answer = async () => {
      throw failed("syntax error", "42601");
    };
    await expect(sandboxSettings()).resolves.toEqual({ on: false, dailyCap: 0, source: null });
    expect(reads.count).toBe(1);
  });
});
