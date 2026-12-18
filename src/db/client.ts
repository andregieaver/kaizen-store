import "server-only";

import { AsyncResource } from "node:async_hooks";

import { attachDatabasePool } from "@vercel/functions";
import { sql, type SQLWrapper } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgTransactionConfig } from "drizzle-orm/pg-core";
import { Pool, type PoolConfig } from "pg";

import { envVar, serverEnv } from "@/lib/env";

import { noteStatement } from "./statement-count";
import { logStatement } from "./statement-log";

/** The clients whose `query` the statement counter has wrapped. */
const counted = new WeakSet<object>();

/** Seconds an unused connection stays open. */
const IDLE_SECONDS = 5;

/**
 * The connection string, and TLS as its `sslmode` asks: "require" encrypts
 * without checking the pooler's certificate, "verify-*" checks it too, and
 * no mode connects as the pooler allows.
 */
function connectionConfig(url: string): PoolConfig {
  const parsed = new URL(url);
  const mode = parsed.searchParams.get("sslmode");
  parsed.searchParams.delete("sslmode");
  return {
    connectionString: parsed.toString(),
    ssl: !mode || mode === "disable" ? false : { rejectUnauthorized: mode.startsWith("verify") },
  };
}

type Database = NodePgDatabase;

/** The database as the app uses it: `execute` gives the rows, in a transaction too. */
export type Db = Omit<Database, "execute" | "transaction"> & {
  execute<TRow extends Record<string, unknown> = Record<string, unknown>>(query: SQLWrapper | string): Promise<TRow[]>;
  transaction<T>(run: (tx: Db) => Promise<T>, config?: PgTransactionConfig): Promise<T>;
};

