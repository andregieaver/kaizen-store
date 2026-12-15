import type { Metadata } from "next";
import { PolicyLink } from "@/components/policy-link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { courseText } from "@/lib/course-text";
import { marketPath } from "@/lib/paths";
import { featureOn } from "@/lib/store-features";
import { siteCourses } from "@/server/course-site";
import { resolveCourseShop } from "@/server/shop";
import { pageCourseShopOrMoved } from "@/server/shop-page";

import { accessWord, courseShop, sizeWords } from "./course-parts";

type Props = PageProps<"/s/[store]/[market]/courses">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { store: storeSlug, market: marketSlug } = await params;
  const shop = await resolveCourseShop(storeSlug, marketSlug);
  if (!shop || !featureOn(shop.store, "courses")) return {};
  return { title: courseText(shop.market.lang).title, alternates: { canonical: marketPath(shop.store.slug, shop.market.slug, "/courses") } };
}

/**
 * A store's courses (D995, `docs/courses.md`): its published courses as cards, each with its size and who may take it, in the owner's
 * order. A store without courses has no such page.
 */
export default async function CoursesPage({ params }: Props) {
  // A country, language or currency the store no longer offers moves to one it does before the boundary, as a 308 (D178).
  const shop = await pageCourseShopOrMoved("/courses");
  if (!featureOn(shop.store, "courses")) notFound();
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 py-10">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}>
        <Courses params={params} />
      </Suspense>
    </div>
  );
}

async function Courses({ params }: Pick<Props, "params">) {
  const { store: storeSlug, market: marketSlug } = await params;
  const shop = await courseShop(storeSlug, marketSlug);
  if (!shop) notFound();
  const { store, market, w } = shop;
  const courses = await siteCourses(store.id);
  return (
    <>
      <h1 className="text-3xl font-heading tracking-tight">{w.title}</h1>
      {courses.length === 0 ? (
        <p className="text-muted">{w.none}</p>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => (
            <li key={course.id}>
              <PolicyLink policy="intent" href={marketPath(store.slug, market.slug, `/courses/${course.slug}`)} className="group flex h-full flex-col overflow-hidden rounded-lg border border-border hover:bg-surface">
                {course.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- the owner's picture at its own address, as a page's image is drawn
                  <img src={course.imageUrl} alt="" className="aspect-video w-full object-cover" loading="lazy" />
                )}
                <span className="flex flex-1 flex-col gap-2 p-4">
                  <span className="text-lg font-medium group-hover:underline">{course.title}</span>
                  {course.summary && <span className="line-clamp-3 text-sm text-muted">{course.summary}</span>}
                  <span className="mt-auto pt-2 text-sm">
                    {sizeWords(course.lessons, course.minutes, w)} · {accessWord(course.gate, w)}
                  </span>
                </span>
              </PolicyLink>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
