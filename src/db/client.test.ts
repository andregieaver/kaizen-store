import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { connectRetrying, isPoolerFull, isTransientDbError, retryTransient } = await import("./client");

/** As Drizzle throws it: its own error, caused by the driver's. */
const failed = (code: string) => Object.assign(new Error("Failed query: select 1"), { cause: Object.assign(new Error("pg"), { code }) });

describe("reads that meet a passing hiccup", () => {
  it("tell a timed-out, cancelled or lost query from a real error", () => {
    expect(isTransientDbError(failed("57014"))).toBe(true); // statement timeout
    expect(isTransientDbError(failed("08006"))).toBe(true); // connection failure
    expect(isTransientDbError(Object.assign(new Error("reset"), { code: "ECONNRESET" }))).toBe(true);
    expect(isTransientDbError(Object.assign(new Error("Failed query"), { cause: new Error("Connection terminated unexpectedly") }))).toBe(true);
    expect(isTransientDbError(failed("42P01"))).toBe(false); // no such table
    expect(isTransientDbError(failed("23505"))).toBe(false); // unique violation
    expect(isTransientDbError(new Error("plain"))).toBe(false);
  });

  it("count a pooler that is full for a moment as passing (incident 8f9635b8)", () => {
    // As Supavisor refused 30 renders in one burst on 3 December 2026: a FATAL with the generic code XX000, named only in words.
    const full = Object.assign(new Error("Failed query: select 1"), {
      cause: Object.assign(new Error("(EMAXCONN) max client connections reached"), { code: "XX000", severity: "FATAL" }),
    });
    expect(isTransientDbError(full)).toBe(true);
    // XX000 alone is an internal error, not a passing one.
    expect(isTransientDbError(failed("XX000"))).toBe(false);
  });

  it("are tried once more, and only once", async () => {
    const flaky = vi.fn().mockRejectedValueOnce(failed("57014")).mockResolvedValueOnce(["row"]);
    await expect(retryTransient(flaky)).resolves.toEqual(["row"]);
    expect(flaky).toHaveBeenCalledTimes(2);

    const down = vi.fn().mockRejectedValue(failed("57014"));
    await expect(retryTransient(down)).rejects.toThrow("Failed query");
    expect(down).toHaveBeenCalledTimes(2);

    const wrong = vi.fn().mockRejectedValue(failed("42P01"));
    await expect(retryTransient(wrong)).rejects.toThrow("Failed query");
    expect(wrong).toHaveBeenCalledTimes(1);
  });
});

describe("connections the pooler refuses while it is full (incident 47afb06d)", () => {
  // As Supavisor answered about 40 instances started in one second on 9 December 2026: 5 connections each against a limit of 200.
  const full = () => Object.assign(new Error("(EMAXCONN) max client connections reached, limit: 200"), { code: "XX000", severity: "FATAL" });

  it("tell a full pooler from any other refusal", () => {
    expect(isPoolerFull(full())).toBe(true);
    expect(isPoolerFull(Object.assign(new Error("Failed query"), { cause: full() }))).toBe(true);
    expect(isPoolerFull(Object.assign(new Error("password authentication failed"), { code: "28P01" }))).toBe(false);
    expect(isPoolerFull(new Error("Connection terminated unexpectedly"))).toBe(false);
  });

  it("are asked for again, waiting longer each time, until the pooler has room", async () => {
    const waits: number[] = [];
    const ask = vi.fn().mockRejectedValueOnce(full()).mockRejectedValueOnce(full()).mockRejectedValueOnce(full()).mockResolvedValueOnce("client");
    await expect(connectRetrying(ask, async (ms) => void waits.push(ms))).resolves.toBe("client");
    expect(ask).toHaveBeenCalledTimes(4);
    expect(waits).toHaveLength(3);
    expect(waits[0]).toBeGreaterThanOrEqual(250);
    expect(waits[0]).toBeLessThan(375);
    expect(waits[2]).toBeGreaterThanOrEqual(1000);
    expect(waits[2]).toBeLessThan(1500);
  });

  it("give up after five asks, and never ask again for another error", async () => {
    const pause = async () => {};
    const always = vi.fn().mockRejectedValue(full());
    await expect(connectRetrying(always, pause)).rejects.toThrow("EMAXCONN");
    expect(always).toHaveBeenCalledTimes(5);

    const wrong = vi.fn().mockRejectedValue(Object.assign(new Error("password authentication failed"), { code: "28P01" }));
    await expect(connectRetrying(wrong, pause)).rejects.toThrow("password");
    expect(wrong).toHaveBeenCalledTimes(1);
  });
});
