import "server-only";

import { createHash } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { readLessonBody } from "@/lib/courses";
import { NARRATION_PROBLEMS, NARRATION_STATES, NARRATION_TRIES, type NarrationProblem, type NarrationState } from "@/lib/courses-model";
import { aiAudioMarks, joinMp3, withAiId3, withoutId3 } from "@/lib/mp3-id3";
import {
  defaultNarrationVoice,
  isNarrationRate,
  isNarrationVoice,
  NARRATION_BYTES_A_SECOND,
  NARRATION_CHARACTERS_A_MONTH,
  NARRATION_TEXT_MAX,
  narrationPieces,
  narrationScript,
  narrationSeconds,
  narrationSsml,
  type NarrationRate,
} from "@/lib/narration";
import { richTextPlain } from "@/lib/rich-text-doc";
import { lessonPartLines, readMarks } from "@/lib/slides";

import { AI_SOURCE_TYPE, aiSourceXmp } from "./ai-pictures";
import { recordUsage } from "./ai-usage";
import { log } from "./log";
import { SpeechError, speakSsml, speechOn } from "./speech";
import { secretBucket } from "./supabase-admin";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Lessons read aloud by an AI voice (D1001, `docs/courses.md` C3b.1). The owner (or the AI manager) asks for a lesson or a whole course; a
 * run takes the waiting lessons one by one (right after the asking, then the five-minute dispatcher): the lesson's words in pieces to Azure
 * AI Speech in the EU (`speech.ts`), the MP3 pieces joined, marked as made by AI in their ID3 tag (AI Act Art. 50(2)), and kept in the
 * private bucket `course-audio`. A lesson whose words, voice and pace are what its file was read from is not read again, and costs
 * nothing. A store's lessons are read within `NARRATION_CHARACTERS_A_MONTH` a month, counted from AI usage. Kaizena Flow's own courses are
 * its own store's (D466), so the platform has the same.
 */

export const NARRATION_BUCKET = "course-audio";
const FEATURE = "course_narration";
/** How long a signed address plays: an hour in the admin, six on the site (a reader who stays on a lesson). */
const ADMIN_SECONDS = 3600;
const SITE_SECONDS = 6 * 3600;

export type NarrationFiles = {
  upload(path: string, bytes: Uint8Array): Promise<boolean>;
  remove(paths: string[]): Promise<boolean>;
  signedUrl(path: string, seconds: number): Promise<string | null>;
};

let stand: NarrationFiles | null | undefined;
/** Tests only: a stand-in for the bucket, or `undefined` for the real one again. */
export function standInNarrationFiles(files: NarrationFiles | null | undefined): void {
  stand = files;
}

/** The bucket behind the secret key, or null when this server has none. */
export function narrationFiles(): NarrationFiles | null {
  if (stand !== undefined) return stand;
  const bucket = secretBucket(NARRATION_BUCKET);
  if (!bucket) return null;
  return {
    async upload(path, bytes) {
      const { error } = await bucket.upload(path, bytes, { contentType: "audio/mpeg", cacheControl: "3600", upsert: true });
      if (error) log("error", "narration.store_failed", {}, error);
      return !error;
    },
    async remove(paths) {
      if (paths.length === 0) return true;
      const { error } = await bucket.remove(paths);
      if (error) log("error", "narration.remove_failed", {}, error);
      return !error;
    },
    async signedUrl(path, seconds) {
      const { data, error } = await bucket.createSignedUrl(path, seconds);
      return error || !data ? null : data.signedUrl;
    },
  };
}

/** What a file is read from: the words, the voice and the pace. */
const hashOf = (script: string, voice: string, rate: number) => createHash("sha256").update(`${voice}\n${rate}\n${script}`).digest("hex");

/** The characters the store's lessons were read in this calendar month (UTC). */
export async function narrationCharactersThisMonth(storeId: string): Promise<number> {
  const row = await typedRow(
    z.object({ used: col.int }),
    sql`select coalesce(sum(u.characters), 0)::int as used from commerce.ai_usage u
         where u.store_id = ${storeId}::uuid and u.feature = ${FEATURE} and u.created_at >= date_trunc('month', now())`,
  );
  return row?.used ?? 0;
}

// ---------------------------------------------------------------------------
// What the admin shows
// ---------------------------------------------------------------------------

