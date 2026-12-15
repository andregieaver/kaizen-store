import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DeleteForm, LessonForm } from "@/components/admin/courses/course-forms";
import { requireExtension } from "@/components/admin/extension-off";
import { requireFeature } from "@/components/admin/feature-off";
import { Card, EmptyState, PageHeader } from "@/components/admin/ui";
import { adminLangOf } from "@/lib/admin-lang";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import { COURSES_WORDS } from "@/lib/admin-words/courses";
import { getCourse, getLesson } from "@/server/courses";
import { memberCan, requirePermission } from "@/server/permissions";

import { courseAction } from "../../../actions";

export const metadata: Metadata = { title: "Lesson" };

/**
 * A lesson of a course (D995, `docs/courses.md`): its title, a video above the text, its text in the pages' editor, its minutes and whether
 * anyone may preview it, saved with one button; its address and deleting it are one step away.
 */
export default async function LessonPage({ params }: PageProps<"/admin/[store]/courses/[courseId]/lessons/[lessonId]">) {
  const { store: slug, courseId, lessonId } = await params;
  const member = await requirePermission(slug, "courses:read");
  const notInAccount = requireExtension(member, "courses");
  if (notInAccount) return notInAccount;
  const off = requireFeature(member, "courses");
  if (off) return off;
  const { store } = member;
  const [course, lesson] = await Promise.all([getCourse(store.id, courseId), getLesson(store.id, courseId, lessonId)]);
  if (!course || !lesson) notFound();
  const lang = adminLangOf(member.account.adminLocale);
  const w = COURSES_WORDS[lang];
  const canChange = memberCan(member, "courses:write");
  const ids = { course: course.id, lesson: lesson.id };
  const act = (op: string) => courseAction.bind(null, store.slug, op);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={{ href: `/admin/${store.slug}/courses/${course.id}`, label: course.title }} title={lesson.title} />
      <Card>
        <div className="p-5">
          {canChange ? (
            <LessonForm action={act("lesson.save")} ids={ids} words={w} lesson={lesson} courseSlug={course.slug} />
          ) : (
            <EmptyState compact title={lesson.title}>
              {w.lesson.readOnly}
            </EmptyState>
          )}
        </div>
      </Card>
      {canChange && (
        <details className="rounded-card bg-card p-5 dark:border dark:border-line">
          <summary className="cursor-pointer text-title">{w.lesson.deleteTitle}</summary>
          <div className="flex flex-col gap-3 pt-4">
            <p className="text-sm text-muted">{w.lesson.deleteWords}</p>
            <div>
              <DeleteForm action={act("lesson.delete")} ids={ids} question={`${w.lesson.deleteTitle}? ${w.lesson.deleteWords}`} label={w.lesson.delete} confirm={COMMON_WORDS[lang].form.delete} />
            </div>
          </div>
        </details>
      )}
    </div>
  );
}
