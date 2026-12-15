/**
 * Courses (D995, `docs/courses.md`): the words and limits the database's checks and the code share. Imports nothing: `src/db/schema.ts`
 * reads this file, and drizzle-kit loads it without the app's path aliases.
 */

/** A course is a draft until it is published on the store's site; published, it can be taken back to a draft. */
export const COURSE_STATUSES = ["draft", "published"] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

/** The longest each text may be, in characters. */
export const COURSE_LIMITS = {
  title: 120,
  summary: 600,
  lessonTitle: 120,
  /** A lesson's text as stored (its rich-text document's JSON). */
  lessonBody: 200_000,
  url: 2_000,
  /** The most lessons a course holds. */
  lessons: 200,
  /** A lesson's minutes, as the owner gives them. */
  minutes: 600,
  /** A lesson's own slides as stored (JSON): 30 slides of a 120-character title and six 200-character points fit well under it. */
  slides: 60_000,
  /** A section's heading (D1015), and the most sections a course holds. */
  sectionTitle: 120,
  sections: 50,
  /** The most days after a learner's start a lesson may open (D1016): a year. */
  openDays: 365,
  /** A lesson's quiz as stored (D1018, JSON): ten questions of 300 characters with six 200-character choices each fit under it. */
  quiz: 20_000,
} as const;

/** The hour of the morning, in the store's own time, from which the email about lessons opening that day goes (D1016). */
export const COURSE_OPENING_HOUR = 7;

/**
 * What the AI manager writes in one call (D1000): a lesson's text as plain text before it is rich text (a long lesson, well under the stored
 * document's limit), and the lessons a new course is made with (more are added one by one).
 */
export const LESSON_TEXT_MAX = 20_000;
export const COURSE_TOOL_LESSONS_MAX = 30;

/** The longest a bought course stays open (D998): ten years, as a page's pass (`PASS_DAYS_MAX`). */
export const COURSE_DAYS_MAX = 3650;

/**
 * A lesson read aloud (D1001): waiting for a run, being made, made (its file kept), or failed with one of `NARRATION_PROBLEMS`. A made
 * file stays on the site while a new one is made.
 */
export const NARRATION_STATES = ["waiting", "making", "made", "failed"] as const;
export type NarrationState = (typeof NARRATION_STATES)[number];
export const NARRATION_PROBLEMS = ["no_text", "too_long", "ceiling", "speech", "storage"] as const;
export type NarrationProblem = (typeof NARRATION_PROBLEMS)[number];
/** Tries a lesson gets when Azure is busy or down, before it is failed. */
export const NARRATION_TRIES = 3;

/**
 * A lesson presented by a stock AI presenter (D1004, `src/lib/presenter.ts`): waiting to be sent, being made (sent to Azure once `job` is
 * set), made (its video kept), or failed with one of `PRESENTER_PROBLEMS`. A made video stays on the site while a new one is made.
 */
export const PRESENTER_STATES = ["waiting", "making", "made", "failed"] as const;
export type PresenterState = (typeof PRESENTER_STATES)[number];
export const PRESENTER_PROBLEMS = ["no_text", "too_long", "ceiling", "avatar", "storage", "too_big"] as const;
export type PresenterProblem = (typeof PRESENTER_PROBLEMS)[number];
/** Azure's names of the stock presenters on offer (`PRESENTERS` has their poses). */
export const PRESENTER_IDS = ["lisa", "harry", "lori", "max", "meg"] as const;
export type PresenterId = (typeof PRESENTER_IDS)[number];
/** Where the presenter is on the lesson's page: in a round frame in the slide's corner, or beside the slides. */
export const PRESENTER_PLACES = ["corner", "beside"] as const;
export type PresenterPlace = (typeof PRESENTER_PLACES)[number];

/**
 * A lesson's quiz (D1018, `src/lib/course-quiz.ts`): at most ten questions, each with two to six choices, the share of right answers that
 * passes unless the owner sets another, and how many questions the AI writes at once.
 */
export const QUIZ_LIMITS = { questions: 10, question: 300, choices: 6, choice: 200, passPercent: 60, written: 3 } as const;

/** A lesson's slides (D1002, `src/lib/slides.ts`): at most 30, each a title and up to six points. */
export const SLIDE_LIMITS = { slides: 30, title: 120, points: 6, point: 200 } as const;

/** A course's and a lesson's address on the site: small letters, digits and dashes, starting with a letter or digit. */
export const COURSE_SLUG = "^[a-z0-9][a-z0-9-]{0,79}$";
export const COURSE_SLUG_RE = new RegExp(COURSE_SLUG);

/** An address made from a title: small letters and digits joined by dashes, Norwegian and other letters written plainly. */
export function courseSlugOf(title: string): string {
  const plain = title
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return plain || "course";
}

/** The first address of `base`, `base-2`, `base-3`… that `taken` does not hold, kept within the address's length. */
export function freeSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = `-${n}`;
    const slug = `${base.slice(0, 80 - suffix.length).replace(/-+$/g, "")}${suffix}`;
    if (!taken.has(slug)) return slug;
  }
}
