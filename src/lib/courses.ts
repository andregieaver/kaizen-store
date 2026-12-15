import { z } from "zod";

import { LOCK_PLANS_MAX, type RowGate } from "./content-lock";
import { COURSE_DAYS_MAX, COURSE_LIMITS, COURSE_SLUG_RE } from "./courses-model";
import { parsePrice } from "./product-input";
import { cleanRichText, EMPTY_DOC, type RichTextDoc } from "./rich-text-doc";
import { vimeoId, youtubeId, type EmbedSource } from "./video-embed";

/**
 * Courses (D995, `docs/courses.md`): what a course and a lesson are in code, the owner's forms read and checked, who may take a course, a
 * lesson's video, and a learner's progress. Pure: the server reads and writes them (`src/server/courses.ts`, `src/server/course-site.ts`).
 */

export { COURSE_DAYS_MAX, COURSE_LIMITS, COURSE_STATUSES, courseSlugOf, freeSlug, type CourseStatus } from "./courses-model";

/**
 * Who may take a course, as the owner chooses it: anyone, anyone who gives an email (the email key, D974), members of the store's plans
 * (the members key, D979; on Kaizena Flow's own courses its own plans), or those who buy it (the pass key of D981, its own pass product,
 * D998; a store's only, never Kaizena Flow's own). It is kept as a locked page's gate (`RowGate`), so the same keys open it (`holdsKey()`).
 */
export const COURSE_ACCESS = ["anyone", "email", "members", "pass"] as const;
export type CourseAccess = (typeof COURSE_ACCESS)[number];

/** The gate a course keeps for who may take it: none for anyone; a paid course names its pass (without one it stays shut). */
export function gateOfAccess(access: CourseAccess, plans: readonly string[] = [], pass?: string): RowGate | null {
  if (access === "email") return { keys: ["email"] };
  if (access === "members") return plans.length > 0 ? { keys: ["members"], plans: [...plans] } : { keys: ["members"] };
  if (access === "pass") return pass ? { keys: ["pass"], pass } : { keys: ["pass"] };
  return null;
}

/** Who may take a course with this gate, as the owner chose it. */
export function accessOfGate(gate: RowGate | null): CourseAccess {
  if (!gate) return "anyone";
  if (gate.keys.includes("pass")) return "pass";
  return gate.keys.includes("email") ? "email" : gate.keys.includes("members") ? "members" : "anyone";
}

/** A paid course's sale as its form gives it: a price in minor units for each country typed (null where left empty) and its days. */
export type CourseSale = { prices: Record<string, number | null>; days: number | null };

/**
 * A paid course's sale read from its form (D998): `price.<code>` for each country the store keeps prices in (the first is the main one, which
 * must have a price) and `days` (empty is for good). The pass writer (`savePagePass()`) checks the limits again.
 */
export function parseCourseSale(form: FormData, markets: readonly { code: string; currency: string }[]): { ok: true; sale: CourseSale } | { ok: false; problem: "price" | "days" } {
  const prices: Record<string, number | null> = {};
  for (const [index, market] of markets.entries()) {
    const raw = text(form, `price.${market.code}`);
    const minor = raw ? parsePrice(raw, market.currency) : null;
    if ((raw && (minor === null || minor <= 0)) || (index === 0 && minor === null)) return { ok: false, problem: "price" };
    prices[market.code] = minor;
  }
  if (markets.length === 0) return { ok: false, problem: "price" };
  const rawDays = text(form, "days");
  if (!rawDays) return { ok: true, sale: { prices, days: null } };
  const days = /^[0-9]{1,4}$/.test(rawDays) ? Number(rawDays) : NaN;
  return Number.isInteger(days) && days >= 1 && days <= COURSE_DAYS_MAX ? { ok: true, sale: { prices, days } } : { ok: false, problem: "days" };
}

