import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ButtonForm, CourseAccessForm, CourseDetailsForm, DeleteForm, NameForm, PreviewSwitch } from "@/components/admin/courses/course-forms";
import { requireExtension } from "@/components/admin/extension-off";
import { requireFeature } from "@/components/admin/feature-off";
import { AdminLink, ButtonLink, Card, Chip, PageHeader } from "@/components/admin/ui";
import { countWords, fillWords } from "@/lib/admin-fill";
import { adminLangOf } from "@/lib/admin-lang";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import { COURSES_WORDS } from "@/lib/admin-words/courses";
import { accessOfGate } from "@/lib/courses";
import { COURSE_LIMITS } from "@/lib/courses-model";
import { marketPath, staffStoreHref, storeHref } from "@/lib/paths";
import { planChoices } from "@/lib/plan-offer";
import { featureOn } from "@/lib/store-features";
import { storePlansData } from "@/lib/store-plans";
import { getCourse } from "@/server/courses";
import { memberCan, requirePermission } from "@/server/permissions";
import { getPublicPlans } from "@/server/public-plans";
import { getStorePlans } from "@/server/store-plans";

import { courseAction } from "../actions";

export const metadata: Metadata = { title: "Course" };

/**
 * A course (D995, `docs/courses.md`): Homer adds its lessons by name, opens each to write it, and presses Publish; the list says which lesson
 * has a video, text and a free preview, and moves one up or down. Lisa opens who may take it (anyone, free with an email, members of some
 * plans), the course's words, picture and address, and deleting it.
 */
export default async function CoursePage({ params }: PageProps<"/admin/[store]/courses/[courseId]">) {
  const { store: slug, courseId } = await params;
  const member = await requirePermission(slug, "courses:read");
  const notInAccount = requireExtension(member, "courses");
  if (notInAccount) return notInAccount;
  const off = requireFeature(member, "courses");
  if (off) return off;
  const { store } = member;
  const course = await getCourse(store.id, courseId);
  if (!course) notFound();
  const lang = adminLangOf(member.account.adminLocale);
  const w = COURSES_WORDS[lang];
  const canChange = memberCan(member, "courses:write");
  const act = (op: string) => courseAction.bind(null, store.slug, op);
  const ids = { course: course.id };
  const base = `/admin/${store.slug}/courses`;
  const market = store.markets[0];
  const onSite = course.status === "published" && market ? staffStoreHref(store, storeHref(store.slug, marketPath(store.slug, market.slug, `/courses/${course.slug}`))) : null;
  const access = accessOfGate(course.gate);
  // Members need plans: Kaizena Flow's own on its own store (D469), else the store's own while it sells subscriptions (D912).
  const plans = store.house
    ? planChoices(await getPublicPlans())
    : featureOn(store, "subscriptions") && market
      ? planChoices(storePlansData((await getStorePlans(store.id, market)).plans))
      : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: base, label: w.course.back }}
        title={course.title}
        status={
          <Chip signal={course.status === "published" ? "positive" : "neutral"} dot>
            {w.status[course.status]}
          </Chip>
        }
        meta={[<span key="learners">{countWords(course.learners, w.learners)}</span>, <span key="finished">{countWords(course.finished, w.finished)}</span>]}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {onSite && (
              <ButtonLink kind="quiet" href={onSite}>
                {w.course.view}
              </ButtonLink>
            )}
            {canChange &&
              (course.status === "published" ? (
                <ButtonForm action={act("unpublish")} ids={ids} label={w.course.unpublish} />
              ) : (
                <ButtonForm action={act("publish")} ids={ids} label={w.course.publish} variant="primary" />
              ))}
          </div>
        }
      />
      <p className="text-body text-ink-2">{course.status === "published" ? w.course.published : course.lessons.length === 0 ? w.course.publishNeedsLesson : w.course.draft}</p>

      <Card>
        <div className="flex flex-col gap-4 p-5">
          <h2 className="text-title">{w.course.lessonsTitle}</h2>
          {course.lessons.length === 0 ? (
            <p className="text-body text-muted">{w.course.noLessons}</p>
          ) : (
            <ol className="flex flex-col divide-y divide-line">
              {course.lessons.map((lesson, index) => {
                const facts = [lesson.video ? w.course.video : null, lesson.text ? w.course.text : null, lesson.minutes ? fillWords(w.minutes, { n: lesson.minutes }) : null].filter(Boolean);
                const extra = { ...ids, lesson: lesson.id };
                return (
                  <li key={lesson.id} className="flex flex-wrap items-center gap-3 py-3">
                    <span className="w-6 text-right text-sm text-muted tabular-nums">{index + 1}</span>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <AdminLink href={`${base}/${course.id}/lessons/${lesson.id}`} className="text-body-strong text-ink underline-offset-2 hover:underline">
                        {lesson.title}
                      </AdminLink>
                      <span className="text-sm text-muted">{facts.length > 0 ? facts.join(" · ") : w.course.nothingYet}</span>
                    </div>
                    {canChange ? (
                      <div className="flex flex-wrap items-center gap-1">
                        <PreviewSwitch action={act("lesson.preview")} on={lesson.preview} words={w} ids={extra} />
                        {index > 0 && <ButtonForm action={act("lesson.up")} ids={extra} label="↑" aria={fillWords(w.course.moveUp, { title: lesson.title })} />}
                        {index < course.lessons.length - 1 && <ButtonForm action={act("lesson.down")} ids={extra} label="↓" aria={fillWords(w.course.moveDown, { title: lesson.title })} />}
                      </div>
                    ) : (
                      lesson.preview && <Chip>{w.course.preview}</Chip>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {canChange && course.lessons.length < COURSE_LIMITS.lessons && (
            <NameForm action={act("lesson.add")} ids={ids} label={w.course.lessonName} placeholder={w.course.lessonPlaceholder} submit={w.course.addLesson} max={COURSE_LIMITS.lessonTitle} />
          )}
        </div>
      </Card>

      {canChange && (
        <>
          <details className="rounded-card bg-card p-5 dark:border dark:border-line">
            <summary className="cursor-pointer text-title">
              {w.course.accessTitle}: <span className="text-ink-2">{w.access[access]}</span>
            </summary>
            <div className="pt-4">
              <CourseAccessForm action={act("access")} ids={ids} words={w} access={access} chosenPlans={course.gate?.plans ?? []} plans={plans} />
            </div>
          </details>
          <details className="rounded-card bg-card p-5 dark:border dark:border-line">
            <summary className="cursor-pointer text-title">{w.course.details}</summary>
            <div className="flex flex-col gap-8 pt-4">
              <CourseDetailsForm action={act("save")} ids={ids} words={w} course={course} />
              <div className="flex flex-col gap-2 border-t border-line pt-4">
                <h2 className="text-body-strong">{w.course.deleteTitle}</h2>
                <p className="text-sm text-muted">{w.course.deleteWords}</p>
                <div>
                  <DeleteForm action={act("delete")} ids={ids} question={`${w.course.deleteTitle}? ${w.course.deleteWords}`} label={w.course.delete} confirm={COMMON_WORDS[lang].form.delete} />
                </div>
              </div>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
