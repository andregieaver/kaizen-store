import "server-only";

import { notFound } from "next/navigation";

import { adminLangOf, type AdminLang } from "@/lib/admin-lang";
import type { CoursesMessages } from "@/lib/admin-messages/courses.en";
import { COURSES_WORDS } from "@/lib/admin-words/courses";
import type { Membership } from "@/server/auth";
import { getCourse, type CourseDetail } from "@/server/courses";

/**
 * A course's screens in the admin (D995, D998), opened after each page's own guards (`courses:read`, the extension, the feature): the course
 * (else not found) and the member's words.
 */
export async function openCourse(member: Membership, courseId: string): Promise<{ course: CourseDetail; lang: AdminLang; w: CoursesMessages }> {
  const course = await getCourse(member.store.id, courseId);
  if (!course) notFound();
  const lang = adminLangOf(member.account.adminLocale);
  return { course, lang, w: COURSES_WORDS[lang] };
}

/** Courses' two views (D1008): the courses and their sales, each an address of its own. */
export const coursesViews = (base: string, w: CoursesMessages) => [
  { key: "courses", label: w.sales.coursesTab, href: base },
  { key: "sales", label: w.sales.tab, href: `${base}/sales` },
];

/** A course's two views (D998): its lessons and its students, each an address of its own (`ViewSwitch`, as Projects'). */
export const courseViews = (base: string, w: CoursesMessages) => [
  { key: "lessons", label: w.students.lessonsTab, href: base },
  { key: "students", label: w.students.tab, href: `${base}/students` },
];
