/**
 * The courses area's words in both languages, for code outside the admin (bloat review step 0.7): the pages of Courses (D995) read them on
 * the server and hand each client part its words. Never import this from a "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";
import { coursesEn, type CoursesMessages } from "../admin-messages/courses.en";
import { coursesNb } from "../admin-messages/courses.nb";

export const COURSES_WORDS: Record<AdminLang, CoursesMessages> = { en: coursesEn, nb: coursesNb };
