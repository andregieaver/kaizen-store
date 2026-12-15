import type { Metadata } from "next";
import { PolicyLink } from "@/components/policy-link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { RichText } from "@/components/rich-text";
import { LessonPresenter, SlideDeck } from "@/components/slide-deck";
import { EmbeddedVideo, UploadedVideo } from "@/components/video-view";
import { fill } from "@/lib/course-text";
import { gradeQuiz, readAnswersParam } from "@/lib/course-quiz";
import { lessonAfter, lessonBefore, lessonOpen, lessonVideo } from "@/lib/courses";
import { calendarDate } from "@/lib/dates";
import { slidesFromText, slideTimes } from "@/lib/slides";
import { marketPath } from "@/lib/paths";
import { featureOn } from "@/lib/store-features";
import { embedUrl } from "@/lib/video-embed";
import { learnerProgress, mayRead, siteCourse, siteLessonBody } from "@/server/course-site";
import { resolveCourseShop } from "@/server/shop";
import { pageCourseShopOrMoved } from "@/server/shop-page";

import { courseShop } from "../../course-parts";
import { LessonQuiz } from "./lesson-quiz";

type Props = PageProps<"/s/[store]/[market]/courses/[course]/[lesson]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { store: storeSlug, market: marketSlug, course: courseSlug, lesson: lessonSlug } = await params;
  const shop = await resolveCourseShop(storeSlug, marketSlug);
  const course = shop && featureOn(shop.store, "courses") ? await siteCourse(shop.store.id, courseSlug) : null;
  const lesson = course?.lessonList.find((l) => l.slug === lessonSlug);
  if (!shop || !course || !lesson) return {};
  return {
    title: `${lesson.title} · ${course.title}`,
    alternates: { canonical: marketPath(shop.store.slug, shop.market.slug, `/courses/${course.slug}/${lesson.slug}`) },
    // A lesson behind the course's gate shows search engines nothing of itself: only its free previews are for them.
    ...(course.gate && !lesson.preview && { robots: { index: false } }),
  };
}

/**
 * A lesson of a course (D995, `docs/courses.md`): its video above its text, for a reader who may take the course (or anyone, a free
 * preview), and the lesson read aloud by an AI voice where the owner made one (D1001), said as AI's under the player (AI Act Art. 50); where the
 * course shows slides (D1002), the lesson's slides above its video with the player under them, turning with the voice; a lesson presented
 * by a stock AI presenter (D1004) shows the presenter on its slides (or alone) in place of the reading. A signed-in learner's one button marks it done and goes on to the next lesson (`/api/courses/done`, a plain form); everyone has
 * the lesson before and after. A reader who may not take the course yet is sent to the course, where its gate is; a lesson not open to them
 * yet (D1016) says when it opens, and its words and media are not read. A lesson's quiz (D1018) is under its text; where passing it is a
 * step, Done waits until the learner passed it.
 */