export type LessonNarration = {
  /** Null: never asked for. */
  state: NarrationState | null;
  problem: NarrationProblem | null;
  /** The voice and pace asked for, or the store's language's voice and its own pace. */
  voice: string;
  rate: NarrationRate;
  /** The file: its voice, length, when it was made, and whether the lesson changed since; a signed address to play it. */
  madeVoice: string | null;
  seconds: number | null;
  madeAt: string | null;
  stale: boolean;
  url: string | null;
  /** The seconds each part of the lesson begins at in the file (D1002), or null for a file read before parts were kept. */
  marks: number[] | null;
};

const NARRATION_ROW = z.object({
  lesson_id: col.uuid,
  voice: col.text,
  rate: col.int,
  state: z.enum(NARRATION_STATES),
  problem: z.enum(NARRATION_PROBLEMS).nullable(),
  path: col.textOrNull,
  made_voice: col.textOrNull,
  hash: col.textOrNull,
  seconds: col.int.nullable(),
  made_at: col.timestampOrNull,
  marks: z.unknown(),
  title: col.text,
  body: z.unknown(),
});
type NarrationRow = z.infer<typeof NARRATION_ROW>;

/** Whether the lesson's words, voice or pace moved since its file was read. */
const staleOf = (row: Pick<NarrationRow, "path" | "hash" | "voice" | "rate" | "title" | "body">) =>
  row.path !== null && row.hash !== hashOf(narrationScript(row.title, readLessonBody(row.body)), row.voice, row.rate);

/** A lesson's narration as its admin page shows it. */
export async function lessonNarration(storeId: string, lessonId: string, locale: string | null): Promise<LessonNarration> {
  const row = await typedRow(
    NARRATION_ROW,
    sql`select n.lesson_id, n.voice, n.rate, n.state, n.problem, n.path, n.made_voice, n.hash, n.seconds, n.made_at, n.marks, l.title, l.body
          from commerce.course_narrations n
          join commerce.course_lessons l on l.store_id = n.store_id and l.id = n.lesson_id
         where n.store_id = ${storeId}::uuid and n.lesson_id = ${lessonId}::uuid`,
  );
  if (!row) return { state: null, problem: null, voice: defaultNarrationVoice(locale).id, rate: 0, madeVoice: null, seconds: null, madeAt: null, stale: false, url: null, marks: null };
  const files = row.path ? narrationFiles() : null;
  return {
    state: row.state,
    problem: row.problem,
    voice: row.voice,
    rate: isNarrationRate(row.rate) ? row.rate : 0,
    madeVoice: row.made_voice,
    seconds: row.seconds,
    madeAt: row.made_at,
    stale: staleOf(row),
    url: files && row.path ? await files.signedUrl(row.path, ADMIN_SECONDS) : null,
    marks: row.path ? readMarks(row.marks) : null,
  };
}

export type CourseNarration = {
  /** Lessons with words to read. */
  lessons: number;
  /** Read aloud and up to date; waiting or being made; read before the lesson changed; failed. */
  made: number;
  waiting: number;
  stale: number;
  failed: number;
  /** Each lesson's mark for the course's list. */
  marks: Record<string, "made" | "waiting" | "stale" | "failed">;
  /** The voice the course was last read in, else the store's language's. */
  voice: string;
};

