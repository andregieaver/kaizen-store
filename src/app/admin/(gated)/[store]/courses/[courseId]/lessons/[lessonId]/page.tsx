import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DeleteForm, LessonForm } from "@/components/admin/courses/course-forms";
import { LessonNarrationCard } from "@/components/admin/courses/narration-cards";
import { LessonPresenterCard } from "@/components/admin/courses/presenter-cards";
import { LessonQuizCard } from "@/components/admin/courses/quiz-cards";
import { LessonSlidesCard } from "@/components/admin/courses/slide-cards";
import { requireExtension } from "@/components/admin/extension-off";
import { requireFeature } from "@/components/admin/feature-off";
import { Card, EmptyState, PageHeader } from "@/components/admin/ui";
import { adminLangOf } from "@/lib/admin-lang";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import { COURSES_WORDS } from "@/lib/admin-words/courses";
import { NARRATION_CHARACTERS_A_MONTH } from "@/lib/narration";
import { richTextPlain } from "@/lib/rich-text-doc";
import { slidesFromText } from "@/lib/slides";
import { avatarOn } from "@/server/avatar";
import { lessonNarration, narrationCharactersThisMonth } from "@/server/course-narration";
import { lessonPresenter, presenterSecondsThisMonth } from "@/server/course-presenter";
import { getCourse, getLesson } from "@/server/courses";
import { memberCan, requirePermission } from "@/server/permissions";
import { speechOn } from "@/server/speech";

import { courseAction } from "../../../actions";

export const metadata: Metadata = { title: "Lesson" };

/**
 * A lesson of a course (D995, `docs/courses.md`): its title, a video above the text, its text in the pages' editor, its minutes and whether
 * anyone may preview it, saved with one button; under it, the lesson read aloud by an AI voice (D1001), presented on video by a stock AI
 * presenter (D1004), its slides (D1002) and its quiz (D1018); its address and deleting it are one step away.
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
  const locale = store.localization.locales[0] ?? null;
  const [narration, used, presenter, month] = canChange
    ? await Promise.all([lessonNarration(store.id, lesson.id, locale), narrationCharactersThisMonth(store.id), lessonPresenter(store.id, lesson.id, locale), presenterSecondsThisMonth(store.id)])
    : [null, 0, null, null];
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
      {narration && (
        <LessonNarrationCard
          member={member}
          lang={lang}
          w={w.narration}
          narration={narration}
          hasText={richTextPlain(lesson.body).length > 0}
          on={speechOn()}
          left={Math.max(0, NARRATION_CHARACTERS_A_MONTH - used)}
          act={act}
          ids={ids}
        />
      )}
      {presenter && month && (
        <LessonPresenterCard
          member={member}
          lang={lang}
          w={w.presenter}
          nw={w.narration}
          presenter={presenter}
          hasText={richTextPlain(lesson.body).length > 0}
          on={avatarOn()}
          left={month.left}
          act={act}
          ids={ids}
        />
      )}
      {canChange && (
        <LessonSlidesCard
          w={w.slides}
          courseOn={course.slides}
          slides={lesson.slides ?? slidesFromText(lesson.title, lesson.body)}
          own={lesson.slides !== null}
          marks={narration && narration.seconds !== null ? narration.marks : undefined}
          act={act}
          ids={ids}
        />
      )}
      {canChange && <LessonQuizCard w={w.quiz} quiz={lesson.quiz} act={act} ids={ids} confirm={COMMON_WORDS[lang].form.delete} />}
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
