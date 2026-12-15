import "server-only";

import { createHash } from "node:crypto";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { readLessonBody } from "@/lib/courses";
import { PRESENTER_PROBLEMS, PRESENTER_STATES, type PresenterId, type PresenterPlace, type PresenterProblem, type PresenterState } from "@/lib/courses-model";
import { mp4TextCues, mp4XmpSourceType, withMp4Xmp } from "@/lib/mp4-box";
import { isNarrationRate, isNarrationVoice, NARRATION_TEXT_MAX, narrationScript, narrationSsml, type NarrationRate } from "@/lib/narration";
import {
  cueMarks,
  isPresenterId,
  isPresenterPlace,
  poseOf,
  PRESENTER_HOURS,
  PRESENTER_LESSON_SECONDS,
  PRESENTER_SECONDS_A_MONTH,
  PRESENTER_TRIES,
  PRESENTERS,
  presenterOf,
  presenterSeconds,
  presenterVoice,
  readCues,
  storedCues,
  type Cue,
} from "@/lib/presenter";
import { richTextPlain } from "@/lib/rich-text-doc";
import { lessonPartLines, readMarks } from "@/lib/slides";

import { AI_SOURCE_TYPE, aiSourceXmp } from "./ai-pictures";
import { recordUsage } from "./ai-usage";
import { avatarOn, createAvatarJob, deleteAvatarJob, downloadAvatarVideo, getAvatarJob } from "./avatar";
import { courseBucket, type CourseFiles, SIGNED_SECONDS } from "./course-files";
import { log } from "./log";
import { SpeechError } from "./speech";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Lessons presented by a stock AI presenter (D1004, `docs/courses.md` C3b.3). The owner (or the AI manager, with their yes) asks for a
 * lesson or a whole course; a run sends each waiting lesson's words to Azure AI Speech's batch avatar service in the EU (`avatar.ts`), and
 * later runs ask after the videos (right after the asking, then the five-minute dispatcher). A made video is fetched, its captions read
 * from its embedded track (they turn the slides, D1002), marked as made by AI in its XMP (AI Act Art. 50(2)), kept in the private bucket
 * `course-video`, and deleted at Azure. A store's lessons are presented within `PRESENTER_SECONDS_A_MONTH`, counted from AI usage and
 * the minutes held by videos being made. Kaizena Flow's own courses are its own store's (D466), so the platform has the same.
 */

export const PRESENTER_BUCKET = "course-video";
const FEATURE = "course_presenter";
/** How often one video is asked after. */
const CHECK_SECONDS = 20;

export type PresenterFiles = CourseFiles;
const bucket = courseBucket(PRESENTER_BUCKET, "video/mp4", "presenter");

/** Tests only: a stand-in for the bucket, or `undefined` for the real one again. */
export function standInPresenterFiles(files: PresenterFiles | null | undefined): void {
  bucket.standIn(files);
}

/** The bucket behind the secret key, or null when this server has none. */
export const presenterFiles = bucket.files;

/** What a video is made from: the words, the presenter in their pose, the voice and the pace. */
const hashOf = (script: string, presenter: string, pose: string, voice: string, rate: number) =>
  createHash("sha256").update(`${presenter}\n${pose}\n${voice}\n${rate}\n${script}`).digest("hex");

/**
 * The seconds of the store's month (UTC): `used` by videos made (AI usage) and `held` for those waiting or being made (their foreseen
 * length), so two owners asking at once cannot pass the month's minutes.
 */
export async function presenterSecondsThisMonth(storeId: string): Promise<{ used: number; held: number; left: number }> {
  const row = await typedRow(
    z.object({ used: col.int, held: col.int }),
    sql`select
          (select coalesce(sum(u.audio_seconds), 0)::int from commerce.ai_usage u
            where u.store_id = ${storeId}::uuid and u.feature = ${FEATURE} and u.created_at >= date_trunc('month', now())) as used,
          (select coalesce(sum(p.estimate), 0)::int from commerce.course_presenters p
            where p.store_id = ${storeId}::uuid and p.state in ('waiting', 'making')) as held`,
  );
  const used = row?.used ?? 0;
  const held = row?.held ?? 0;
  return { used, held, left: Math.max(0, PRESENTER_SECONDS_A_MONTH - used - held) };
}

// ---------------------------------------------------------------------------
// What the admin shows
// ---------------------------------------------------------------------------

