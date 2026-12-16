import type { Metadata } from "next";
import { PolicyLink } from "@/components/policy-link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { UnlockBox } from "@/components/lazy/blocks";
import { buttonLook } from "@/components/button-look";
import { PlansSection } from "@/components/plans-section";
import { lockKind } from "@/lib/content-lock";
import { certificateDue } from "@/lib/course-certificates";
import { fill } from "@/lib/course-text";
import { countsDays, lessonOpen, type LessonOpen } from "@/lib/courses";
import { calendarDate } from "@/lib/dates";
import { lockText } from "@/lib/lock-text";
import { marketPath } from "@/lib/paths";
import { featureOn } from "@/lib/store-features";
import { learnerCertificate, type LearnerCertificate } from "@/server/course-certificates";
import { courseStopOf, learnerProgress, mayTake, siteCourse, type SiteCourse, type SiteLesson } from "@/server/course-site";
import type { Market } from "@/lib/markets";
import type { Store } from "@/server/stores";
import type { CourseMessages } from "@/lib/messages/en-course";
import { resolveCourseShop } from "@/server/shop";
import { pageCourseShopOrMoved } from "@/server/shop-page";

import { accessWord, CourseFormFields, courseShop, ProgressBar, sizeWords } from "../course-parts";

type Props = PageProps<"/s/[store]/[market]/courses/[course]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { store: storeSlug, market: marketSlug, course: slug } = await params;
  const shop = await resolveCourseShop(storeSlug, marketSlug);
  const course = shop && featureOn(shop.store, "courses") ? await siteCourse(shop.store.id, slug) : null;
  if (!shop || !course) return {};
  return {
    title: course.title,
    ...(course.summary && { description: course.summary }),
    alternates: { canonical: marketPath(shop.store.slug, shop.market.slug, `/courses/${course.slug}`) },
  };
}

/**
 * A course on a store's site (D995, `docs/courses.md`): what it is, its lessons in order, and one clear button: start, continue where the
 * learner left off, or go through it again. A course with a gate the reader does not hold yet shows its email box (free with email) or the
 * plans that open it and a members' sign-in, in the words of a locked page's (D974, D979); its free previews stay open to everyone. Lessons
 * that open over time (D1016) say when; where one waits days after the learner starts, a signed-in learner presses Start (a plain form), and
 * one who started can stop the email the morning a lesson opens. An email's stop link (`?stop=`) asks before it stops them, signed in or not.
 */
