import type { Metadata } from "next";

import {
  ButtonForm,
  CourseAccessForm,
  CourseDetailsForm,
  DeleteForm,
  NameForm,
  PreviewSwitch,
  SectionForm,
  SectionRenameForm,
  type CourseSaleView,
} from "@/components/admin/courses/course-forms";
import { courseViews, openCourse } from "@/components/admin/courses/course-screen";
import { CourseCertificatesCard } from "@/components/admin/courses/certificate-cards";
import { CourseNarrationCard, lessonNarrationMark } from "@/components/admin/courses/narration-cards";
import { CoursePresenterCard, lessonPresenterMark } from "@/components/admin/courses/presenter-cards";
import { CourseSlidesCard } from "@/components/admin/courses/slide-cards";
import { requireExtension } from "@/components/admin/extension-off";
import { requireFeature } from "@/components/admin/feature-off";
import { ViewSwitch } from "@/components/admin/projects/parts";
import { AdminLink, ButtonLink, Card, Chip, PageHeader } from "@/components/admin/ui";
import { adminDay } from "@/lib/admin-date";
import { countWords, fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, type AdminLang } from "@/lib/admin-lang";
import type { CoursesMessages } from "@/lib/admin-messages/courses.en";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import type { RowGate } from "@/lib/content-lock";
import { accessOfGate, courseItems } from "@/lib/courses";
import { COURSE_LIMITS } from "@/lib/courses-model";
import { regionName } from "@/lib/markets";
import { marketPath, staffStoreHref, storeHref } from "@/lib/paths";
import { planChoices } from "@/lib/plan-offer";
import { formatPriceInput } from "@/lib/product-input";
import { featureOn } from "@/lib/store-features";
import { storePlansData } from "@/lib/store-plans";
import type { Membership } from "@/server/auth";
import { avatarOn } from "@/server/avatar";
import { courseNarration } from "@/server/course-narration";
import { courseSaleOff, salePaymentMode } from "@/server/course-selling";
import { coursePresenter, presenterSecondsThisMonth } from "@/server/course-presenter";
import { memberCan, requirePermission } from "@/server/permissions";
import { getPublicPlans } from "@/server/public-plans";
import { speechOn } from "@/server/speech";
import { getStorePlans } from "@/server/store-plans";

import { courseAction } from "../actions";

export const metadata: Metadata = { title: "Course" };

/** The price a paid course starts at before the owner types one: a round course's price in the main currency. */
const startingPrice = (currency: string) => (["NOK", "SEK", "DKK"].includes(currency) ? "490" : "49");

/**
 * A paid course's sale as its form shows it (D998): why it cannot be sold, or the store's countries with the pass's typed prices (a new one
 * starts at a round price in the main country) and its days. The pass is read only where it can be sold.
 */
async function saleView(member: Membership, gate: RowGate | null, w: CoursesMessages, lang: AdminLang): Promise<CourseSaleView> {
  const { store } = member;
  const main = store.keptMarkets[0];
  // A workspace's course site sells too (D1008), on its own Payments.
  const off = courseSaleOff(member);
  const site = store.workspace;
  if (off || !main) return { off: off ?? "shop", site, payments: { mode: null, href: null }, markets: [], prices: {}, days: null };
  const pass = await import("@/server/page-pass");
  const [current, ruled, mode] = await Promise.all([gate?.pass ? pass.readPagePass(store.id, gate.pass) : null, pass.ruledMarkets(store.id), salePaymentMode(store.id, main.code)]);
  const locale = ADMIN_LANG_FACTS[lang].locale;
  const currencyOf = (code: string) => store.keptMarkets.find((market) => market.code === code)?.nativeCurrency ?? main.nativeCurrency;
  const typed = Object.entries(current?.prices ?? {}).filter(([, price]) => !price.derived);
  return {
    off: null,
    site,
    payments: { mode, href: memberCan(member, "owner") ? `/admin/${store.slug}/settings/payments` : null },
    markets: store.keptMarkets.map((market) => ({
      code: market.code,
      name: regionName(market.code, locale),
      currency: market.nativeCurrency,
      empty: ruled.includes(market.code)
        ? w.course.byRule
        : market.nativeCurrency === main.nativeCurrency
          ? fillWords(w.course.sameAs, { country: regionName(main.code, locale) })
          : w.course.notSold,
    })),
    prices: current ? Object.fromEntries(typed.map(([code, price]) => [code, formatPriceInput(price.minor, currencyOf(code))])) : { [main.code]: startingPrice(main.nativeCurrency) },
    days: current?.days ?? null,
  };
}