const storedGate = z.object({
  keys: z.array(z.enum(["email", "members", "pass"])).min(1).max(3),
  plans: z.array(z.string().min(1).max(80)).max(LOCK_PLANS_MAX).optional(),
  pass: z.uuid().optional(),
  company: z.literal(true).optional(),
});

/** A course's stored gate read back, or null for anyone (and for anything that is no gate: a course is never opened by a bad row). */
export function readGate(value: unknown): RowGate | null {
  if (value === null || value === undefined) return null;
  const parsed = storedGate.safeParse(value);
  // A row that cannot be read stays shut: it asks for the email key, the least a gate asks.
  return parsed.success ? parsed.data : { keys: ["email"] };
}

/** A lesson's video: on YouTube or Vimeo (played from their privacy hosts when pressed, D91), or a video file at an address. */
export type LessonVideo = { kind: EmbedSource; link: string } | { kind: "file"; url: string };

/** A lesson's video from its stored address, or null when there is none or it is no video. */
export function lessonVideo(url: string | null | undefined): LessonVideo | null {
  const link = url?.trim();
  if (!link) return null;
  if (youtubeId(link)) return { kind: "youtube", link };
  if (vimeoId(link)) return { kind: "vimeo", link };
  let parsed: URL;
  try {
    parsed = new URL(link);
  } catch {
    return null;
  }
  return parsed.protocol === "https:" && /\.(mp4|webm|m4v|mov)$/i.test(parsed.pathname) ? { kind: "file", url: parsed.toString() } : null;
}

/** The problems a form can have, by key: the screen says each in its own words. */
export type CourseProblem = "title" | "summary" | "image" | "slug" | "video" | "minutes" | "body" | "plans" | "price" | "days" | "opening";

const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};

/** A course's words as the owner gives them: its title, what the learner gets, its picture and its address. */
export type CourseInput = { title: string; summary: string | null; imageUrl: string | null; slug: string | null };

