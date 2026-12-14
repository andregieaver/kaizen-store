import type { Metadata } from "next";
import { PolicyLink } from "@/components/policy-link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { UnlockBox } from "@/components/lazy/blocks";
import { buttonLook } from "@/components/button-look";
import { PlansSection } from "@/components/plans-section";
import { lockKind } from "@/lib/content-lock";
import { fill } from "@/lib/course-text";
import { lockText } from "@/lib/lock-text";
import { marketPath } from "@/lib/paths";
import { featureOn } from "@/lib/store-features";
import { learnerProgress, mayTake, siteCourse, type SiteCourse } from "@/server/course-site";
import type { Market } from "@/lib/markets";
import type { Store } from "@/server/stores";
import type { CourseMessages } from "@/lib/messages/en-course";
import { resolveShop } from "@/server/shop";
import { pageShopOrMoved } from "@/server/shop-page";

import { accessWord, courseShop, ProgressBar, sizeWords } from "../course-parts";

type Props = PageProps<"/s/[store]/[market]/courses/[course]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { store: storeSlug, market: marketSlug, course: slug } = await params;
  const shop = await resolveShop(storeSlug, marketSlug);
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
 * plans that open it and a members' sign-in, in the words of a locked page's (D974, D979); its free previews stay open to everyone.
 */
export default async function CoursePage({ params }: Props) {
  const shop = await pageShopOrMoved("/courses");
  if (!featureOn(shop.store, "courses")) notFound();
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 py-10">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-surface" />}>
        <Course params={params} />
      </Suspense>
    </div>
  );
}

async function Course({ params }: Pick<Props, "params">) {
  const { store: storeSlug, market: marketSlug, course: slug } = await params;
  const shop = await courseShop(storeSlug, marketSlug);
  const course = shop ? await siteCourse(shop.store.id, slug) : null;
  if (!shop || !course) notFound();
  const { store, market, w } = shop;
  const [open, { learner, done, progress }] = await Promise.all([mayTake(store.id, course.gate), learnerProgress(store.id, course)]);
  const lessonPath = (lessonSlug: string) => marketPath(store.slug, market.slug, `/courses/${course.slug}/${lessonSlug}`);
  const next = course.lessonList.find((l) => l.id === progress.next) ?? course.lessonList[0];
  const action = progress.finished ? w.again : progress.done > 0 ? w.continue : w.start;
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
      {open ? (
        next && (
          <div className="flex flex-col items-start gap-2">
            <PolicyLink policy="intent" href={lessonPath(next.slug)} className="button-primary rounded-button inline-flex min-h-11 items-center px-6">
              {action}
            </PolicyLink>
            {!learner && (
              <p className="text-sm text-muted">
                {w.signInToKeep}{" "}
                <PolicyLink policy="intent" href={marketPath(store.slug, market.slug, "/account")} className="underline">
                  {w.signIn}
                </PolicyLink>
              </p>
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
        <ol className="divide-y divide-border rounded-lg border border-border">
          {course.lessonList.map((lesson, index) => {
            const readable = open || lesson.preview;
            const finished = done.has(lesson.id);
            return (
              <li key={lesson.id} className="flex items-center gap-3 p-4">
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm ${finished ? "bg-foreground text-background" : "border border-border"}`}
                  aria-hidden="true"
                >
                  {finished ? "✓" : index + 1}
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
                    {[lesson.minutes ? fill(w.minutes, { n: lesson.minutes }) : null, !open && lesson.preview ? w.preview : null].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}

/**
 * A course's gate the reader does not hold yet: free with email asks for the email (the store's sign-in code, as a locked page's box does);
 * for members, the plans that open it above a members' sign-in. Its box offers no newsletter: a course's learners are asked nothing more.
 */
function CourseGate({ store, market, course, w }: { store: Store; market: Market; course: SiteCourse; w: CourseMessages }) {
  if (!course.gate) return null;
  const members = lockKind(course.gate) === "members";
  const l = lockText(market.lang);
  const words = {
    lead: members ? l.memberLead : null,
    email: l.email,
    button: members ? l.signIn : w.start,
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
      <p className="text-lg font-medium">{members ? w.membersLead : w.emailLead}</p>
      {members && (
        <PlansSection block={{ id: `course-${course.id}`, type: "plans", buttonLabel: "", buttonHref: "", ...(course.gate.plans?.length ? { planIds: course.gate.plans } : {}) }} place={{ pageId: null, owner: store.id, market: market.slug }} />
      )}
      <div className="w-full max-w-md">
        <UnlockBox words={words} target={{ store: store.id, market: market.slug, course: course.id }} button={{ className, style }} />
      </div>
    </div>
  );
}
