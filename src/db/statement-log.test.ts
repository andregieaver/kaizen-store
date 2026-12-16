import { afterEach, describe, expect, it, vi } from "vitest";

/** The statement log's line (bloat review steps 1.11 and 2.19, D1030): the text, and a mark of the values that never shows them. */
async function linesOf(call: (log: typeof import("./statement-log").logStatement) => void): Promise<Record<string, unknown>[]> {
  vi.resetModules();
  vi.stubEnv("STATEMENT_LOG", "1");
  const written: string[] = [];
  const spy = vi.spyOn(process.stdout, "write").mockImplementation((chunk: string | Uint8Array) => {
    written.push(String(chunk));
    return true;
  });
  try {
    const { logStatement } = await import("./statement-log");
    call(logStatement);
  } finally {
    spy.mockRestore();
  }
  return written.map((line) => JSON.parse(line) as Record<string, unknown>);
}

describe("logStatement", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("writes the text alone when no values are given, as step 1.11 wrote it", async () => {
    expect(await linesOf((log) => log("select  1\n from x"))).toEqual([{ event: "db.statement", text: "select 1 from x" }]);
  });

  it("marks the values with 8 hex characters: the same values the same mark, others another, and never the values", async () => {
    const [a, b, c] = await linesOf((log) => {
      log("select $1", ["secret@example.com"]);
      log("select $1", ["secret@example.com"]);
      log("select $1", ["other@example.com"]);
    });
    expect(a.hash).toMatch(/^[0-9a-f]{8}$/);
    expect(b.hash).toBe(a.hash);
    expect(c.hash).not.toBe(a.hash);
    expect(JSON.stringify([a, b, c])).not.toContain("example.com");
  });

  it("marks the whole text: two statements that part after 160 characters, with the same values, are not the same", async () => {
    const head = `select ${"c, ".repeat(60)}d from x`;
    const [a, b] = await linesOf((log) => {
      log(`${head} order by c`, ["s"]);
      log(head, ["s"]);
    });
    expect(a.text).toBe(b.text);
    expect(a.hash).not.toBe(b.hash);
  });

  it("writes the line without a mark when the values cannot be written as JSON", async () => {
    expect(await linesOf((log) => log("select $1", [BigInt(1)]))).toEqual([{ event: "db.statement", text: "select $1" }]);
  });

  it("writes nothing when the switch is off", async () => {
    vi.resetModules();
    vi.stubEnv("STATEMENT_LOG", "");
    const spy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const { logStatement } = await import("./statement-log");
    logStatement("select 1", [1]);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