export type LessonPresenter = {
  /** Null: never asked for. */
  state: PresenterState | null;
  problem: PresenterProblem | null;
  /** The presenter, pose, voice, pace and place asked for, or the defaults (the first presenter, in the store's language). */
  presenter: PresenterId;
  pose: string;
  voice: string;
  rate: NarrationRate;
  place: PresenterPlace;
  /** The video: who presents it, its length, when it was made, whether the lesson changed since; a signed address to play it. */
  madePresenter: PresenterId | null;
  seconds: number | null;
  madeAt: string | null;
  stale: boolean;
  url: string | null;
  /** Whether the video came with captions (they turn the slides). */
  captions: boolean;
  /** The video's foreseen length while it waits or is made, else for the lesson as it is now. */
  estimate: number;
};

const PRESENTER_ROW = z.object({
  presenter: col.text,
  pose: col.text,
  voice: col.text,
  rate: col.int,
  place: col.text,
  state: z.enum(PRESENTER_STATES),
  problem: z.enum(PRESENTER_PROBLEMS).nullable(),
  path: col.textOrNull,
  made_presenter: col.textOrNull,
  hash: col.textOrNull,
  seconds: col.int.nullable(),
  made_at: col.timestampOrNull,
  estimate: col.int,
  has_cues: z.boolean(),
  title: col.text,
  body: z.unknown(),
});

type StaleOf = { path: string | null; hash: string | null; presenter: string; pose: string; voice: string; rate: number; title: string; body: unknown };
/** Whether the lesson's words, or the presenter, pose, voice or pace, moved since its video was made. */
const staleOf = (row: StaleOf) =>
  row.path !== null && row.hash !== hashOf(narrationScript(row.title, readLessonBody(row.body)), row.presenter, row.pose, row.voice, row.rate);

const defaults = (locale: string | null) => {
  const presenter = PRESENTERS[0];
  return { presenter: presenter.id, pose: presenter.poses[0], voice: presenterVoice(presenter, locale).id, rate: 0 as NarrationRate, place: "corner" as PresenterPlace };
};

/** A lesson's presenter as its admin page shows it. */
export async function lessonPresenter(storeId: string, lessonId: string, locale: string | null): Promise<LessonPresenter> {
  const row = await typedRow(
    PRESENTER_ROW,
    sql`select p.presenter, p.pose, p.voice, p.rate, p.place, p.state, p.problem, p.path, p.made_presenter, p.hash, p.seconds, p.made_at,
               p.estimate, p.cues is not null as has_cues, l.title, l.body
          from commerce.course_presenters p
          join commerce.course_lessons l on l.store_id = p.store_id and l.id = p.lesson_id
         where p.store_id = ${storeId}::uuid and p.lesson_id = ${lessonId}::uuid`,
  );
  if (!row) {
    const lesson = await typedRow(
      z.object({ title: col.text, body: z.unknown() }),
      sql`select l.title, l.body from commerce.course_lessons l where l.store_id = ${storeId}::uuid and l.id = ${lessonId}::uuid`,
    );
    const d = defaults(locale);
    const estimate = lesson ? presenterSeconds(narrationScript(lesson.title, readLessonBody(lesson.body)), 0) : 0;
    return { state: null, problem: null, ...d, madePresenter: null, seconds: null, madeAt: null, stale: false, url: null, captions: false, estimate };
  }
  const files = row.path ? presenterFiles() : null;
  const rate = isNarrationRate(row.rate) ? row.rate : 0;
  return {
    state: row.state,
    problem: row.problem,
    presenter: isPresenterId(row.presenter) ? row.presenter : PRESENTERS[0].id,
    pose: row.pose,
    voice: row.voice,
    rate,
    place: isPresenterPlace(row.place) ? row.place : "corner",
    madePresenter: row.made_presenter && isPresenterId(row.made_presenter) ? row.made_presenter : null,
    seconds: row.seconds,
    madeAt: row.made_at,
    stale: staleOf(row),
    url: files && row.path ? await files.signedUrl(row.path, SIGNED_SECONDS.admin) : null,
    captions: row.has_cues,
    estimate: row.state === "waiting" || row.state === "making" ? row.estimate : presenterSeconds(narrationScript(row.title, readLessonBody(row.body)), rate),
  };
}

export type CoursePresenter = {
  /** Lessons with words to present. */
  lessons: number;
  /** Presented and up to date; waiting or being made; made before the lesson changed; failed. */
  made: number;
  waiting: number;
  stale: number;
  failed: number;
  marks: Record<string, "made" | "waiting" | "stale" | "failed">;
  /** The presenter, voice and place the course was last presented in, else the defaults. */
  presenter: PresenterId;
  pose: string;
  voice: string;
  place: PresenterPlace;
  /** The foreseen seconds of the lessons not yet presented (or changed since, or failed). */
  todo: number;
};