export default async function CoursePage({ params, searchParams }: Props) {
  const shop = await pageCourseShopOrMoved("/courses");
  if (!featureOn(shop.store, "courses")) notFound();
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 py-10">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-surface" />}>
        <Course params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Course({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { store: storeSlug, market: marketSlug, course: slug } = await params;
  const shop = await courseShop(storeSlug, marketSlug);
  const course = shop ? await siteCourse(shop.store.id, slug) : null;
  if (!shop || !course) notFound();
  const { store, market, w } = shop;
  const query = await searchParams;
  const stopToken = typeof query.stop === "string" ? query.stop : null;
  const [open, { learner, done, passed, progress, start, emails, today }, stop] = await Promise.all([
    mayTake(store.id, course.gate),
    learnerProgress(store, course),
    stopToken ? courseStopOf(store.id, course.id, stopToken) : null,
  ]);
  const certificate = learner && course.certificates ? await learnerCertificate(store.id, course.id, learner) : null;
  const due = certificateDue(course, done, passed);
  // A finished course's main action is its certificate (D1019): going through it again is the quieter one beside it.
  const certificateFirst = progress.finished && course.certificates && (certificate ? !certificate.withdrawn : due.due);
  const coursePath = marketPath(store.slug, market.slug, `/courses/${course.slug}`);
  const lessonPath = (lessonSlug: string) => `${coursePath}/${lessonSlug}`;
  const opens = new Map(course.lessonList.map((lesson) => [lesson.id, lessonOpen(lesson, start, today)]));
  const isOpen = (lesson: SiteLesson) => opens.get(lesson.id)?.open !== false;
  // Where Continue goes: the first lesson not done that is open; none open yet, the day the next one opens is said instead.
  const waiting = course.lessonList.find((l) => !done.has(l.id));
  const next = progress.finished ? course.lessonList[0] : course.lessonList.find((l) => !done.has(l.id) && isOpen(l));
  const action = progress.finished ? w.again : progress.done > 0 || start !== null ? w.continue : w.start;
  const timed = countsDays(course.lessonList);
  const timedAny = timed || course.lessonList.some((l) => !l.preview && l.opening !== null);
  // A signed-in learner of a course whose lessons wait for their start presses Start, which counts the days from today.
  const pressStart = open && learner !== null && start === null && timed && progress.done === 0;
  const when = (state: LessonOpen | undefined) => (state && !state.open ? openingWords(state, w, market.locale) : null);
  const form = { store: store.slug, market: market.slug, course: course.slug };
  return (
    <>
      <div className="flex flex-col gap-4">
        <PolicyLink policy="intent" href={marketPath(store.slug, market.slug, "/courses")} className="text-sm underline">
          ← {w.title}
        </PolicyLink>
        {course.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- the owner's picture at its own address, as a page's image is drawn
          <img src={course.imageUrl} alt="" className="aspect-video w-full rounded-lg object-cover" />
        )}
        <h1 className="text-3xl font-heading tracking-tight">{course.title}</h1>
        {course.summary && <p className="text-lg">{course.summary}</p>}
        <p className="text-sm text-muted">
          {sizeWords(course.lessons, course.minutes, w)} · {accessWord(course.gate, w)}
        </p>
      </div>
      {learner && progress.done > 0 && <ProgressBar done={progress.done} total={progress.total} w={w} />}
      {progress.finished && <p className="font-medium">{w.finished}</p>}
      {learner && course.certificates && (
        <CertificateBox form={form} course={course} due={due} certificate={certificate} coursePath={coursePath} certificatePath={(token) => marketPath(store.slug, market.slug, `/certificates/${token}`)} w={w} />
      )}
      {stopToken && <StopBox form={form} token={stopToken} stop={stop} stopped={query.stopped === "1"} title={course.title} coursePath={coursePath} w={w} />}
      {open ? (
        (next || waiting) && (
          <div className="flex flex-col items-start gap-2">
            {pressStart && next ? (
              <form method="post" action="/api/courses/done" className="flex flex-col items-start gap-2" data-course-start>
                <CourseFormFields form={form} kind="start" to={lessonPath(next.slug)} />
                <button type="submit" className="button-primary rounded-button min-h-11 px-6">
                  {w.start}
                </button>
                <p className="text-sm text-muted">{w.startNote}</p>
              </form>
            ) : next ? (
              <PolicyLink
                policy="intent"
                href={lessonPath(next.slug)}
                className={`${certificateFirst ? "border border-border" : "button-primary"} rounded-button inline-flex min-h-11 items-center px-6`}
              >
                {action}
              </PolicyLink>
            ) : (
              waiting && <p className="font-medium">{fill(w.nextOpens, { date: when(opens.get(waiting.id)) ?? "" })}</p>
            )}
            {!learner && (
              <p className="text-sm text-muted">
                {w.signInToKeep}{" "}
                <PolicyLink policy="intent" href={marketPath(store.slug, market.slug, "/account")} className="underline">
                  {w.signIn}
                </PolicyLink>
              </p>
            )}
            {learner && start && timedAny && (
              <form method="post" action="/api/courses/done" className="flex flex-wrap items-center gap-x-3 text-sm text-muted" data-course-emails={emails ? "on" : "off"}>
                <CourseFormFields form={form} kind="emails" to={coursePath} />
                <input type="hidden" name="on" value={emails ? "0" : "1"} />
                <span>{emails ? w.emailsOn : w.emailsOff}</span>
                <button type="submit" className="min-h-11 underline">
                  {emails ? w.emailsStop : w.emailsStart}
                </button>
              </form>
            )}
          </div>
        )
      ) : (
        <CourseGate store={store} market={market} course={course} w={w} />
      )}
      <section className="flex flex-col gap-3" aria-labelledby="lessons">
        <h2 id="lessons" className="text-xl font-heading">
          {w.lessons}
        </h2>
        {parts(course.lessonList).map((part) => (
          <div key={part.section?.id ?? "start"} className="flex flex-col gap-2">
            {part.section && <h3 className="pt-2 text-base font-heading">{part.section.title}</h3>}
            <ol start={part.from + 1} className="divide-y divide-border rounded-lg border border-border">
              {part.lessons.map((lesson, at) => {
                const index = part.from + at;
                const state = opens.get(lesson.id);
                const readable = (open || lesson.preview) && isOpen(lesson);
                const finished = done.has(lesson.id);
                return (
                  <li key={lesson.id} className="flex items-center gap-3 p-4">
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm ${finished ? "bg-foreground text-background" : "border border-border"}`}
                      aria-hidden="true"
                    >
                      {finished ? "✓" : readable || !open ? index + 1 : "🔒"}
                    </span>
                    <span className="min-w-0 flex-1">
                      {readable ? (
                        <PolicyLink policy="intent" href={lessonPath(lesson.slug)} className="font-medium hover:underline">
                          {lesson.title}
                        </PolicyLink>
                      ) : (
                        <span className="font-medium">{lesson.title}</span>
                      )}
                      {finished && <span className="sr-only"> ({w.done})</span>}
                      <span className="block text-sm text-muted">
                        {[lesson.minutes ? fill(w.minutes, { n: lesson.minutes }) : null, lesson.quiz ? w.quizBadge : null, !open && lesson.preview ? w.preview : null, when(state)]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </section>
    </>
  );
}

/**
 * A course's certificate on its page (D1019), for a signed-in learner of a course that gives them: the link to theirs; the quizzes still to
 * pass once every lesson is done; or *Get your certificate* when it is due and they have none yet (finished before certificates were made).
 * A withdrawn one, and a learner with lessons left, show nothing here.
 */
function CertificateBox({
  form,
  course,
  due,
  certificate,
  coursePath,
  certificatePath,
  w,
}: {
  form: { store: string; market: string; course: string };
  course: SiteCourse;
  due: ReturnType<typeof certificateDue>;
  certificate: LearnerCertificate | null;
  coursePath: string;
  certificatePath: (token: string) => string;
  w: CourseMessages;
}) {
  if (certificate) {
    return certificate.withdrawn ? null : (
      <PolicyLink policy="intent" href={certificatePath(certificate.token)} className="button-primary rounded-button inline-flex min-h-11 items-center self-start px-6" data-course-certificate="see">
        🎓 {w.certificateSee}
      </PolicyLink>
    );
  }
  if (!due.finished) return null;
  if (due.due) {
    return (
      <form method="post" action="/api/courses/done" className="flex flex-col items-start gap-2" data-course-certificate="get">
        <CourseFormFields form={form} kind="certificate" to={coursePath} />
        <button type="submit" className="button-primary rounded-button min-h-11 px-6">
          🎓 {w.certificateGet}
        </button>
      </form>
    );
  }
  const left = course.lessonList.filter((lesson) => due.quizzesLeft.includes(lesson.id));
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border p-4" data-course-certificate="quizzes">
      <p className="font-medium">{w.certificateQuizzes}</p>
      <ul className="flex flex-col gap-1">
        {left.map((lesson) => (
          <li key={lesson.id}>
            <PolicyLink policy="intent" href={`${coursePath}/${lesson.slug}#quiz`} className="underline">
              {lesson.title}
            </PolicyLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** When a closed lesson opens, in the reader's words (D1016): its day, or for a reader who has not started, the days after they do. */
function openingWords(state: Extract<LessonOpen, { open: false }>, w: CourseMessages, locale: string): string {
  if (state.on) return fill(w.opensOn, { date: calendarDate(state.on, "dayMonth", locale) });
  return state.days === 1 ? w.opensAfterOne : fill(w.opensAfter, { n: state.days ?? 0 });
}

/**
 * The box an email's stop link opens (D1016): it asks before it stops the emails about the course's new lessons (a mail scanner that only
 * opens the link changes nothing), then says it is done. A link that names no learner of this course shows nothing.
 */
function StopBox(props: {
  form: { store: string; market: string; course: string };
  token: string;
  stop: { emails: boolean } | null;
  stopped: boolean;
  title: string;
  coursePath: string;
  w: CourseMessages;
}) {
  const { form, token, stop, stopped, title, coursePath, w } = props;
  if (!stop) return null;
  if (stopped || !stop.emails)
    return (
      <p role="status" className="rounded-lg border border-border p-4" data-course-stop="done">
        {fill(w.stopped, { title })}
      </p>
    );
  return (
    <form method="post" action="/api/courses/done" className="flex flex-col items-start gap-3 rounded-lg border border-border p-4" data-course-stop="ask">
      <CourseFormFields form={form} kind="emails" to={`${coursePath}?stop=${encodeURIComponent(token)}&stopped=1`} />
      <input type="hidden" name="on" value="0" />
      <input type="hidden" name="token" value={token} />
      <p>{fill(w.stopAsk, { title })}</p>
      <button type="submit" className="button-primary rounded-button min-h-11 px-6">
        {w.stopButton}
      </button>
    </form>
  );
}

/**
 * A course's lessons in its sections (D1015): each run of lessons under one heading, with the number of the lessons before it, so the
 * numbers go on across the sections. Lessons before any section have no heading; a section without lessons is not shown.
 */
function parts(lessons: readonly SiteLesson[]): { section: SiteLesson["section"]; from: number; lessons: SiteLesson[] }[] {
  const runs: { section: SiteLesson["section"]; from: number; lessons: SiteLesson[] }[] = [];
  lessons.forEach((lesson, index) => {
    const last = runs.at(-1);
    if (last && last.section?.id === lesson.section?.id) last.lessons.push(lesson);
    else runs.push({ section: lesson.section, from: index, lessons: [lesson] });
  });
  return runs;
}

/**
 * A course's gate the reader does not hold yet: free with email asks for the email (the store's sign-in code, as a locked page's box does);
 * for members, the plans that open it above a members' sign-in. Its box offers no newsletter: a course's learners are asked nothing more.
 */
function CourseGate({ store, market, course, w }: { store: Store; market: Market; course: SiteCourse; w: CourseMessages }) {
  if (!course.gate) return null;
  const kind = lockKind(course.gate);
  const members = kind === "members";
  // A paid course (D998): its price and *Buy the course* above, and the box signs in a buyer who paid already. Kaizena Flow's own sells none.
  const paid = kind === "pass" && !store.house;
  const l = lockText(market.lang);
  const words = {
    lead: members ? l.memberLead : paid ? w.boughtSignIn : null,
    email: l.email,
    button: members || paid ? l.signIn : w.start,
    note: l.note,
    code: l.code,
    open: l.open,
    otherEmail: l.otherEmail,
    failed: l.failed,
    news: null,
  };
  const { className, style } = buttonLook(undefined);
  return (
    <div className="flex flex-col gap-6 rounded-lg border border-border p-6">
      {!paid && <p className="text-lg font-medium">{members ? w.membersLead : w.emailLead}</p>}
      {paid && course.gate.pass && <CoursePay store={store} market={market} course={course} pass={course.gate.pass} w={w} button={{ className, style }} />}
      {members && (
        <PlansSection block={{ id: `course-${course.id}`, type: "plans", buttonLabel: "", buttonHref: "", ...(course.gate.plans?.length ? { planIds: course.gate.plans } : {}) }} place={{ pageId: null, owner: store.id, market: market.slug }} />
      )}
      <div className="w-full max-w-md">
        <UnlockBox words={words} target={{ store: store.id, market: market.slug, course: course.id }} button={{ className, style }} />
      </div>
    </div>
  );
}

/**
 * A paid course's sale (D998): its price in the reader's country and how long it stays theirs, and *Buy the course*, a plain form (it works
 * before any script) to `/api/unlock` (`buyPass()`), which puts the published course's pass in the cart and goes straight to payment, Stripe
 * bringing the buyer back to the course. What pressing it agrees to (the course opening at once, so no withdrawal) is said under the button,
 * as Buy now says it (D915), in the words the cart asks for a course's pass (`passConsent()`).
 */
async function CoursePay({ store, market, course, pass, w, button }: {
  store: Store;
  market: Market;
  course: SiteCourse;
  pass: string;
  w: CourseMessages;
  button: ReturnType<typeof buttonLook>;
}) {
  const [{ passPriceIn }, { directBuyWords }, { formatMoney }, { buyFacts, paymentsOnOf }] = await Promise.all([
    import("@/server/page-pass"),
    import("@/lib/direct-buy-words"),
    import("@/lib/money"),
    import("@/server/buy-facts"),
  ]);
  const [price, facts] = await Promise.all([passPriceIn(store.id, pass, market), buyFacts(store.id, market.code)]);
  if (!price) return <p className="text-lg font-medium">{w.notSold}</p>;
  // Payments off (D1008): a workspace's course site has no cart to say so, so the course says it in place of the button.
  if (!paymentsOnOf(facts)) return <p className="text-lg font-medium">{w.buyLater}</p>;
  const amount = formatMoney(price.minor, price.currency, market.locale, market.priceStyle);
  const days = price.days === null ? w.buyForGood : fill(w.buyDays, { days: price.days });
  return (
    <form method="post" action="/api/unlock" className="flex flex-col items-start gap-3" data-course-pay="">
      <input type="hidden" name="store" value={store.slug} />
      <input type="hidden" name="market" value={market.slug} />
      <input type="hidden" name="course" value={course.id} />
      <input type="hidden" name="agreed" value={w.buyConsent} />
      <p className="text-lg font-medium">
        {fill(w.buyLead, { price: amount })} {days}
      </p>
      <button type="submit" className={button.className} style={button.style}>
        {fill(w.buy, { price: amount })}
      </button>
      <p className="text-xs opacity-75">
        {directBuyWords(market.lang).lead} {w.buyConsent}
      </p>
    </form>
  );
}