/**
 * A course (D995, `docs/courses.md`): Homer adds its lessons by name, opens each to write it, and presses Publish; the list says which lesson
 * has a video, text, a free preview and a reading aloud (D1001), and moves one up or down; one button reads the course's lessons aloud, and
 * one shows them as slides (D1002). Lisa opens who may take it (anyone, free with an email, members of some
 * plans), the course's words, picture and address, and deleting it.
 */
export default async function CoursePage({ params }: PageProps<"/admin/[store]/courses/[courseId]">) {
  const { store: slug, courseId } = await params;
  const member = await requirePermission(slug, "courses:read");
  const off = requireExtension(member, "courses") ?? requireFeature(member, "courses");
  if (off) return off;
  const { course, lang, w } = await openCourse(member, courseId);
  const { store } = member;
  const canChange = memberCan(member, "courses:write");
  const act = (op: string) => courseAction.bind(null, store.slug, op);
  const ids = { course: course.id };
  const base = `/admin/${store.slug}/courses`;
  const market = store.markets[0];
  const onSite = course.status === "published" && market ? staffStoreHref(store, storeHref(store.slug, marketPath(store.slug, market.slug, `/courses/${course.slug}`))) : null;
  const access = accessOfGate(course.gate);
  // The course's one order (D1015): its section headings among its lessons.
  const items = courseItems(course.sections, course.lessons);
  // Members need plans: Kaizena Flow's own on its own store (D469), else the store's own while it sells subscriptions (D912).
  const plans = store.house
    ? planChoices(await getPublicPlans())
    : featureOn(store, "subscriptions") && market
      ? planChoices(storePlansData((await getStorePlans(store.id, market)).plans))
      : null;
  const sale = canChange ? await saleView(member, course.gate, w, lang) : null;
  const storeLocale = store.localization.locales[0] ?? null;
  const [narration, presenter, month] = await Promise.all([
    courseNarration(store.id, course.id, storeLocale),
    coursePresenter(store.id, course.id, storeLocale),
    canChange ? presenterSecondsThisMonth(store.id) : null,
  ]);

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
      <ViewSwitch label={w.students.tabs} views={courseViews(`${base}/${course.id}`, w)} current="lessons" />
      <p className="text-body text-ink-2">{course.status === "published" ? w.course.published : course.lessons.length === 0 ? w.course.publishNeedsLesson : w.course.draft}</p>

      <Card>
        <div className="flex flex-col gap-4 p-5">
          <h2 className="text-title">{w.course.lessonsTitle}</h2>
          {course.lessons.length === 0 && course.sections.length === 0 ? (
            <p className="text-body text-muted">{w.course.noLessons}</p>
          ) : (
            <ol className="flex flex-col divide-y divide-line">
              {items.map((item, at) => {
                const first = at === 0;
                const last = at === items.length - 1;
                if (item.kind === "section") {
                  const section = item.row;
                  const extra = { ...ids, section: section.id };
                  // A section moves with its lessons past another section's: not above the lessons that have none, nor below the last.
                  const up = items.slice(0, at).some((other) => other.kind === "section");
                  const down = items.slice(at + 1).some((other) => other.kind === "section");
                  return (
                    <li key={section.id} className="flex flex-wrap items-center gap-3 pt-5 pb-2">
                      <h3 className="min-w-0 flex-1 text-body-strong text-ink">{section.title}</h3>
                      {canChange && (
                        <div className="flex flex-wrap items-center gap-1">
                          <SectionRenameForm action={act("section.rename")} ids={extra} words={w} title={section.title} />
                          {up && <ButtonForm action={act("section.up")} ids={extra} label="↑" aria={fillWords(w.course.moveUp, { title: section.title })} />}
                          {down && <ButtonForm action={act("section.down")} ids={extra} label="↓" aria={fillWords(w.course.moveDown, { title: section.title })} />}
                          <DeleteForm
                            action={act("section.delete")}
                            ids={extra}
                            question={fillWords(w.course.removeSectionQuestion, { title: section.title })}
                            label={w.course.removeSection}
                            confirm={w.course.removeSection}
                          />
                        </div>
                      )}
                    </li>
                  );
                }
                const lesson = item.row;
                const number = course.lessons.findIndex((l) => l.id === lesson.id) + 1;
                const facts = [
                  lesson.video ? w.course.video : null,
                  lesson.text ? w.course.text : null,
                  lessonPresenterMark(w.presenter, presenter.marks[lesson.id]) ?? lessonNarrationMark(w.narration, narration.marks[lesson.id]),
                  lesson.minutes ? fillWords(w.minutes, { n: lesson.minutes }) : null,
                  lesson.quiz > 0 ? fillWords(w.course.quizMark, { n: lesson.quiz }) : null,
                  // When it opens (D1016); a free preview is open whatever it says.
                  lesson.preview || !lesson.opening
                    ? null
                    : "days" in lesson.opening
                      ? fillWords(w.course.opensAfter, { n: lesson.opening.days })
                      : fillWords(w.course.opensOn, { date: adminDay(lesson.opening.on, "day", lang) }),
                ].filter(Boolean);
                const extra = { ...ids, lesson: lesson.id };
                return (
                  <li key={lesson.id} className="flex flex-wrap items-center gap-3 py-3">
                    <span className="w-6 text-right text-sm text-muted tabular-nums">{number}</span>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <AdminLink href={`${base}/${course.id}/lessons/${lesson.id}`} className="text-body-strong text-ink underline-offset-2 hover:underline">
                        {lesson.title}
                      </AdminLink>
                      <span className="text-sm text-muted">{facts.length > 0 ? facts.join(" · ") : w.course.nothingYet}</span>
                    </div>
                    {canChange ? (
                      <div className="flex flex-wrap items-center gap-1">
                        <PreviewSwitch action={act("lesson.preview")} on={lesson.preview} words={w} ids={extra} />
                        {!first && <ButtonForm action={act("lesson.up")} ids={extra} label="↑" aria={fillWords(w.course.moveUp, { title: lesson.title })} />}
                        {!last && <ButtonForm action={act("lesson.down")} ids={extra} label="↓" aria={fillWords(w.course.moveDown, { title: lesson.title })} />}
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
          {canChange && course.sections.length < COURSE_LIMITS.sections && (
            <details className="border-t border-line pt-4">
              <summary className="cursor-pointer text-body text-ink-2">{w.course.addSection}</summary>
              <div className="flex flex-col gap-3 pt-3">
                <p className="text-sm text-muted">{w.course.sectionHelp}</p>
                <SectionForm action={act("section.add")} ids={ids} words={w} lessons={course.lessons.map((l) => ({ id: l.id, title: l.title }))} />
              </div>
            </details>
          )}
        </div>
      </Card>

      {canChange && <CourseNarrationCard lang={lang} storeLocale={storeLocale} w={w.narration} narration={narration} on={speechOn()} act={act} ids={ids} />}

      {canChange && month && (
        <CoursePresenterCard lang={lang} storeLocale={storeLocale} w={w.presenter} nw={w.narration} presenter={presenter} on={avatarOn()} left={month.left} act={act} ids={ids} />
      )}

      {canChange && course.lessons.length > 0 && <CourseSlidesCard w={w.slides} on={course.slides} act={act} ids={ids} />}

      {canChange && course.lessons.length > 0 && <CourseCertificatesCard w={w.certificates} on={course.certificates} given={course.certified} act={act} ids={ids} />}

      {canChange && sale && (
        <>
          <details className="rounded-card bg-card p-5 dark:border dark:border-line">
            <summary className="cursor-pointer text-title">
              {w.course.accessTitle}: <span className="text-ink-2">{w.access[access]}</span>
            </summary>
            <div className="pt-4">
              <CourseAccessForm action={act("access")} ids={ids} words={w} access={access} chosenPlans={course.gate?.plans ?? []} plans={plans} sale={sale} />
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