function withRows(database: object): Db {
  return new Proxy(database, {
    get(target, property, receiver) {
      if (property === "execute") {
        return async (query: SQLWrapper | string) => (await (target as Database).execute(query)).rows;
      }
      if (property === "transaction") {
        return <T>(run: (tx: Db) => Promise<T>, config?: PgTransactionConfig) =>
          (target as Database).transaction((tx) => run(withRows(tx)), config);
      }
      const value = Reflect.get(target, property, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  }) as Db;
}

/**
 * The driver is node-postgres (D37): it sends a query and its values in one
 * message and one query at a time per connection, which the transaction-mode
 * pooler handles well. (postgres.js sent a query with values in two halves
 * and pipelined queries; through the pooler a half could reach another
 * Postgres connection, leaving the query waiting forever and pages stuck on
 * their loading placeholders.)
 */
function create(url: string = serverEnv().DATABASE_URL) {
  const pool = new Pool({
    ...connectionConfig(url),
    // Functions are short-lived and many run at once; the pooler does the
    // pooling, so each instance keeps only a few connections.
    max: 5,
    idleTimeoutMillis: IDLE_SECONDS * 1000,
    connectionTimeoutMillis: 5000,
  });
  // A connection the pooler closes while idle must not take the function down.
  pool.on("error", () => {});
  // The statement counter (step 1.9, `statement-count.ts`): each client's `query` is wrapped once, so a statement inside a transaction is
  // counted too (pool.query calls client.query). Off unless a test or a render asked: the wrapper then passes the call straight through.
  // pool.query waits for a free connection and then calls client.query from whoever released it, which would count the statement in
  // that statement's context, not its caller's: the callback is bound to the caller's context, so the count is the caller's own.
  // A pooler with every connection taken refuses the connection itself (EMAXCONN), before any statement is sent: waiting and connecting
  // again is safe for writes as well as reads (incident 47afb06d: about 40 instances started in one second, 5 connections each).
  const pooled: { connect: (...args: unknown[]) => unknown } = pool;
  const connect = pooled.connect;
  pooled.connect = function (this: unknown, ...args: unknown[]) {
    const last = args[args.length - 1];
    if (typeof last !== "function") return connectRetrying(() => connect.apply(this, args) as Promise<unknown>);
    const done = AsyncResource.bind(last as (...a: unknown[]) => unknown);
    connectRetrying(
      () =>
        new Promise<unknown[]>((resolve, reject) => {
          connect.call(this, (error: unknown, ...rest: unknown[]) => (error ? reject(error) : resolve(rest)));
        }),
    ).then(
      (rest) => done(undefined, ...rest),
      (error: unknown) => done(error),
    );
    return undefined;
  };
  pool.on("connect", (client) => {
    if (counted.has(client)) return;
    counted.add(client);
    const target: { query: (...args: unknown[]) => unknown } = client;
    target.query = function (this: unknown, ...args: unknown[]) {
      // The class's own query, looked up on each call (not kept at connect), so a test's spy on pg.Client.prototype.query still sees
      // every statement (chat, knowledge, embeddings and invoice tests count them that way).
      const original = (Object.getPrototypeOf(this) as { query: (...a: unknown[]) => unknown }).query;
      const first = args[0] as { text?: unknown; values?: unknown; submit?: unknown } | string | undefined;
      const text = typeof first === "string" ? first : typeof first?.text === "string" ? first.text : "";
      const values: unknown[] =
        first && typeof first === "object" && Array.isArray(first.values) ? first.values : Array.isArray(args[1]) ? args[1] : [];
      logStatement(text, values);
      const done = noteStatement(text, values);
      if (!done) return original.apply(this, args);
      if (first && typeof first === "object" && typeof first.submit === "function") {
        done(null);
        return original.apply(this, args);
      }
      const last = args[args.length - 1];
      if (typeof last === "function") {
        const cb = last as (err: unknown, res?: { rowCount?: number | null; rows?: unknown[] }) => unknown;
        const wrapped = (err: unknown, res?: { rowCount?: number | null; rows?: unknown[] }) => {
          done(err ? null : (res?.rowCount ?? res?.rows?.length ?? null));
          return cb(err, res);
        };
        return original.apply(this, [...args.slice(0, -1), wrapped]);
      }
      const result = original.apply(this, args) as { then?: (a: (r: { rowCount?: number | null; rows?: unknown[] }) => void, b: () => void) => unknown };
      if (result && typeof result.then === "function") {
        result.then((r) => done(r?.rowCount ?? r?.rows?.length ?? null), () => done(null));
      }
      return result;
    };
  });
  // Vercel freezes an instance between requests; frozen with connections
  // open, it would wake up to dead ones. This keeps the instance running
  // after each query until its idle connections have closed.
  attachDatabasePool(pool);
  return { pool, database: withRows(drizzle({ client: pool })) };
}

let instance: ReturnType<typeof create> | undefined;
let replica: ReturnType<typeof create> | undefined;

/**
 * A longer limit for one transaction of a job that needs it (code review 1.5, FD9). In production every statement the app sends may run
 * 15 seconds (the `postgres` role's `statement_timeout`, migration `statement_timeouts`); this raises it with `set local`, so it ends with
 * the transaction and never reaches another request through the pooler. Supabase's `transaction_timeout` (60 s) still bounds the whole.
 */
export async function longerTimeout(tx: Pick<Db, "execute">, seconds: number): Promise<void> {
  const limit = Math.max(1, Math.min(55, Math.round(seconds)));
  await tx.execute(sql.raw(`set local statement_timeout = '${limit}s'`));
}

/** The server-side database connection, created on first use. */
export function db(): Db {
  instance ??= create();
  return instance.database;
}

/**
 * A read replica for heavy reads that may lag a moment (D314, `docs/capacity.md` step 3.4): `READ_DATABASE_URL` when set, else the
 * primary. A replica refuses writes by itself. Only the modules `replica-readers.scan.test.ts` lists may use it: analytics pages' reads,
 * never anything read after a write in the same request, a cache refilled after `updateTag()`, checkout, stock, payments or tax reports.
 */
export function replicaDb(): Db {
  const url = envVar("READ_DATABASE_URL")?.trim();
  if (!url || !url.startsWith("postgres")) return db();
  replica ??= create(url);
  return replica.database;
}

/**
 * Postgres errors worth one more try: a statement cancelled or timed out,
 * a connection lost or refused, a pooler with every connection taken, a
 * server restarting, a serialization failure or deadlock. Anything else is
 * a real error.
 */
const TRANSIENT_CODES = new Set([
  "57014", "57P01", "57P02", "57P03", "08000", "08001", "08003", "08004", "08006", "40001", "40P01",
  "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "EPIPE",
]);

/** Whether the error, or what caused it (Drizzle wraps the driver's), is a passing one. */
export function isTransientDbError(error: unknown): boolean {
  for (let e = error, depth = 0; e && depth < 5; e = (e as { cause?: unknown }).cause, depth++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string" && TRANSIENT_CODES.has(code)) return true;
    // node-postgres names a lost connection or a slow connect only in words, and the pooler a moment with every connection taken
    // (EMAXCONN, under the generic code XX000: a burst of renders refused at once, incident 8f9635b8).
    const message = (e as { message?: unknown }).message;
    if (typeof message === "string" && /Connection terminated|timeout exceeded when trying to connect|EMAXCONN/i.test(message)) return true;
  }
  return false;
}

/** Whether the pooler refused a connection because every one of its connections was taken (EMAXCONN, named only in words). */
export function isPoolerFull(error: unknown): boolean {
  for (let e = error, depth = 0; e && depth < 5; e = (e as { cause?: unknown }).cause, depth++) {
    const message = (e as { message?: unknown }).message;
    if (typeof message === "string" && /EMAXCONN/.test(message)) return true;
  }
  return false;
}

/** Connections asked for in all when the pooler is full: a burst of cold instances clears in a few seconds. */
const CONNECT_TRIES = 5;

/**
 * Asks for a connection, and when the pooler is full waits and asks again: 0.25, 0.5, 1 and 2 seconds, each spread by up to half so one
 * burst's instances do not all come back together (about 4 to 5.6 seconds in all). Any other error is thrown at once.
 */
export async function connectRetrying<T>(ask: () => Promise<T>, pause: (ms: number) => Promise<void> = sleep): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await ask();
    } catch (error) {
      if (attempt >= CONNECT_TRIES - 1 || !isPoolerFull(error)) throw error;
      const base = 250 * 2 ** attempt;
      await pause(base + Math.floor(Math.random() * (base / 2)));
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Runs a read, and once more after a short pause if it failed on a passing error. */
export async function retryTransient<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!isTransientDbError(error)) throw error;
    // A short pause, spread a little so the reads of one burst do not all come back at the same moment.
    await new Promise((resolve) => setTimeout(resolve, 200 + Math.floor(Math.random() * 300)));
    return read();
  }
}

/**
 * For cached reads, which pages are built from (some while the site is
 * built): a read that meets a passing hiccup of the database or its pooler
 * is tried once more rather than failing the page, or the whole build.
 * Only for reads: a write is never repeated.
 */
export function readDb() {
  const database = db();
  return {
    execute: <TRow extends Record<string, unknown> = Record<string, unknown>>(query: SQLWrapper) =>
      retryTransient(async () => database.execute<TRow>(query)),
  };
}

/** Closes the connection (for scripts and tests; servers never need it). */
export async function closeDb(): Promise<void> {
  await instance?.pool.end();
  instance = undefined;
  await replica?.pool.end();
  replica = undefined;
}
