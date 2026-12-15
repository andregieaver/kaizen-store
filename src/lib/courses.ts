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
export type CourseProblem = "title" | "summary" | "image" | "slug" | "video" | "minutes" | "body" | "plans" | "price" | "days";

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

/** A lesson as the owner writes it. */
export type LessonInput = { title: string; videoUrl: string | null; minutes: number | null; preview: boolean; body: RichTextDoc; slug: string | null };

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
  return { ok: true, input: { title, videoUrl: videoUrl || null, minutes, preview: form.get("preview") === "on", body, slug: slug || null } };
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