export function parseCourseForm(form: FormData): { ok: true; input: CourseInput } | { ok: false; problem: CourseProblem } {
  const title = text(form, "title");
  if (title.length < 1 || title.length > COURSE_LIMITS.title) return { ok: false, problem: "title" };
  const summary = text(form, "summary");
  if (summary.length > COURSE_LIMITS.summary) return { ok: false, problem: "summary" };
  const imageUrl = text(form, "imageUrl");
  if (imageUrl && (imageUrl.length > COURSE_LIMITS.url || !/^https:\/\//.test(imageUrl))) return { ok: false, problem: "image" };
  const slug = text(form, "slug").toLowerCase();
  if (slug && !COURSE_SLUG_RE.test(slug)) return { ok: false, problem: "slug" };
  return { ok: true, input: { title, summary: summary || null, imageUrl: imageUrl || null, slug: slug || null } };
}

/**
 * Who may take a course as the form says it: the choice, and for members the plans named (none is any plan). A paid course's gate needs its
 * pass, which the server makes from the sale first (`parseCourseSale()`): its gate here names none.
 */
export function parseAccessForm(form: FormData): { ok: true; access: CourseAccess; gate: RowGate | null } | { ok: false; problem: CourseProblem } {
  const raw = text(form, "access");
  const access: CourseAccess = (COURSE_ACCESS as readonly string[]).includes(raw) ? (raw as CourseAccess) : "anyone";
  const plans = [...new Set(form.getAll("plan").filter((v): v is string => typeof v === "string" && v.length > 0))];
  if (plans.length > LOCK_PLANS_MAX || plans.some((p) => p.length > 80)) return { ok: false, problem: "plans" };
  return { ok: true, access, gate: gateOfAccess(access, access === "members" ? plans : []) };
}

/** A lesson as the owner writes it; `opening` left out keeps when it opens (D1016). */
export type LessonInput = { title: string; videoUrl: string | null; minutes: number | null; preview: boolean; body: RichTextDoc; slug: string | null; opening?: LessonOpening };

/**
 * When a lesson opens (D1016, `docs/courses.md` C5.2): this many days after each learner's start, or on a calendar day for everyone (in the
 * store's own time); null, right away.
 */
export type LessonOpening = { days: number } | { on: string } | null;

/** The choices of the form's *When it opens*: right away, days after the learner starts, or on a date. */
export const OPENING_CHOICES = ["now", "days", "date"] as const;

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A calendar day as `YYYY-MM-DD` that is a real day (this century or the next), or null. */
export function calendarDay(value: string): string | null {
  const match = DAY_RE.exec(value);
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  const at = new Date(Date.UTC(y, m - 1, d));
  return y >= 2000 && y < 2200 && at.getUTCMonth() === m - 1 && at.getUTCDate() === d ? value : null;
}

/** A day so many days after another (`YYYY-MM-DD`, counted in calendar days). */
export function dayAfter(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** A lesson's opening from its stored columns: days win where a bad row holds both (the table refuses that). */
export function openingOf(row: { openDays: number | null; openOn: string | null }): LessonOpening {
  if (row.openDays !== null && Number.isInteger(row.openDays) && row.openDays >= 1 && row.openDays <= COURSE_LIMITS.openDays) return { days: row.openDays };
  const on = row.openOn ? calendarDay(row.openOn) : null;
  return on ? { on } : null;
}

/** A lesson's opening as its two columns. */
export function openingColumns(opening: LessonOpening): { openDays: number | null; openOn: string | null } {
  return { openDays: opening && "days" in opening ? opening.days : null, openOn: opening && "on" in opening ? opening.on : null };
}

/**
 * *When it opens* read from a form (the lesson's, or a section's for all its lessons): `opens` is `now`, `days` (with `openDays`, 1 to 365)
 * or `date` (with `openOn`, a calendar day). A form without `opens` says nothing (undefined), so it keeps what the lesson had.
 */
export function parseOpening(form: FormData): { ok: true; opening: LessonOpening | undefined } | { ok: false; problem: CourseProblem } {
  const choice = text(form, "opens");
  if (!choice) return { ok: true, opening: undefined };
  if (choice === "now") return { ok: true, opening: null };
  if (choice === "days") {
    const raw = text(form, "openDays");
    const days = /^[0-9]{1,3}$/.test(raw) ? Number(raw) : NaN;
    return days >= 1 && days <= COURSE_LIMITS.openDays ? { ok: true, opening: { days } } : { ok: false, problem: "opening" };
  }
  if (choice === "date") {
    const on = calendarDay(text(form, "openOn"));
    return on ? { ok: true, opening: { on } } : { ok: false, problem: "opening" };
  }
  return { ok: false, problem: "opening" };
}

/**
 * Whether a lesson is open to one reader today (D1016): a free preview and a lesson without an opening always; one on a date from that day;
 * one counted in days from the day the learner started plus those days. Closed, it says the day it opens (`on`), or, for a reader who has not
 * started, the days it waits after they do (`days`). `start` and `today` are calendar days in the store's own time.
 */
export type LessonOpen = { open: true } | { open: false; on: string | null; days: number | null };

export function lessonOpen(lesson: { preview: boolean; opening: LessonOpening }, start: string | null, today: string): LessonOpen {
  const { opening } = lesson;
  if (lesson.preview || !opening) return { open: true };
  if ("on" in opening) return today >= opening.on ? { open: true } : { open: false, on: opening.on, days: null };
  if (!start) return { open: false, on: null, days: opening.days };
  const on = dayAfter(start, opening.days);
  return today >= on ? { open: true } : { open: false, on, days: null };
}

/** Whether any lesson of a course waits for the learner's start (D1016): then Start is pressed, so the days can be counted. */
export function countsDays(lessons: readonly { preview: boolean; opening: LessonOpening }[]): boolean {
  return lessons.some((lesson) => !lesson.preview && lesson.opening !== null && "days" in lesson.opening);
}

export function parseLessonForm(form: FormData): { ok: true; input: LessonInput } | { ok: false; problem: CourseProblem } {
  const title = text(form, "title");
  if (title.length < 1 || title.length > COURSE_LIMITS.lessonTitle) return { ok: false, problem: "title" };
  const videoUrl = text(form, "videoUrl");
  if (videoUrl && (videoUrl.length > COURSE_LIMITS.url || !lessonVideo(videoUrl))) return { ok: false, problem: "video" };
  const rawMinutes = text(form, "minutes");
  const minutes = rawMinutes ? Number(rawMinutes) : null;
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > COURSE_LIMITS.minutes)) return { ok: false, problem: "minutes" };
  const slug = text(form, "slug").toLowerCase();
  if (slug && !COURSE_SLUG_RE.test(slug)) return { ok: false, problem: "slug" };
  let body: RichTextDoc = EMPTY_DOC;
  const rawBody = text(form, "body");
  if (rawBody) {
    if (rawBody.length > COURSE_LIMITS.lessonBody) return { ok: false, problem: "body" };
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return { ok: false, problem: "body" };
    }
    const clean = cleanRichText(parsed);
    if (!clean.ok) return { ok: false, problem: "body" };
    body = clean.doc;
  }
  const opening = parseOpening(form);
  if (!opening.ok) return opening;
  return {
    ok: true,
    input: { title, videoUrl: videoUrl || null, minutes, preview: form.get("preview") === "on", body, slug: slug || null, ...(opening.opening !== undefined && { opening: opening.opening }) },
  };
}