/** The course's lessons presented, for its admin page and the AI manager. */
export async function coursePresenter(storeId: string, courseId: string, locale: string | null): Promise<CoursePresenter> {
  const rows = await typedRows(
    z.object({
      id: col.uuid,
      title: col.text,
      body: z.unknown(),
      presenter: col.textOrNull,
      pose: col.textOrNull,
      voice: col.textOrNull,
      rate: col.int.nullable(),
      place: col.textOrNull,
      state: z.enum(PRESENTER_STATES).nullable(),
      path: col.textOrNull,
      hash: col.textOrNull,
      asked_at: col.timestampOrNull,
    }),
    sql`select l.id, l.title, l.body, p.presenter, p.pose, p.voice, p.rate, p.place, p.state, p.path, p.hash, p.asked_at
          from commerce.course_lessons l
          left join commerce.course_presenters p on p.store_id = l.store_id and p.lesson_id = l.id
         where l.store_id = ${storeId}::uuid and l.course_id = ${courseId}::uuid
         order by l.position, l.created_at`,
  );
  const out: CoursePresenter = { lessons: 0, made: 0, waiting: 0, stale: 0, failed: 0, marks: {}, ...defaults(locale), todo: 0 };
  let latest = "";
  for (const r of rows) {
    const body = readLessonBody(r.body);
    if (richTextPlain(body).length === 0) continue;
    out.lessons += 1;
    const estimate = presenterSeconds(narrationScript(r.title, body), r.rate ?? 0);
    if (!r.state || !r.presenter || !r.pose || !r.voice) {
      out.todo += estimate;
      continue;
    }
    if (r.asked_at && r.asked_at > latest && isPresenterId(r.presenter) && isNarrationVoice(r.voice)) {
      latest = r.asked_at;
      out.presenter = r.presenter;
      out.pose = r.pose;
      out.voice = r.voice;
      if (r.place && isPresenterPlace(r.place)) out.place = r.place;
    }
    const mark =
      r.state === "waiting" || r.state === "making"
        ? "waiting"
        : r.state === "failed"
          ? "failed"
          : staleOf({ path: r.path, hash: r.hash, presenter: r.presenter, pose: r.pose, voice: r.voice, rate: r.rate ?? 0, title: r.title, body: r.body })
            ? "stale"
            : "made";
    out[mark] += 1;
    out.marks[r.id] = mark;
    if (mark === "stale" || mark === "failed") out.todo += estimate;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Asking
// ---------------------------------------------------------------------------

export type PresenterChoice = { presenter: string; pose?: string | null; voice?: string | null; rate?: number; place?: string | null };

export type PresenterAsk =
  | { ok: true; asked: number; seconds: number; left: number; over: number; tooLong: number }
  | { ok: false; problem: "off" | "ceiling" | "too_long" | "invalid" | "not_found" | "no_text"; left?: number };

/**
 * Lessons of the store asked to be presented (those of `lessonIds` that are the store's, in their order). Each lesson's video is foreseen
 * from its words; one over `PRESENTER_LESSON_SECONDS` is not asked (`tooLong`), and lessons are asked in order while the month's minutes
 * hold them (the rest are `over`: next month). A lesson whose video is being made is left to finish. Refused while this server makes no
 * avatar video, or when nothing fits the month.
 */
export async function askPresenter(
  storeId: string,
  lessonIds: readonly string[],
  choice: PresenterChoice,
  options: { locale: string | null; accountId: string | null },
): Promise<PresenterAsk> {
  const presenter = presenterOf(choice.presenter);
  const rate = choice.rate ?? 0;
  if (!presenter || !isNarrationRate(rate) || lessonIds.some((id) => !z.uuid().safeParse(id).success)) return { ok: false, problem: "invalid" };
  if (choice.voice && !isNarrationVoice(choice.voice)) return { ok: false, problem: "invalid" };
  if (choice.place && !isPresenterPlace(choice.place)) return { ok: false, problem: "invalid" };
  if (!avatarOn()) return { ok: false, problem: "off" };
  const pose = poseOf(presenter, choice.pose);
  const voice = choice.voice ?? presenterVoice(presenter, options.locale).id;
  const place = choice.place ?? "corner";
  const month = await presenterSecondsThisMonth(storeId);
  if (month.left <= 0) return { ok: false, problem: "ceiling", left: 0 };
  if (lessonIds.length === 0) return { ok: true, asked: 0, seconds: 0, left: month.left, over: 0, tooLong: 0 };
  const lessons = await typedRows(
    z.object({ id: col.uuid, title: col.text, body: z.unknown(), state: z.enum(PRESENTER_STATES).nullable(), estimate: col.int.nullable() }),
    sql`select l.id, l.title, l.body, p.state, p.estimate from commerce.course_lessons l
          left join commerce.course_presenters p on p.store_id = l.store_id and p.lesson_id = l.id
         where l.store_id = ${storeId}::uuid and l.id = any(${`{${lessonIds.join(",")}}`}::uuid[])`,
  );
  if (lessons.length === 0) return { ok: false, problem: "not_found" };
  const byId = new Map(lessons.map((l) => [l.id, l]));
  let left = month.left;
  let tooLong = 0;
  let over = 0;
  let empty = 0;
  let busy = 0;
  const wanted: { id: string; estimate: number }[] = [];
  for (const id of lessonIds) {
    const lesson = byId.get(id);
    if (!lesson) continue;
    if (lesson.state === "making") {
      busy += 1;
      continue;
    }
    const body = readLessonBody(lesson.body);
    if (richTextPlain(body).length === 0) {
      empty += 1;
      continue;
    }
    const script = narrationScript(lesson.title, body);
    const estimate = presenterSeconds(script, rate);
    if (estimate > PRESENTER_LESSON_SECONDS || script.length > NARRATION_TEXT_MAX) {
      tooLong += 1;
      continue;
    }
    // A lesson already waiting gives back what it held: it is asked again in the new choice.
    const back = lesson.state === "waiting" ? (lesson.estimate ?? 0) : 0;
    if (estimate > left + back) {
      over += 1;
      continue;
    }
    left = left + back - estimate;
    wanted.push({ id, estimate });
  }
  if (wanted.length === 0) {
    if (busy > 0 && tooLong === 0 && over === 0) return { ok: true, asked: 0, seconds: 0, left: month.left, over: 0, tooLong: 0 };
    if (tooLong > 0 && over === 0) return { ok: false, problem: "too_long" };
    if (over > 0) return { ok: false, problem: "ceiling", left: month.left };
    return { ok: false, problem: empty > 0 ? "no_text" : "not_found" };
  }
  const values = sql.join(
    wanted.map((w) => sql`(${w.id}::uuid, ${w.estimate}::int)`),
    sql`, `,
  );
  const asked = await typedRows(
    z.object({ lesson_id: col.uuid }),
    sql`
      insert into commerce.course_presenters (store_id, lesson_id, presenter, pose, voice, rate, place, state, estimate, asked_by, asked_at)
      select ${storeId}::uuid, w.id, ${presenter.id}, ${pose}, ${voice}, ${rate}, ${place}, 'waiting', w.estimate, ${options.accountId}::uuid, now()
        from (values ${values}) as w(id, estimate)
      on conflict (store_id, lesson_id) do update
         set presenter = excluded.presenter, pose = excluded.pose, voice = excluded.voice, rate = excluded.rate, place = excluded.place,
             state = 'waiting', problem = null, tries = 0, estimate = excluded.estimate, job = null, sent_at = null, checked_at = null,
             asked_by = excluded.asked_by, asked_at = now(), claimed_at = null, updated_at = now()
       where commerce.course_presenters.state <> 'making'
      returning lesson_id
    `,
  );
  const seconds = wanted.filter((w) => asked.some((a) => a.lesson_id === w.id)).reduce((n, w) => n + w.estimate, 0);
  log("info", "presenter.asked", { storeId, lessons: asked.length, seconds, over, tooLong });
  return { ok: true, asked: asked.length, seconds, left: Math.max(0, left), over, tooLong };
}

/**
 * The course's lessons that need presenting (never presented, failed, or changed since) asked for in one presenter: the one given, else
 * the one the course was last presented by. `all` asks for every lesson with words (a new presenter for the whole course).
 */
export async function askCoursePresenter(
  storeId: string,
  courseId: string,
  options: { choice?: Partial<PresenterChoice>; all?: boolean; locale: string | null; accountId: string | null },
): Promise<PresenterAsk & { presenter?: PresenterId }> {
  if (!avatarOn()) return { ok: false, problem: "off" };
  const now = await coursePresenter(storeId, courseId, options.locale);
  const newPresenter = options.choice?.presenter && options.choice.presenter !== now.presenter;
  const choice: PresenterChoice = {
    presenter: options.choice?.presenter ?? now.presenter,
    pose: options.choice?.pose ?? (newPresenter ? null : now.pose),
    voice: options.choice?.voice ?? (newPresenter ? null : now.voice),
    rate: options.choice?.rate ?? 0,
    place: options.choice?.place ?? now.place,
  };
  const lessons = await typedRows(
    z.object({ id: col.uuid, body: z.unknown() }),
    sql`select l.id, l.body from commerce.course_lessons l where l.store_id = ${storeId}::uuid and l.course_id = ${courseId}::uuid order by l.position, l.created_at`,
  );
  const wanted = lessons
    .filter((l) => richTextPlain(readLessonBody(l.body)).length > 0)
    .filter((l) => options.all || newPresenter || !now.marks[l.id] || now.marks[l.id] === "stale" || now.marks[l.id] === "failed")
    .map((l) => l.id);
  if (wanted.length === 0) return { ok: true, asked: 0, seconds: 0, left: (await presenterSecondsThisMonth(storeId)).left, over: 0, tooLong: 0 };
  const asked = await askPresenter(storeId, wanted, choice, options);
  return asked.ok ? { ...asked, presenter: choice.presenter as PresenterId } : asked;
}

/** Where a lesson's (or a course's) presenter stands on its slides: no new video, only the place. */
export async function placePresenter(storeId: string, where: { lessonId: string } | { courseId: string }, place: string): Promise<number> {
  if (!isPresenterPlace(place)) return 0;
  const pick =
    "lessonId" in where
      ? sql`p.lesson_id = ${where.lessonId}::uuid`
      : sql`p.lesson_id in (select l.id from commerce.course_lessons l where l.store_id = ${storeId}::uuid and l.course_id = ${where.courseId}::uuid)`;
  const rows = await typedRows(
    z.object({ lesson_id: col.uuid }),
    sql`update commerce.course_presenters p set place = ${place}, updated_at = now() where p.store_id = ${storeId}::uuid and ${pick} returning p.lesson_id`,
  );
  return rows.length;
}

/** A lesson's presenter taken away: its row, its file, and its video at Azure if one is being made. */
export async function removePresenter(storeId: string, lessonId: string): Promise<boolean> {
  const gone = await typedRow(
    z.object({ path: col.textOrNull, job: col.textOrNull }),
    sql`delete from commerce.course_presenters where store_id = ${storeId}::uuid and lesson_id = ${lessonId}::uuid returning path, job`,
  );
  if (gone?.path) await forgetPresenterFiles([gone.path]);
  if (gone?.job) await deleteAvatarJob(gone.job);
  return gone !== null;
}

/** Files of lessons or courses being deleted (their rows go with the lesson). */
export const forgetPresenterFiles = bucket.forget;

// ---------------------------------------------------------------------------
// Making
// ---------------------------------------------------------------------------

const TAKEN = z.object({
  store_id: col.uuid,
  lesson_id: col.uuid,
  presenter: col.text,
  pose: col.text,
  voice: col.text,
  rate: col.int,
  estimate: col.int,
  path: col.textOrNull,
  hash: col.textOrNull,
  tries: col.int,
  job: col.textOrNull,
  sent_at: col.timestampOrNull,
  asked_by: z.uuid().nullable(),
});
type Taken = z.infer<typeof TAKEN>;
const TAKEN_COLUMNS = sql`p.store_id, p.lesson_id, p.presenter, p.pose, p.voice, p.rate, p.estimate, p.path, p.hash, p.tries, p.job, p.sent_at, p.asked_by`;

/** The longest-waiting lesson, taken to be sent; one taken by a run that stopped ten minutes ago before sending is taken again. */
async function claimToSend(): Promise<Taken | null> {
  return typedRow(
    TAKEN,
    sql`
      update commerce.course_presenters p
         set state = 'making', claimed_at = now(), updated_at = now()
       where (p.store_id, p.lesson_id) = (
               select w.store_id, w.lesson_id from commerce.course_presenters w
                where w.state = 'waiting' or (w.state = 'making' and w.job is null and w.claimed_at < now() - interval '10 minutes')
                order by w.asked_at
                limit 1
                  for update skip locked)
      returning ${TAKEN_COLUMNS}
    `,
  );
}

/** The video asked after longest ago, taken to be asked after now (no other run asks after it for a while). */
async function claimToCheck(): Promise<Taken | null> {
  return typedRow(
    TAKEN,
    sql`
      update commerce.course_presenters p
         set checked_at = now(), updated_at = now()
       where (p.store_id, p.lesson_id) = (
               select w.store_id, w.lesson_id from commerce.course_presenters w
                where w.state = 'making' and w.job is not null and (w.checked_at is null or w.checked_at < now() - make_interval(secs => ${CHECK_SECONDS}))
                order by w.checked_at nulls first
                limit 1
                  for update skip locked)
      returning ${TAKEN_COLUMNS}
    `,
  );
}

export type PresenterDeps = { fetch?: typeof fetch; files?: PresenterFiles | null };

const ROW = (job: Taken) => sql`store_id = ${job.store_id}::uuid and lesson_id = ${job.lesson_id}::uuid`;

async function failed(job: Taken, problem: PresenterProblem, deps: PresenterDeps): Promise<"failed"> {
  await db().execute(sql`
    update commerce.course_presenters set state = 'failed', problem = ${problem}, job = null, claimed_at = null, updated_at = now()
     where ${ROW(job)}`);
  if (job.job) await deleteAvatarJob(job.job, { fetch: deps.fetch });
  log("warn", "presenter.failed", { storeId: job.store_id, lessonId: job.lesson_id, problem });
  return "failed";
}

/** Azure busy or down: tried again on a later run, until its tries are spent. */
async function later(job: Taken, error: SpeechError, deps: PresenterDeps): Promise<"later" | "failed"> {
  if (error.kind !== "again" || job.tries + 1 >= PRESENTER_TRIES) {
    log("error", "presenter.avatar_refused", { storeId: job.store_id, lessonId: job.lesson_id, status: error.status, kind: error.kind });
    return failed(job, "avatar", deps);
  }
  await db().execute(sql`
    update commerce.course_presenters
       set state = case when job is null then 'waiting' else 'making' end, tries = tries + 1, claimed_at = null, updated_at = now()
     where ${ROW(job)}`);
  log("warn", "presenter.later", { storeId: job.store_id, lessonId: job.lesson_id, status: error.status });
  return "later";
}

const lessonOf = (job: Taken) =>
  typedRow(
    z.object({ title: col.text, body: z.unknown() }),
    sql`select l.title, l.body from commerce.course_lessons l where l.store_id = ${job.store_id}::uuid and l.id = ${job.lesson_id}::uuid`,
  );

/** One taken lesson sent to be made; what came of it. */
async function sendOne(job: Taken, deps: PresenterDeps): Promise<"sent" | "same" | "failed" | "later" | "gone"> {
  const lesson = await lessonOf(job);
  if (!lesson) return "gone";
  const body = readLessonBody(lesson.body);
  if (richTextPlain(body).length === 0) return failed(job, "no_text", deps);
  const presenter = presenterOf(job.presenter);
  const rate = isNarrationRate(job.rate) ? job.rate : 0;
  const script = narrationScript(lesson.title, body);
  const estimate = presenterSeconds(script, rate);
  if (!presenter || estimate > PRESENTER_LESSON_SECONDS || script.length > NARRATION_TEXT_MAX) return failed(job, "too_long", deps);
  const pose = poseOf(presenter, job.pose);
  const hash = hashOf(script, presenter.id, pose, job.voice, rate);
  if (job.path && job.hash === hash) {
    await db().execute(sql`update commerce.course_presenters set state = 'made', problem = null, tries = 0, estimate = 0, claimed_at = null, updated_at = now() where ${ROW(job)}`);
    return "same";
  }
  // The month's minutes, the others' held minutes and this lesson's as it is now (it may have grown since it was asked).
  const month = await presenterSecondsThisMonth(job.store_id);
  if (month.left + job.estimate < estimate) return failed(job, "ceiling", deps);
  // The job's id carries what it is made from: the video is the lesson's words as they were sent, even if they change meanwhile.
  const id = `${hash.slice(0, 16)}.${job.lesson_id}.${Date.now().toString(36)}`;
  try {
    await createAvatarJob(id, narrationSsml(script, job.voice, rate), { character: presenter.id, style: pose }, { fetch: deps.fetch });
  } catch (error) {
    if (!(error instanceof SpeechError)) throw error;
    return later(job, error, deps);
  }
  const sent = await typedRow(
    z.object({ lesson_id: col.uuid }),
    sql`update commerce.course_presenters set job = ${id}, sent_at = now(), checked_at = now(), estimate = ${estimate}, claimed_at = null, updated_at = now()
         where ${ROW(job)} and state = 'making' returning lesson_id`,
  );
  // The lesson was deleted while it was sent: its video is not made.
  if (!sent) {
    await deleteAvatarJob(id, { fetch: deps.fetch });
    return "gone";
  }
  log("info", "presenter.sent", { storeId: job.store_id, lessonId: job.lesson_id, estimate });
  return "sent";
}

/** One video asked after: still being made, made (fetched, marked and kept), or failed. */
async function checkOne(job: Taken, deps: PresenterDeps): Promise<"made" | "waiting" | "failed" | "later" | "gone"> {
  if (!job.job) return "gone";
  const usage = { storeId: job.store_id, feature: FEATURE, accountId: job.asked_by } as const;
  let state;
  try {
    state = await getAvatarJob(job.job, { fetch: deps.fetch });
  } catch (error) {
    if (!(error instanceof SpeechError)) throw error;
    return later(job, error, deps);
  }
  if (state.status === "waiting") {
    if (job.sent_at && Date.parse(job.sent_at) < Date.now() - PRESENTER_HOURS * 3600_000) return failed(job, "avatar", deps);
    return "waiting";
  }
  if (state.status === "failed") {
    await recordUsage(usage, { source: "platform", provider: "azure-avatar", model: "standard", kind: "speech", requests: 1, failed: true });
    log("error", "presenter.avatar_failed", { storeId: job.store_id, lessonId: job.lesson_id, code: state.code });
    return failed(job, "avatar", deps);
  }
  // Made: no other run takes it while it is fetched.
  await db().execute(sql`update commerce.course_presenters set checked_at = now() + interval '5 minutes' where ${ROW(job)}`);
  const seconds = Math.max(1, Math.round((state.milliseconds ?? (state.seconds ?? job.estimate) * 1000) / 1000));
  // Azure has made (and billed) the video: it is counted once, whatever comes of it here.
  const billed = () =>
    recordUsage(usage, {
      source: "platform",
      provider: "azure-avatar",
      model: "standard",
      kind: "speech",
      requests: 1,
      amounts: { characters: state.characters ?? 0, audioSeconds: state.seconds ?? seconds },
    });
  const files = deps.files === undefined ? presenterFiles() : deps.files;
  if (!files) return billed().then(() => failed(job, "storage", deps));
  let video: Uint8Array;
  try {
    video = await downloadAvatarVideo(state.url, { fetch: deps.fetch });
  } catch (error) {
    if (!(error instanceof SpeechError)) throw error;
    if (error.kind === "refused" && error.status !== null && error.status < 400) return billed().then(() => failed(job, "too_big", deps));
    const outcome = await later(job, error, deps);
    if (outcome === "failed") await billed();
    return outcome;
  }
  await billed();
  const lesson = await lessonOf(job);
  if (!lesson) {
    await deleteAvatarJob(job.job, { fetch: deps.fetch });
    return "gone";
  }
  const cues: Cue[] = mp4TextCues(video);
  const marks = cues.length > 0 ? cueMarks(lessonPartLines(lesson.title, readLessonBody(lesson.body)), cues) : null;
  const file = withMp4Xmp(video, aiSourceXmp("made"));
  // The AI Act's mark is read back from the very bytes kept: a video without it is never stored.
  if (mp4XmpSourceType(file) !== AI_SOURCE_TYPE.made) throw new Error("A presenter video's AI mark could not be read back.");
  if (file.length > 50 * 1024 * 1024) return failed(job, "too_big", deps);
  // What the video was made from is in its job's id; a lesson changed since shows as changed.
  const sentHash = job.job.slice(0, 16);
  const presenter = presenterOf(job.presenter);
  const rate = isNarrationRate(job.rate) ? job.rate : 0;
  const nowHash = presenter ? hashOf(narrationScript(lesson.title, readLessonBody(lesson.body)), presenter.id, poseOf(presenter, job.pose), job.voice, rate) : "";
  const hash = nowHash.startsWith(sentHash) ? nowHash : sentHash;
  const path = `${job.store_id}/${job.lesson_id}/${sentHash}.mp4`;
  if (!(await files.upload(path, file))) return failed(job, "storage", deps);
  const kept = await typedRow(
    z.object({ lesson_id: col.uuid }),
    sql`update commerce.course_presenters
           set state = 'made', problem = null, tries = 0, job = null, claimed_at = null, checked_at = now(), updated_at = now(),
               estimate = 0, path = ${path}, made_presenter = presenter, made_voice = voice, hash = ${hash}, seconds = ${seconds},
               bytes = ${file.length}, made_at = now(),
               cues = ${cues.length > 0 ? JSON.stringify(storedCues(cues)) : null}::jsonb, marks = ${marks ? JSON.stringify(marks) : null}::jsonb
         where ${ROW(job)} and state = 'making' and job = ${job.job}
        returning lesson_id`,
  );
  await deleteAvatarJob(job.job, { fetch: deps.fetch });
  // The lesson was deleted, or its presenter taken away, while the video was fetched: the new file is not this row's.
  if (!kept) {
    await files.remove([path]);
    return "gone";
  }
  if (job.path && job.path !== path) await files.remove([job.path]);
  log("info", "presenter.made", { storeId: job.store_id, lessonId: job.lesson_id, seconds, bytes: file.length, cues: cues.length, marks: marks !== null });
  return "made";
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The waiting lessons sent to be made, then the videos being made asked after, until none is left or `deadline` (a time in ms) is near:
 * the dispatcher's job every five minutes (one pass), and the work right after an owner asks (`wait`: asking again every
 * `CHECK_SECONDS` while a video is being made, so a short lesson's video is there within minutes). An idle run is two statements. A
 * lesson's own failure is its row's; anything else (the database) throws for the job's record.
 */
export async function runPresenters(
  options: { deadline?: number; wait?: boolean; pause?: (ms: number) => Promise<void> } & PresenterDeps = {},
): Promise<{ sent: number; made: number; failed: number; later: number; waiting: number }> {
  const deadline = options.deadline ?? Date.now() + 120_000;
  const result = { sent: 0, made: 0, failed: 0, later: 0, waiting: 0 };
  while (Date.now() < deadline - 30_000) {
    const job = await claimToSend();
    if (!job) break;
    const outcome = await sendOne(job, options);
    if (outcome === "sent") result.sent += 1;
    else if (outcome === "same") result.made += 1;
    else if (outcome === "failed") result.failed += 1;
    else if (outcome === "later") {
      result.later += 1;
      break;
    }
  }
  // A video sent this run is asked after on the next pass, not in the same breath: it is followed even though no pass has seen it yet.
  let following = result.sent > 0;
  for (;;) {
    let waiting = 0;
    while (Date.now() < deadline - 30_000) {
      const job = await claimToCheck();
      if (!job) break;
      const outcome = await checkOne(job, options);
      if (outcome === "waiting") waiting += 1;
      else if (outcome === "made") result.made += 1;
      else if (outcome === "failed") result.failed += 1;
      else if (outcome === "later") {
        result.later += 1;
        following = true;
      }
    }
    result.waiting = waiting;
    following = following || waiting > 0;
    if (!options.wait || !following || Date.now() + CHECK_SECONDS * 1000 >= deadline - 30_000) break;
    await (options.pause ?? sleep)(CHECK_SECONDS * 1000);
    following = false;
  }
  return result;
}

/**
 * The waiting lessons sent right after this request's answer (`after()`), and their videos asked after for about four minutes; outside a
 * request (a test, a script) nothing is started here and the dispatcher takes them.
 */
export async function runPresentersSoon(): Promise<void> {
  const { after } = await import("next/server");
  try {
    after(() => runPresenters({ deadline: Date.now() + 270_000, wait: true }).then(() => undefined));
  } catch {
    // Outside a request: the five-minute dispatcher takes them.
  }
}

// ---------------------------------------------------------------------------
// The site
// ---------------------------------------------------------------------------

export type SitePresenter = { url: string; seconds: number | null; marks: number[] | null; cues: Cue[] | null; place: PresenterPlace };

/** A lesson's video for a learner the lesson lets in: a signed address, its length, captions, slide marks and place; null without one. */
export async function sitePresenter(storeId: string, lessonId: string): Promise<SitePresenter | null> {
  const row = await typedRow(
    z.object({ path: col.text, seconds: col.int.nullable(), marks: z.unknown(), cues: z.unknown(), place: col.text }),
    sql`select p.path, p.seconds, p.marks, p.cues, p.place from commerce.course_presenters p
         where p.store_id = ${storeId}::uuid and p.lesson_id = ${lessonId}::uuid and p.path is not null`,
  );
  const files = row ? presenterFiles() : null;
  const url = row && files ? await files.signedUrl(row.path, SIGNED_SECONDS.site) : null;
  if (!row || !url) return null;
  return { url, seconds: row.seconds, marks: readMarks(row.marks), cues: readCues(row.cues), place: isPresenterPlace(row.place) ? row.place : "corner" };
}
