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

import { sendReplyEmails, sendWaitingAlerts } from "./support-email";

/** A failed read as Drizzle wraps the driver's error. */
function failed(message: string, code?: string): Error {
  return Object.assign(new Error("Failed query: select c.id, c.store_id"), { cause: Object.assign(new Error(message), { code }) });
}

describe("support emails' reads of what is due (incident d07681a2)", () => {
  beforeEach(() => {
    reads.count = 0;
  });

  it("tries the answer emails' read once more when a connect times out", async () => {
    reads.answer = async (n) => {
      if (n === 1) throw failed("timeout exceeded when trying to connect");
      return [];
    };
    await expect(sendReplyEmails(new Date("2026-12-15T12:10:00Z"))).resolves.toEqual({ replies: 0, waiting: 0, failed: 0 });
    expect(reads.count).toBe(3);
  });

  it("tries the waiting alerts' read once more when a connect times out", async () => {
    reads.answer = async (n) => {
      if (n === 1) throw failed("timeout exceeded when trying to connect");
      return [];
    };
    await expect(sendWaitingAlerts(new Date("2026-12-15T12:10:00Z"))).resolves.toEqual({ replies: 0, waiting: 0, failed: 0 });
    expect(reads.count).toBe(2);
  });

  it("still fails on an error that is not a passing one", async () => {
    reads.answer = async () => {
      throw failed("syntax error", "42601");
    };
    await expect(sendReplyEmails(new Date("2026-12-15T12:10:00Z"))).rejects.toThrow("Failed query");
    expect(reads.count).toBe(1);
  });
});