/** A stored lesson text read back: the editor's document, or an empty one for anything else. */
export function readLessonBody(value: unknown): RichTextDoc {
  if (value === null || value === undefined) return EMPTY_DOC;
  const clean = cleanRichText(value);
  return clean.ok ? clean.doc : EMPTY_DOC;
}

/** Where a learner stands in a course: lessons done of all, the share done, and the lesson to take next (the first not done), or null when finished. */
export type CourseProgress = { done: number; total: number; percent: number; next: string | null; finished: boolean };

export function progressOf(lessons: readonly { id: string }[], done: ReadonlySet<string>): CourseProgress {
  const total = lessons.length;
  const count = lessons.filter((l) => done.has(l.id)).length;
  const next = lessons.find((l) => !done.has(l.id))?.id ?? null;
  return { done: count, total, percent: total === 0 ? 0 : Math.round((count / total) * 100), next, finished: total > 0 && count === total };
}

/** The lesson after this one in the course, or null at the last. */
export function lessonAfter<T extends { id: string }>(lessons: readonly T[], id: string): T | null {
  const at = lessons.findIndex((l) => l.id === id);
  return at >= 0 && at + 1 < lessons.length ? lessons[at + 1] : null;
}

/** The lesson before this one in the course, or null at the first. */
export function lessonBefore<T extends { id: string }>(lessons: readonly T[], id: string): T | null {
  const at = lessons.findIndex((l) => l.id === id);
  return at > 0 ? lessons[at - 1] : null;
}

/**
 * A course's one order (D1015): its sections and lessons by their place, a section before a lesson at the same place. The arrays come in
 * their own order (lessons by place, then made first), which a tie keeps.
 */
export type CourseItem<S, L> = { kind: "section"; id: string; row: S } | { kind: "lesson"; id: string; row: L };

export function courseItems<S extends { id: string; position: number }, L extends { id: string; position: number }>(sections: readonly S[], lessons: readonly L[]): CourseItem<S, L>[] {
  const items: CourseItem<S, L>[] = [
    ...sections.map((row) => ({ kind: "section" as const, id: row.id, row })),
    ...lessons.map((row) => ({ kind: "lesson" as const, id: row.id, row })),
  ];
  // A stable sort: sections were put first, so one at a lesson's place stays before it.
  return items.sort((a, b) => a.row.position - b.row.position);
}

