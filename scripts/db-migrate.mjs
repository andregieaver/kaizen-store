// Applies the migrations in supabase/migrations that a database has not had yet, and records
// each one in a ledger (supabase_migrations.kaizen_files: file name and checksum). This is what
// CI runs against production after the tests pass (docs/ci-migrations.md); it can also run
// against any other database.
//
//   DATABASE_URL=postgres://... node scripts/db-migrate.mjs            apply what is pending
//   DATABASE_URL=postgres://... node scripts/db-migrate.mjs --status   list pending, edited and missing files
//   DATABASE_URL=postgres://... node scripts/db-migrate.mjs --baseline-through=<file>
//       once, on a database that already has migrations applied some other way: record every file up to and
//       including <file> as applied without running it (refused when the ledger already has rows)
//
// Rules: files are applied in name order, each in its own transaction together with its ledger
// row (a failure leaves the database as it was before that file), except a file whose first line is
// `-- kaizen:no-transaction` (code review FD4): its statements run one by one outside a transaction,
// as `create index concurrently` must, its ledger row follows the last, and an index it left half
// built when one fails is dropped again, so the next run starts clean; a baseline (first line
// `-- kaizen:baseline-through=<file>`, code review FD3) is recorded without running where the ledger
// has <file>, since it is the squashed files themselves; a file Supabase's GitHub integration applied
// first (D1056: its history holds the statements it ran, and they are the file's) is recorded without
// running, and one it applied with other words is refused; a file already applied and
// edited since is refused (a new migration, never an edit of an applied one); one run at a time
// (an advisory lock); MIGRATE_EXPECT, when set, must appear in the connection string, so a wrong
// secret never reaches the wrong database; a file's limits are its own (30 s for a lock, 10 minutes a
// statement), not the role's 60 s on a whole transaction; and once every pending file is applied and
// recorded, nothing the run still does can fail it (D1057).
import { appendFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";

import postgres from "postgres";

import { archiveDir, baselineThroughOf, indexNamesIn, migrationsDir, readMigrations, runsOutsideTransaction, statementsOf } from "./lib/migrations.mjs";

const args = new Set(process.argv.slice(2));
const baselineThrough = process.argv.find((arg) => arg.startsWith("--baseline-through="))?.split("=")[1];
const LEDGER = "supabase_migrations.kaizen_files";
const LOCK = 727001;

const CREATE_LEDGER = `
CREATE SCHEMA IF NOT EXISTS supabase_migrations;
CREATE TABLE IF NOT EXISTS ${LEDGER} (
  file text PRIMARY KEY,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now(),
  applied_by text NOT NULL DEFAULT 'ci'
);
ALTER TABLE ${LEDGER} ENABLE ROW LEVEL SECURITY;
`;

function summary(lines) {
  const text = lines.join("\n");
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
if (process.env.MIGRATE_EXPECT && !url.includes(process.env.MIGRATE_EXPECT)) {
  console.error(`DATABASE_URL does not contain MIGRATE_EXPECT (${process.env.MIGRATE_EXPECT}); refusing to run.`);
  process.exit(1);
}

/**
 * Production's `postgres` role ends any transaction at 60 s (`transaction_timeout`, from Postgres 17; D567), whatever limit its statements
 * have, so the 10 and 30 minutes a file is given below were 60 s there (D1057). Zero lifts it for the file. A longer limit would not: set
 * inside a transaction it leaves the 60 s that began with the transaction running (tried on Postgres 17.12). Each is written so that
 * Postgres 16, which has no such setting, runs it as nothing.
 */
const ON_POSTGRES_17 = "current_setting('server_version_num')::int >= 170000";
const LIFT_TRANSACTION_LIMIT = {
  local: `SELECT set_config('transaction_timeout', '0', true) WHERE ${ON_POSTGRES_17}`,
  session: `SELECT set_config('transaction_timeout', '0', false) WHERE ${ON_POSTGRES_17}`,
};
const RESTORE_TRANSACTION_LIMIT = `DO $$ BEGIN IF ${ON_POSTGRES_17} THEN RESET transaction_timeout; END IF; END $$`;

/**
 * A marked file's statements, each on its own (outside a transaction, as `create index concurrently` must run). The limits are the
 * session's, set for these statements and put back after: a concurrent build blocks no writes, so it may take longer than a file in a
 * transaction, and it still gives up waiting for a lock after 30 s.
 */
async function applyOutsideTransaction(text) {
  await sql.unsafe("SET lock_timeout = '30s'");
  await sql.unsafe("SET statement_timeout = '30min'");
  await sql.unsafe(LIFT_TRANSACTION_LIMIT.session);
  try {
    for (const statement of statementsOf(text)) await sql.unsafe(statement);
  } finally {
    await sql.unsafe("RESET lock_timeout");
    await sql.unsafe("RESET statement_timeout");
    await sql.unsafe(RESTORE_TRANSACTION_LIMIT);
  }
}

/**
 * A concurrent build that fails leaves its index behind, invalid: still updated on every write, used by no read, and in the way of the
 * file's `if not exists` when it runs again. Those the file names are dropped (concurrently too), and their names returned.
 */
async function dropHalfBuilt(text) {
  const names = indexNamesIn(text);
  if (names.length === 0) return [];
  try {
    const invalid = await sql.unsafe(
      `SELECT n.nspname AS schema, c.relname AS name FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace WHERE NOT i.indisvalid AND c.relname = ANY($1)`,
      [names],
    );
    for (const row of invalid) await sql.unsafe(`DROP INDEX CONCURRENTLY IF EXISTS "${row.schema}"."${row.name}"`);
    return invalid.map((row) => row.name);
  } catch {
    return [];
  }
}

const sql = postgres(url, { max: 1, onnotice: () => {}, connect_timeout: 30 });

/** Set once every pending file is applied and recorded: what the run says is decided then, and the handler below keeps it so. */
let settled = false;

/**
 * postgres.js answers a statement that failed in a transaction with a ROLLBACK of its own. Down a connection the server has just closed
 * (the role's 60 s on a transaction, a restart, the pooler) that write throws outside every promise, where no `catch` of this script
 * reaches it: run 2494 (18 December 2026) ended on the driver's TypeError after both of its files were recorded, and a finished release
 * failed (D1057). Whatever is thrown that way, a run whose files are in stays a run that passed, and any other fails as it would have.
 */
process.on("uncaughtException", (error) => {
  const said = error instanceof Error ? error.message : String(error);
  if (settled) {
    console.log(`After the migrations, which are applied and recorded: ${said}`);
    process.exit(0);
  }
  console.error(error);
  console.error("The run ends here. A file run in a transaction is applied whole, with its ledger row, or not at all: the next run reads which.");
  process.exit(1);
});

/**
 * Supabase's own history (`supabase_migrations.schema_migrations`), which its GitHub integration (the "Supabase Preview" check) compares
 * with `supabase/migrations`, kept to the files on disk once they are all applied. A squash takes its files out of the folder, so the
 * rows older than the oldest file on disk move to `schema_migrations_squashed` (kept, never dropped), and a baseline recorded without
 * running gets its row (both left the check red from the squash of 11 November 2026, D572, until 18 December). Rows newer than the
 * oldest file stay as they are. The ledger stays the record that matters: a failure here is printed and changes nothing else.
 *
 * The moving and the writing are one statement, whatever the folder holds (D1057). They were a transaction with a statement a file: 344
 * round trips from CI's runner took 49 s of the 60 a transaction may last in production, and 346 a little slower were cut at 60
 * (run 2494). One statement is as whole as that transaction was, and needs no ROLLBACK from the driver when the connection goes.
 */
async function alignSupabaseHistory(files) {
  if (files.length === 0) return;
  try {
    const [{ present }] = await sql`select to_regclass('supabase_migrations.schema_migrations') is not null as present`;
    if (!present) return;
    const named = files.map((entry) => {
      const [version, ...rest] = entry.file.replace(/\.sql$/, "").split("_");
      return { version, name: rest.join("_") };
    });
    const oldest = named.map((entry) => entry.version).sort()[0];
    await sql.unsafe("CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations_squashed (LIKE supabase_migrations.schema_migrations)");
    const [{ moved }] = await sql.unsafe(
      `WITH gone AS (DELETE FROM supabase_migrations.schema_migrations WHERE version < $1 RETURNING *),
            kept AS (INSERT INTO supabase_migrations.schema_migrations_squashed SELECT * FROM gone RETURNING version),
            written AS (INSERT INTO supabase_migrations.schema_migrations (version, name)
                        SELECT * FROM unnest($2::text[], $3::text[]) ON CONFLICT DO NOTHING RETURNING version)
       SELECT (SELECT count(*) FROM kept)::int AS moved, (SELECT count(*) FROM written)::int AS written`,
      [oldest, named.map((entry) => entry.version), named.map((entry) => entry.name)],
    );
    if (moved) console.log(`moved ${moved} squashed version(s) out of Supabase's migration history`);
  } catch (error) {
    console.log(`Supabase's migration history was not aligned: ${error instanceof Error ? error.message : error}`);
  }
}

/** A migration's text as Supabase keeps it: split at its semicolons, so compared without them and without white space. */
const squeezed = (text) => text.replace(/[\s;]/g, "");
const versionOf = (file) => file.split("_", 1)[0];

/**
 * What Supabase's own tooling has applied of the pending files (D1056): version to the statements it ran, squeezed. Its GitHub integration
 * (the "Supabase Preview" check) runs a pushed migration on production itself, seconds after the push and before this script, and keeps in
 * `supabase_migrations.schema_migrations` the statements it ran; a row this script writes has none. On 18 December 2026 that left six
 * files applied and none in the ledger, and the release failed on the first (`column "width_mm" ... already exists`). A database without
 * that table, or with one of another shape, has nothing applied this way.
 */
async function ranBySupabase(pending) {
  try {
    const [{ present }] = await sql`select to_regclass('supabase_migrations.schema_migrations') is not null as present`;
    if (!present || pending.length === 0) return new Map();
    const rows = await sql.unsafe(
      `SELECT version, array_to_string(statements, '') AS ran FROM supabase_migrations.schema_migrations
        WHERE version = ANY($1::text[]) AND cardinality(statements) > 0`,
      [pending.map((entry) => versionOf(entry.file))],
    );
    return new Map(rows.map((row) => [row.version, squeezed(row.ran)]));
  } catch (error) {
    console.log(`Supabase's migration history was not read: ${error instanceof Error ? error.message : error}`);
    return new Map();
  }
}

let failed = false;
/** How many pending files Supabase's integration had applied, so the closing line says what this run ran and what it only recorded. */
let recordedOnly = 0;

try {
  await sql`select pg_advisory_lock(${LOCK})`;
  await sql.unsafe(CREATE_LEDGER);

  const files = await readMigrations();
  let recorded = new Map((await sql.unsafe(`SELECT file, checksum FROM ${LEDGER}`)).map((row) => [row.file, row.checksum]));
  if (baselineThrough) {
    if (recorded.size > 0) {
      console.error("The ledger already has rows; --baseline-through is only for an empty one.");
      process.exit(1);
    }
    const known = files.find((entry) => entry.file === baselineThrough);
    if (!known) {
      console.error(`${baselineThrough} is not a migration file.`);
      process.exit(1);
    }
    const upTo = files.filter((entry) => entry.file <= baselineThrough);
    await sql.begin(async (tx) => {
      for (const entry of upTo) {
        await tx.unsafe(`INSERT INTO ${LEDGER} (file, checksum, applied_by) VALUES ($1, $2, 'baseline')`, [entry.file, entry.checksum]);
      }
    });
    console.log(`Recorded ${upTo.length} files up to ${baselineThrough} as applied (not run).`);
    recorded = new Map(upTo.map((entry) => [entry.file, entry.checksum]));
  }
  if (recorded.size === 0) {
    console.error(
      "The ledger is empty. Record the files that are already applied first " +
        "(node scripts/db-migrate.mjs --baseline-through=<last applied file>); applying everything would repeat them.",
    );
    process.exit(1);
  }

  const onDisk = new Set(files.map((entry) => entry.file));
  // Squashed files (supabase/archive/<cut>/) are applied history, not missing ones.
  const archived = new Set(
    existsSync(archiveDir) ? readdirSync(archiveDir).flatMap((cut) => readdirSync(path.join(archiveDir, cut)).filter((file) => file.endsWith(".sql"))) : [],
  );
  const edited = files.filter((entry) => recorded.has(entry.file) && recorded.get(entry.file) !== entry.checksum);
  const missing = [...recorded.keys()].filter((file) => !onDisk.has(file) && !archived.has(file));
  const pending = files.filter((entry) => !recorded.has(entry.file));
  const newest = [...recorded.keys()].sort().at(-1);
  const older = pending.filter((entry) => newest && entry.file < newest);

  const report = [
    `Migrations in ${migrationsDir.split("/").slice(-3).join("/")}: ${files.length}, recorded ${recorded.size}, pending ${pending.length}` +
      `${archived.size ? `, squashed into a baseline ${archived.size}` : ""}.`,
    ...pending.map((entry) => `  pending: ${entry.file}${recorded.has(baselineThroughOf(entry.sql) ?? "") ? " (a baseline of what is applied: recorded, not run)" : ""}`),
    ...older.map((entry) => `  note: ${entry.file} is older than the newest applied file (a lane merged late); it is applied now, in order.`),
    ...edited.map((entry) => `  EDITED after it was applied: ${entry.file}`),
    ...missing.map((file) => `  missing on disk: ${file}`),
  ];

  if (args.has("--status")) {
    summary(report);
    // For a workflow deciding its path (.github/workflows/ci.yml): are there files production has not had?
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `pending=${pending.length > 0}\n`);
    process.exit(edited.length ? 1 : 0);
  }
  if (edited.length) {
    summary([...report, "", "Refusing to run: an applied migration was edited. Put the change in a new migration."]);
    process.exit(1);
  }
  if (pending.length === 0) {
    summary(report);
    process.exit(0);
  }

  const elsewhere = await ranBySupabase(pending);
  for (const entry of pending) {
    const started = Date.now();
    const record = (executor) =>
      executor.unsafe(`INSERT INTO ${LEDGER} (file, checksum, applied_by) VALUES ($1, $2, $3)`, [
        entry.file,
        entry.checksum,
        process.env.GITHUB_ACTIONS ? "ci" : "manual",
      ]);
    const cut = baselineThroughOf(entry.sql);
    if (cut && recorded.has(cut)) {
      // The baseline is the squashed files, which this database has had: recorded so, never run over them.
      await sql.unsafe(`INSERT INTO ${LEDGER} (file, checksum, applied_by) VALUES ($1, $2, 'baseline')`, [entry.file, entry.checksum]);
      console.log(`recorded ${entry.file} (a baseline through ${cut}, which is applied) without running it`);
      continue;
    }
    const ran = elsewhere.get(versionOf(entry.file));
    if (ran !== undefined && ran === squeezed(entry.sql)) {
      // Supabase's GitHub integration applied this file's own text (D1056): recorded, never run a second time.
      await sql.unsafe(`INSERT INTO ${LEDGER} (file, checksum, applied_by) VALUES ($1, $2, 'supabase')`, [entry.file, entry.checksum]);
      console.log(`recorded ${entry.file} (Supabase's GitHub integration had applied it, statement for statement) without running it`);
      recordedOnly += 1;
      continue;
    }
    if (ran !== undefined) {
      failed = true;
      summary([
        ...report,
        "",
        `FAILED ${entry.file} (not run): Supabase's GitHub integration applied this version with other statements than the file holds now, ` +
          "so the database has what the file said when it was first pushed. Put the change in a new migration, and the file back as it was pushed.",
      ]);
      break;
    }
    if (runsOutsideTransaction(entry.sql)) {
      try {
        await applyOutsideTransaction(entry.sql);
        await record(sql);
      } catch (error) {
        failed = true;
        const dropped = await dropHalfBuilt(entry.sql);
        summary([
          ...report,
          "",
          `FAILED ${entry.file} (run outside a transaction: statements before the failing one stay applied, and are written to run again; ` +
            `${dropped.length ? `dropped the half-built ${dropped.join(", ")}` : "no half-built index was left"}): ${error instanceof Error ? error.message : error}`,
        ]);
        break;
      }
    } else {
      try {
        await sql.begin(async (tx) => {
          await tx.unsafe("SET LOCAL lock_timeout = '30s'");
          await tx.unsafe("SET LOCAL statement_timeout = '10min'");
          await tx.unsafe(LIFT_TRANSACTION_LIMIT.local);
          await tx.unsafe(entry.sql);
          await record(tx);
        });
      } catch (error) {
        failed = true;
        summary([...report, "", `FAILED ${entry.file} (rolled back, nothing from it is applied): ${error instanceof Error ? error.message : error}`]);
        break;
      }
    }
    // Keep Supabase's own history in step where it can be (its versions are timestamps).
    try {
      const [version, ...rest] = entry.file.replace(/\.sql$/, "").split("_");
      await sql.unsafe(
        "INSERT INTO supabase_migrations.schema_migrations (version, name) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        [version, rest.join("_")],
      );
    } catch {
      /* the history table is Supabase's own; the ledger is the record that matters */
    }
    console.log(`applied ${entry.file} in ${Date.now() - started} ms`);
  }
  if (!failed) {
    // Every pending file is applied and recorded: the result is said, and nothing below may change it (D1057).
    settled = true;
    summary([
      ...report,
      "",
      `Applied ${pending.length - recordedOnly} migration(s).` +
        (recordedOnly ? ` Recorded ${recordedOnly} that Supabase's GitHub integration had applied (D1056), without running them.` : ""),
    ]);
    await alignSupabaseHistory(files);
  }
} finally {
  try {
    await sql`select pg_advisory_unlock(${LOCK})`;
  } catch {
    /* the connection is closing anyway */
  }
  await sql.end();
}
process.exit(failed ? 1 : 0);
