import { createHash } from "node:crypto";

/**
 * A log switch for scripts (bloat review step 1.11): with STATEMENT_LOG=1 each statement the database client sends is written as one JSON
 * line on stdout, its text only (white space collapsed, cut to 160 characters), never its values. Where the client gives the values, the
 * line also carries `hash`, the first 8 hex characters of their sha1 (bloat review step 2.19, D1030): two lines with the same text and hash
 * are the same read asked twice, and nothing of the values can be read back from it. `scripts/server-budget.mjs` sets the variable for the
 * app it starts, counts the lines and fails a request that asks the same read twice; production never sets it. This file imports only
 * node:crypto.
 */
const LOG = process.env.STATEMENT_LOG === "1";

/** The values' 8-character mark, or undefined where they cannot be written as JSON (a bigint). */
function hashOf(values: readonly unknown[]): string | undefined {
  try {
    return createHash("sha1").update(JSON.stringify(values)).digest("hex").slice(0, 8);
  } catch {
    return undefined;
  }
}

export function logStatement(text: string, values?: readonly unknown[]): void {
  if (!LOG) return;
  try {
    const line: { event: string; text: string; hash?: string } = { event: "db.statement", text: text.replace(/\s+/g, " ").trim().slice(0, 160) };
    if (values) line.hash = hashOf(values);
    process.stdout.write(`${JSON.stringify(line)}\n`);
  } catch {
    // a log line never breaks a query
  }
}
