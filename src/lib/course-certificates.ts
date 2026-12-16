/**
 * A course's certificate (D1019, `docs/courses.md` C5.4): the words and rules the database's checks, the server and the pages share. Imports
 * nothing: `src/db/schema.ts` reads this file, and drizzle-kit loads it without the app's path aliases.
 */

/** The longest name a certificate carries, in characters. */
export const CERTIFICATE_NAME_MAX = 120;

/**
 * The token that is the whole access to a certificate's page (`/certificates/{token}`): `crt_` and 22 base64url characters from 16 random
 * bytes, so it cannot be guessed. The database checks the same shape (`course_certificates_token`).
 */
export const CERTIFICATE_TOKEN = "^crt_[A-Za-z0-9_-]{22}$";
const TOKEN = new RegExp(CERTIFICATE_TOKEN);

export function newCertificateToken(): string {
  let binary = "";
  for (const b of globalThis.crypto.getRandomValues(new Uint8Array(16))) binary += String.fromCharCode(b);
  return "crt_" + btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const isCertificateToken = (value: unknown): value is string => typeof value === "string" && TOKEN.test(value);

/** A name as a learner types it: spaces tidied, no control characters; null when nothing is left or it is too long. */
export function certificateName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return name.length > 0 && name.length <= CERTIFICATE_NAME_MAX ? name : null;
}

/** What a certificate needs of a course and its lessons (the site's course). */
export type CertificateCourse = { certificates: boolean; lessonList: readonly { id: string; quiz: "practice" | "step" | null }[] };

/**
 * Whether a learner has earned a course's certificate: the course gives them, has a lesson, and the learner has done every lesson and passed
 * every quiz (practice ones too). `quizzesLeft` are the lessons whose quiz they have still to pass, for the course page to point at.
 */
export function certificateDue(course: CertificateCourse, done: ReadonlySet<string>, passed: ReadonlySet<string>): { due: boolean; finished: boolean; quizzesLeft: string[] } {
  const finished = course.lessonList.length > 0 && course.lessonList.every((lesson) => done.has(lesson.id));
  const quizzesLeft = course.lessonList.filter((lesson) => lesson.quiz !== null && !passed.has(lesson.id)).map((lesson) => lesson.id);
  return { due: course.certificates && finished && quizzesLeft.length === 0, finished, quizzesLeft };
}