/** The course's lessons read aloud, for its admin page and the AI manager. */
export async function courseNarration(storeId: string, courseId: string, locale: string | null): Promise<CourseNarration> {
  const rows = await typedRows(
    z.object({
      id: col.uuid,
      title: col.text,
      body: z.unknown(),
      voice: col.textOrNull,
      rate: col.int.nullable(),
      state: z.enum(NARRATION_STATES).nullable(),
      path: col.textOrNull,
      hash: col.textOrNull,
      asked_at: col.timestampOrNull,
    }),
    sql`select l.id, l.title, l.body, n.voice, n.rate, n.state, n.path, n.hash, n.asked_at
          from commerce.course_lessons l
          left join commerce.course_narrations n on n.store_id = l.store_id and n.lesson_id = l.id
         where l.store_id = ${storeId}::uuid and l.course_id = ${courseId}::uuid
         order by l.position, l.created_at`,
  );
  const out: CourseNarration = { lessons: 0, made: 0, waiting: 0, stale: 0, failed: 0, marks: {}, voice: defaultNarrationVoice(locale).id };
  let latest = "";
  for (const r of rows) {
    if (richTextPlain(readLessonBody(r.body)).length > 0) out.lessons += 1;
    if (!r.state || !r.voice) continue;
    if (r.asked_at && r.asked_at > latest && isNarrationVoice(r.voice)) {
      latest = r.asked_at;
      out.voice = r.voice;
    }
    const mark =
      r.state === "waiting" || r.state === "making"
        ? "waiting"
        : r.state === "failed"
          ? "failed"
          : staleOf({ path: r.path, hash: r.hash, voice: r.voice, rate: r.rate ?? 0, title: r.title, body: r.body })
            ? "stale"
            : "made";
    out[mark] += 1;
    out.marks[r.id] = mark;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Asking
// ---------------------------------------------------------------------------

export type NarrationAsk = { ok: true; asked: number; left: number } | { ok: false; problem: "off" | "ceiling" | "invalid" | "not_found" };

/**
 * Lessons of the store asked to be read aloud in a voice at a pace (all of `lessonIds` that are the store's; a lesson already waiting is
 * asked again in the new voice). Refused while this server has no speech key, or when the month's characters are spent.
 */
export async function askNarration(storeId: string, lessonIds: readonly string[], voice: string, rate: number, accountId: string | null): Promise<NarrationAsk> {
  if (!isNarrationVoice(voice) || !isNarrationRate(rate) || lessonIds.some((id) => !z.uuid().safeParse(id).success)) return { ok: false, problem: "invalid" };
  if (!speechOn()) return { ok: false, problem: "off" };
  const left = NARRATION_CHARACTERS_A_MONTH - (await narrationCharactersThisMonth(storeId));
  if (left <= 0) return { ok: false, problem: "ceiling" };
  if (lessonIds.length === 0) return { ok: true, asked: 0, left };
  const asked = await typedRows(
    z.object({ lesson_id: col.uuid }),
    sql`
      insert into commerce.course_narrations (store_id, lesson_id, voice, rate, state, asked_by, asked_at)
      select l.store_id, l.id, ${voice}, ${rate}, 'waiting', ${accountId}::uuid, now()
        from commerce.course_lessons l
       where l.store_id = ${storeId}::uuid and l.id = any(${`{${lessonIds.join(",")}}`}::uuid[])
      on conflict (store_id, lesson_id) do update
         set voice = excluded.voice, rate = excluded.rate, state = 'waiting', problem = null, tries = 0, asked_by = excluded.asked_by,
             asked_at = now(), claimed_at = null, updated_at = now()
      returning lesson_id
    `,
  );
  if (asked.length === 0) return { ok: false, problem: "not_found" };
  log("info", "narration.asked", { storeId, lessons: asked.length });
  return { ok: true, asked: asked.length, left };
}

/**
 * The course's lessons that need reading (never read, failed, or changed since) asked for in one voice: the one given, else the voice the
 * course was last read in. `all` asks for every lesson with words, even those up to date (a new voice for the whole course).
 */
export async function askCourseNarration(
  storeId: string,
  courseId: string,
  options: { voice?: string | null; rate?: number; all?: boolean; locale: string | null; accountId: string | null },
): Promise<NarrationAsk & { voice?: string }> {
  const now = await courseNarration(storeId, courseId, options.locale);
  const voice = options.voice ?? now.voice;
  const lessons = await typedRows(
    z.object({ id: col.uuid, body: z.unknown() }),
    sql`select l.id, l.body from commerce.course_lessons l where l.store_id = ${storeId}::uuid and l.course_id = ${courseId}::uuid`,
  );
  const wanted = lessons
    .filter((l) => richTextPlain(readLessonBody(l.body)).length > 0)
    .filter((l) => options.all || (options.voice && options.voice !== now.voice) || !now.marks[l.id] || now.marks[l.id] === "stale" || now.marks[l.id] === "failed")
    .map((l) => l.id);
  const asked = await askNarration(storeId, wanted, voice, options.rate ?? 0, options.accountId);
  return asked.ok ? { ...asked, voice } : asked;
}

/** A lesson's narration taken away: its row and its file. */
export async function removeNarration(storeId: string, lessonId: string): Promise<boolean> {
  const gone = await typedRow(
    z.object({ path: col.textOrNull }),
    sql`delete from commerce.course_narrations where store_id = ${storeId}::uuid and lesson_id = ${lessonId}::uuid returning path`,
  );
  if (gone?.path) await forgetNarrationFiles([gone.path]);
  return gone !== null;
}

/** Files of lessons or courses being deleted (their rows go with the lesson). */
export async function forgetNarrationFiles(paths: readonly string[]): Promise<void> {
  const files = narrationFiles();
  if (files && paths.length > 0) await files.remove([...paths]);
}

// ---------------------------------------------------------------------------
// Making
// ---------------------------------------------------------------------------

const CLAIMED = z.object({
  store_id: col.uuid,
  lesson_id: col.uuid,
  voice: col.text,
  rate: col.int,
  path: col.textOrNull,
  hash: col.textOrNull,
  tries: col.int,
  asked_by: z.uuid().nullable(),
});
type Claimed = z.infer<typeof CLAIMED>;

/** The longest-waiting lesson, taken for this run; one taken by a run that stopped ten minutes ago is taken again. */
async function claim(): Promise<Claimed | null> {
  return typedRow(
    CLAIMED,
    sql`
      update commerce.course_narrations n
         set state = 'making', claimed_at = now(), updated_at = now()
       where (n.store_id, n.lesson_id) = (
               select w.store_id, w.lesson_id from commerce.course_narrations w
                where w.state = 'waiting' or (w.state = 'making' and w.claimed_at < now() - interval '10 minutes')
                order by w.asked_at
                limit 1
                  for update skip locked)
      returning n.store_id, n.lesson_id, n.voice, n.rate, n.path, n.hash, n.tries, n.asked_by
    `,
  );
}

async function failed(job: Claimed, problem: NarrationProblem): Promise<"failed"> {
  await db().execute(sql`
    update commerce.course_narrations set state = 'failed', problem = ${problem}, claimed_at = null, updated_at = now()
     where store_id = ${job.store_id}::uuid and lesson_id = ${job.lesson_id}::uuid`);
  log("warn", "narration.failed", { storeId: job.store_id, lessonId: job.lesson_id, problem });
  return "failed";
}

export type NarrationDeps = { fetch?: typeof fetch; files?: NarrationFiles | null };

/** One taken lesson read aloud and kept; what came of it. */
async function makeOne(job: Claimed, deps: NarrationDeps): Promise<"made" | "same" | "failed" | "later" | "gone"> {
  const lesson = await typedRow(
    z.object({ title: col.text, body: z.unknown() }),
    sql`select l.title, l.body from commerce.course_lessons l where l.store_id = ${job.store_id}::uuid and l.id = ${job.lesson_id}::uuid`,
  );
  if (!lesson) return "gone";
  const body = readLessonBody(lesson.body);
  if (richTextPlain(body).length === 0) return failed(job, "no_text");
  const script = narrationScript(lesson.title, body);
  if (script.length > NARRATION_TEXT_MAX) return failed(job, "too_long");
  const rate = isNarrationRate(job.rate) ? job.rate : 0;
  const hash = hashOf(script, job.voice, rate);
  const done = sql`state = 'made', problem = null, tries = 0, claimed_at = null, updated_at = now()`;
  if (job.path && job.hash === hash) {
    await db().execute(sql`update commerce.course_narrations set ${done} where store_id = ${job.store_id}::uuid and lesson_id = ${job.lesson_id}::uuid`);
    return "same";
  }
  if ((await narrationCharactersThisMonth(job.store_id)) + script.length > NARRATION_CHARACTERS_A_MONTH) return failed(job, "ceiling");
  const files = deps.files === undefined ? narrationFiles() : deps.files;
  if (!files) return failed(job, "storage");

  const usage = { storeId: job.store_id, feature: FEATURE, accountId: job.asked_by } as const;
  // Read part by part (the lesson's title, then each heading, D1002), so the seconds each part begins at are known: a slide turns there.
  const parts = lessonPartLines(lesson.title, body).map((lines) => narrationPieces(lines.join("\n")));
  const pieces = parts.flat();
  const audio: Uint8Array[] = [];
  const marks: number[] = [];
  let bytes = 0;
  let spoken = 0;
  try {
    for (const part of parts) {
      marks.push(Math.round((bytes / NARRATION_BYTES_A_SECOND) * 100) / 100);
      for (const piece of part) {
        const said = await speakSsml(narrationSsml(piece, job.voice, rate), { fetch: deps.fetch });
        audio.push(said);
        bytes += withoutId3(said).length;
        spoken += piece.length;
      }
    }
  } catch (error) {
    if (!(error instanceof SpeechError)) throw error;
    await recordUsage(usage, { source: "platform", provider: "azure-speech", model: "neural", kind: "speech", requests: audio.length + 1, failed: true, amounts: { characters: spoken } });
    if (error.kind === "again" && job.tries + 1 < NARRATION_TRIES) {
      await db().execute(sql`
        update commerce.course_narrations set state = 'waiting', tries = tries + 1, claimed_at = null, updated_at = now()
         where store_id = ${job.store_id}::uuid and lesson_id = ${job.lesson_id}::uuid`);
      log("warn", "narration.later", { storeId: job.store_id, lessonId: job.lesson_id, status: error.status });
      return "later";
    }
    log("error", "narration.speech_refused", { storeId: job.store_id, lessonId: job.lesson_id, status: error.status, kind: error.kind });
    return failed(job, "speech");
  }
  const file = withAiId3(joinMp3(audio), { title: lesson.title, sourceType: AI_SOURCE_TYPE.made, xmp: aiSourceXmp("made") });
  // The AI Act's mark is read back from the very bytes kept: a file without it is never stored.
  if (aiAudioMarks(file).sourceType !== AI_SOURCE_TYPE.made) throw new Error("A narration's AI mark could not be read back.");
  const seconds = narrationSeconds(file.length);
  await recordUsage(usage, {
    source: "platform",
    provider: "azure-speech",
    model: "neural",
    kind: "speech",
    requests: pieces.length,
    amounts: { characters: spoken, audioBytes: file.length, audioSeconds: seconds },
  });
  const path = `${job.store_id}/${job.lesson_id}/${hash.slice(0, 16)}.mp3`;
  if (!(await files.upload(path, file))) return failed(job, "storage");
  const kept = await typedRow(
    z.object({ lesson_id: col.uuid }),
    sql`update commerce.course_narrations
           set ${done}, path = ${path}, made_voice = voice, hash = ${hash}, seconds = ${seconds}, characters = ${spoken}, made_at = now(),
               marks = ${JSON.stringify(marks)}::jsonb
         where store_id = ${job.store_id}::uuid and lesson_id = ${job.lesson_id}::uuid and state = 'making'
        returning lesson_id`,
  );
  // The lesson was deleted, or asked again in another voice, while it was read: the new file is not this row's.
  if (!kept) {
    await files.remove([path]);
    return "gone";
  }
  if (job.path && job.path !== path) await files.remove([job.path]);
  log("info", "narration.made", { storeId: job.store_id, lessonId: job.lesson_id, seconds, characters: spoken, pieces: pieces.length });
  return "made";
}

/**
 * The waiting lessons read aloud, the longest-waiting first, until none waits or `deadline` (a time in ms) is near: the dispatcher's job
 * every five minutes, and the work right after an owner asks. An idle run is one statement. A lesson's own failure is its row's; anything
 * else (the database) throws for the job's record.
 */
export async function makeNarrations(options: { deadline?: number } & NarrationDeps = {}): Promise<{ made: number; failed: number; later: number }> {
  const deadline = options.deadline ?? Date.now() + 120_000;
  const result = { made: 0, failed: 0, later: 0 };
  while (Date.now() < deadline - 30_000) {
    const job = await claim();
    if (!job) break;
    const outcome = await makeOne(job, options);
    if (outcome === "made" || outcome === "same") result.made += 1;
    else if (outcome === "failed") result.failed += 1;
    else if (outcome === "later") {
      result.later += 1;
      break;
    }
  }
  return result;
}

/**
 * The waiting lessons read right after this request's answer (`after()`), for about a minute and a half; outside a request (a test, a
 * script) nothing is started here and the dispatcher reads them.
 */
export async function makeNarrationsSoon(): Promise<void> {
  const { after } = await import("next/server");
  try {
    after(() => makeNarrations({ deadline: Date.now() + 100_000 }).then(() => undefined));
  } catch {
    // Outside a request: the five-minute dispatcher takes them.
  }
}

// ---------------------------------------------------------------------------
// The site
// ---------------------------------------------------------------------------

/** A lesson's file for a reader the lesson lets in: a signed address and its length; null without one. */
export async function siteNarration(storeId: string, lessonId: string): Promise<{ url: string; seconds: number | null; marks: number[] | null } | null> {
  const row = await typedRow(
    z.object({ path: col.text, seconds: col.int.nullable(), marks: z.unknown() }),
    sql`select n.path, n.seconds, n.marks from commerce.course_narrations n
         where n.store_id = ${storeId}::uuid and n.lesson_id = ${lessonId}::uuid and n.path is not null`,
  );
  const files = row ? narrationFiles() : null;
  const url = row && files ? await files.signedUrl(row.path, SITE_SECONDS) : null;
  return row && url ? { url, seconds: row.seconds, marks: readMarks(row.marks) } : null;
}