export default async function LessonPage({ params, searchParams }: Props) {
  const shop = await pageCourseShopOrMoved("/courses");
  if (!featureOn(shop.store, "courses")) notFound();
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-10">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-surface" />}>
        <Lesson params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Lesson({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { store: storeSlug, market: marketSlug, course: courseSlug, lesson: lessonSlug } = await params;
  const shop = await courseShop(storeSlug, marketSlug);
  const course = shop ? await siteCourse(shop.store.id, courseSlug) : null;
  const index = course ? course.lessonList.findIndex((l) => l.slug === lessonSlug) : -1;
  if (!shop || !course || index < 0) notFound();
  const { store, market, w } = shop;
  const lesson = course.lessonList[index];
  const coursePath = marketPath(store.slug, market.slug, `/courses/${course.slug}`);
  const lessonPath = (slug: string) => `${coursePath}/${slug}`;
  if (!(await mayRead(store.id, course, lesson))) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="text-3xl font-heading tracking-tight">{lesson.title}</h1>
        <p>{fill(w.locked, { title: course.title })}</p>
        <PolicyLink policy="intent" href={coursePath} className="button-primary rounded-button inline-flex min-h-11 items-center px-6">
          {w.openCourse}
        </PolicyLink>
      </div>
    );
  }
  const { learner, done, passed, start, today } = await learnerProgress(store, course);
  const state = lessonOpen(lesson, start, today);
  if (!state.open) {
    return (
      <div className="flex flex-col items-start gap-4" data-lesson-closed>
        <p className="text-sm text-muted">
          {lesson.section && <>{lesson.section.title} · </>}
          {fill(w.lessonOf, { n: index + 1, total: course.lessonList.length })}
        </p>
        <h1 className="text-3xl font-heading tracking-tight">🔒 {lesson.title}</h1>
        <p>{state.on ? fill(w.notOpen, { date: calendarDate(state.on, "long", market.locale) }) : fill(w.notOpenAfter, { n: state.days ?? 0 })}</p>
        <PolicyLink policy="intent" href={coursePath} className="button-primary rounded-button inline-flex min-h-11 items-center px-6">
          {w.openCourse}
        </PolicyLink>
      </div>
    );
  }
  const [body, narration, presenter] = await Promise.all([
    siteLessonBody(store.id, course.id, lesson.id),
    import("@/server/course-narration").then((m) => m.siteNarration(store.id, lesson.id)),
    import("@/server/course-presenter").then((m) => m.sitePresenter(store.id, lesson.id)),
  ]);
  if (!body) notFound();
  const video = lessonVideo(body.videoUrl);
  const before = lessonBefore(course.lessonList, lesson.id);
  const after = lessonAfter(course.lessonList, lesson.id);
  const finished = done.has(lesson.id);
  // The lesson's slides where the course shows them (D1002): its own, else made from its headings and lists; turning with the reading where
  // the reading's parts are as many.
  const slides = course.slides ? (body.slides ?? slidesFromText(lesson.title, body.body)) : null;
  // A lesson presented (D1004) shows its presenter in place of the reading, turning the slides at the captions' marks.
  const presenterWords = { presenter: w.presenter, aiPresenter: w.aiPresenter, play: w.play, pause: w.pause, captions: w.captions, seek: w.seek };
  // Where Done leads: the next lesson, or the course after the last (where the learner sees it finished).
  const onward = after ? lessonPath(after.slug) : coursePath;
  // The quiz's answers the learner just sent (D1018), checked again here to mark them; a quiz to pass holds Done back until it is passed.
  const answers = body.quiz ? readAnswersParam((await searchParams).a) : null;
  const grade = body.quiz && answers ? gradeQuiz(body.quiz, answers) : null;
  const waits = body.quiz?.mustPass === true && !passed.has(lesson.id) && !finished;
  const here = { store: store.slug, market: market.slug, course: course.slug, lesson: lesson.id, to: lessonPath(lesson.slug) };
  return (
    <>
      <div className="flex flex-col gap-2">
        <PolicyLink policy="intent" href={coursePath} className="text-sm underline">
          ← {course.title}
        </PolicyLink>
        <p className="text-sm text-muted">
          {lesson.section && <>{lesson.section.title} · </>}
          {fill(w.lessonOf, { n: index + 1, total: course.lessonList.length })}
        </p>
        <h1 className="text-3xl font-heading tracking-tight">{lesson.title}</h1>
      </div>
      {slides && (
        <SlideDeck
          slides={slides}
          times={slideTimes(slides, presenter ? presenter.marks : (narration?.marks ?? null))}
          audio={narration?.url ?? null}
          presenter={presenter}
          words={{ slides: w.slides, previous: w.previousSlide, next: w.nextSlide, slideOf: w.slideOf, listen: w.listen, aiVoice: w.aiVoice }}
          presenterWords={presenterWords}
        />
      )}
      {!slides && presenter && <LessonPresenter presenter={presenter} words={presenterWords} />}
      {!slides && !presenter && narration && (
        <figure className="flex flex-col gap-1" data-narration>
          <audio controls preload="none" src={narration.url} className="w-full" aria-label={w.listen} />
          <figcaption className="text-sm text-muted">{w.aiVoice}</figcaption>
        </figure>
      )}
      {video && (
        <div className="aspect-video w-full">
          {video.kind === "file" ? (
            <UploadedVideo src={video.url} poster={undefined} title={lesson.title} controls autoplay={false} loop={false} style={{}} />
          ) : (
            <EmbeddedVideo source={video.kind} player={embedUrl(video.kind, video.link) ?? ""} poster={undefined} title={lesson.title} style={{}} />
          )}
        </div>
      )}
      <RichText doc={body.body} />
      {body.quiz && <LessonQuiz quiz={body.quiz} answers={answers} grade={grade} passedBefore={passed.has(lesson.id)} signedIn={learner !== null} form={here} w={w} />}
      <div className="flex flex-col gap-4 border-t border-border pt-6">
        {learner && waits ? (
          <p className="font-medium" data-quiz-step>
            {w.quizStep}{" "}
            <a href="#quiz" className="underline">
              {w.quiz}
            </a>
          </p>
        ) : learner ? (
          <form method="post" action="/api/courses/done" className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="store" value={store.slug} />
            <input type="hidden" name="market" value={market.slug} />
            <input type="hidden" name="course" value={course.slug} />
            <input type="hidden" name="lesson" value={lesson.id} />
            {finished ? (
              <>
                <span className="font-medium">✓ {w.done}</span>
                <input type="hidden" name="done" value="0" />
                <input type="hidden" name="to" value={lessonPath(lesson.slug)} />
                <button type="submit" className="text-sm underline">
                  {w.notDone}
                </button>
              </>
            ) : (
              <>
                <input type="hidden" name="done" value="1" />
                <input type="hidden" name="to" value={onward} />
                <button type="submit" className="button-primary rounded-button min-h-11 px-6">
                  {after ? w.doneNext : w.finish}
                </button>
              </>
            )}
          </form>
        ) : (
          <p className="text-sm text-muted">
            {w.signInToKeep}{" "}
            <PolicyLink policy="intent" href={marketPath(store.slug, market.slug, "/account")} className="underline">
              {w.signIn}
            </PolicyLink>
          </p>
        )}
        <nav className="flex justify-between gap-4 text-sm" aria-label={w.lessons}>
          {before ? (
            <PolicyLink policy="intent" href={lessonPath(before.slug)} className="underline">
              ← {w.previous}: {before.title}
            </PolicyLink>
          ) : (
            <span />
          )}
          {after && (
            <PolicyLink policy="intent" href={lessonPath(after.slug)} className="text-right underline">
              {w.next}: {after.title} →
            </PolicyLink>
          )}
        </nav>
      </div>
    </>
  );
}
