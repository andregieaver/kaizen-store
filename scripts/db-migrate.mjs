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
// has <file>, since it is the squashed files themselves; a file already applied and
// edited since is refused (a new migration, never an edit of an applied one); one run at a time
// (an advisory lock); MIGRATE_EXPECT, when set, must appear in the connection string, so a wrong
// secret never reaches the wrong database.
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
 * A marked file's statements, each on its own (outside a transaction, as `create index concurrently` must run). The limits are the
 * session's, set for these statements and put back after: a concurrent build blocks no writes, so it may take longer than a file in a
 * transaction, and it still gives up waiting for a lock after 30 s.
 */
async function applyOutsideTransaction(text) {
  await sql.unsafe("SET lock_timeout = '30s'");
  await sql.unsafe("SET statement_timeout = '30min'");
  try {
    for (const statement of statementsOf(text)) await sql.unsafe(statement);
  } finally {
    await sql.unsafe("RESET lock_timeout");
    await sql.unsafe("RESET statement_timeout");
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

/**
 * Supabase's own history (`supabase_migrations.schema_migrations`), which its GitHub integration (the "Supabase Preview" check) compares
 * with `supabase/migrations`, kept to the files on disk once they are all applied. A squash takes its files out of the folder, so the
 * rows older than the oldest file on disk move to `schema_migrations_squashed` (kept, never dropped), and a baseline recorded without
 * running gets its row (both left the check red from the squash of 11 November 2026, D572, until 18 December). Rows newer than the
 * oldest file stay as they are. The ledger stays the record that matters: a failure here is printed and changes nothing else.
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
    const moved = await sql.begin(async (tx) => {
      await tx.unsafe("CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations_squashed (LIKE supabase_migrations.schema_migrations)");
      const gone = await tx.unsafe(
        `WITH gone AS (DELETE FROM supabase_migrations.schema_migrations WHERE version < $1 RETURNING *)
         INSERT INTO supabase_migrations.schema_migrations_squashed SELECT * FROM gone RETURNING version`,
        [oldest],
      );
      for (const { version, name } of named) {
        await tx.unsafe("INSERT INTO supabase_migrations.schema_migrations (version, name) VALUES ($1, $2) ON CONFLICT DO NOTHING", [version, name]);
      }
      return gone.length;
    });
    if (moved) console.log(`moved ${moved} squashed version(s) out of Supabase's migration history`);
  } catch (error) {
    console.log(`Supabase's migration history was not aligned: ${error instanceof Error ? error.message : error}`);
  }
}

let failed = false;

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
    await alignSupabaseHistory(files);
    summary([...report, "", `Applied ${pending.length} migration(s).`]);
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
