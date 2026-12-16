import type { Metadata } from "next";
import { PolicyLink } from "@/components/policy-link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { courseText, fill } from "@/lib/course-text";
import { accountsShown } from "@/lib/customer-accounts";
import { coursesOn } from "@/lib/extensions";
import { t } from "@/lib/i18n";
import { marketPath } from "@/lib/paths";
import { learnerCourses } from "@/server/course-site";
import { getCustomer } from "@/server/customers";
import { resolveCourseShop } from "@/server/shop";
import { pageCourseShopOrMoved } from "@/server/shop-page";

type Props = PageProps<"/s/[store]/[market]/account/courses">;

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Your courses in My account (D995, `docs/courses.md`): the courses the signed-in customer has started, the latest first, each with how far
 * they are, a link to the lesson to take next and to their certificate (D1019). A plain page inside My account, like Refer a friend: signed out, or in a store without
 * courses, it is My account's own page instead.
 */
export default async function AccountCoursesPage({ params }: Props) {
  // A country, language or currency the store no longer offers moves to one it does before the boundary, as a 308 (D178).
  await pageCourseShopOrMoved("/account/courses");
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}>
        <AccountCourses params={params} />
      </Suspense>
    </div>
  );
}

async function AccountCourses({ params }: { params: Props["params"] }) {
  const { store: storeSlug, market: marketSlug } = await params;
  const shop = await resolveCourseShop(storeSlug, marketSlug);
  if (!shop) notFound();
  // Customer accounts off (D365): the account's own pages are not there.
  if (!accountsShown(shop.store)) notFound();
  const { store, market } = shop;
  const account = marketPath(store.slug, market.slug, "/account");
  const customer = await getCustomer(store.id);
  if (!customer || !coursesOn(store)) redirect(account);
  const w = courseText(market.lang);
  const courses = await learnerCourses(store.id, customer.id);
  const coursePath = (slug: string) => marketPath(store.slug, market.slug, `/courses/${slug}`);
  return (
    <>
      <div>
        <PolicyLink policy="intent" href={account} className="text-sm underline">
          ← {t(market.lang).account.title}
        </PolicyLink>
        <h1 className="mt-2 text-3xl font-heading tracking-tight">{w.yours}</h1>
      </div>
      {courses.length === 0 ? (
        <p className="flex flex-col items-start gap-3">
          <span>{w.yoursNone}</span>
          <PolicyLink policy="intent" href={marketPath(store.slug, market.slug, "/courses")} className="button-primary rounded-button inline-flex min-h-11 items-center px-5">
            {w.seeAll}
          </PolicyLink>
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {courses.map((course) => {
            const finished = course.total > 0 && course.done >= course.total;
            return (
              <li key={course.slug} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <span className="min-w-0">
                  <PolicyLink policy="intent" href={coursePath(course.slug)} className="font-medium hover:underline">
                    {course.title}
                  </PolicyLink>
                  <span className="block text-sm text-muted">{finished ? w.finished : fill(w.progress, { done: course.done, total: course.total })}</span>
                </span>
                {!finished && course.next && (
                  <PolicyLink policy="intent" href={`${coursePath(course.slug)}/${course.next}`} className="button-primary rounded-button inline-flex min-h-11 items-center px-5">
                    {course.done === 0 ? w.start : w.continue}
                  </PolicyLink>
                )}
                {course.certificate && (
                  <PolicyLink policy="intent" href={marketPath(store.slug, market.slug, `/certificates/${course.certificate}`)} className="inline-flex min-h-11 items-center underline" data-account-certificate>
                    🎓 {w.certificateSee}
                  </PolicyLink>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