/** The lessons under each section in the course's order: lessons before any section first (under null), then each section, empty or not. */
export type CoursePart<S, L> = { section: S | null; lessons: L[] };

export function courseOutline<S extends { id: string; position: number }, L extends { id: string; position: number }>(sections: readonly S[], lessons: readonly L[]): CoursePart<S, L>[] {
  const parts: CoursePart<S, L>[] = [{ section: null, lessons: [] }];
  for (const item of courseItems(sections, lessons)) {
    if (item.kind === "section") parts.push({ section: item.row, lessons: [] });
    else parts[parts.length - 1].lessons.push(item.row);
  }
  return parts[0].lessons.length > 0 ? parts : parts.slice(1);
}

/** Which section each lesson is under (its id), or none: the section above it in the course's order. */
export function lessonSections(sections: readonly { id: string; position: number }[], lessons: readonly { id: string; position: number }[]): Map<string, string | null> {
  return new Map(courseOutline(sections, lessons).flatMap((part) => part.lessons.map((l) => [l.id, part.section?.id ?? null] as const)));
}

/**
 * The course's order after a move (D1015), as the ids of its sections and lessons, or null when it cannot move that way. A lesson moves one
 * place, past a heading into the section next to it. A section moves with its lessons, past the section before or after with theirs; it
 * never moves above the lessons that have no section, which would put them under it.
 */
export function movedOrder(items: readonly { kind: "section" | "lesson"; id: string }[], id: string, by: -1 | 1): string[] | null {
  const at = items.findIndex((item) => item.id === id);
  if (at < 0) return null;
  const ids = items.map((item) => item.id);
  if (items[at].kind === "lesson") {
    const to = at + by;
    if (to < 0 || to >= items.length) return null;
    [ids[at], ids[to]] = [ids[to], ids[at]];
    return ids;
  }
  const nextSection = (from: number) => {
    const found = items.findIndex((item, index) => index >= from && item.kind === "section");
    return found < 0 ? items.length : found;
  };
  const end = nextSection(at + 1);
  if (by === -1) {
    const before = items.findLastIndex((item, index) => index < at && item.kind === "section");
    if (before < 0) return null;
    return [...ids.slice(0, before), ...ids.slice(at, end), ...ids.slice(before, at), ...ids.slice(end)];
  }
  if (end >= items.length) return null;
  const after = nextSection(end + 1);
  return [...ids.slice(0, at), ...ids.slice(end, after), ...ids.slice(at, end), ...ids.slice(after)];
}

/** The course's order with a new section (by its id) put before a lesson, or at the end when none is named or the lesson is not there. */
export function orderWithSection(items: readonly { id: string }[], sectionId: string, before: string | null): string[] {
  const ids = items.map((item) => item.id);
  const at = before ? ids.indexOf(before) : -1;
  return at < 0 ? [...ids, sectionId] : [...ids.slice(0, at), sectionId, ...ids.slice(at)];
}

/** A course's lessons' minutes added up, or null when none says how long it takes. */
export function courseMinutes(lessons: readonly { minutes: number | null }[]): number | null {
  const known = lessons.flatMap((l) => (l.minutes ? [l.minutes] : []));
  return known.length > 0 ? known.reduce((a, b) => a + b, 0) : null;
}

/**
 * Where the Done form sends the learner back to (D995): a path on the site itself, read as a browser reads it (which drops tabs and line
 * breaks and folds `/./`, so `/<tab>/x` or `/.//x` would be `//x`, another host), its leading slashes made one; else the front page. The
 * route joins it to its own origin, never parsing it again.
 */
export function lessonReturn(to: string): string {
  let probe: URL;
  try {
    probe = new URL(to, "http://kaizen.invalid");
  } catch {
    return "/";
  }
  if (probe.origin !== "http://kaizen.invalid") return "/";
  return `${probe.pathname.replace(/^\/+/, "/")}${probe.search}`;
}
