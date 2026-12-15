import type { Metadata } from "next";

import { NameForm } from "@/components/admin/courses/course-forms";
import { coursesViews } from "@/components/admin/courses/course-screen";
import { requireExtension } from "@/components/admin/extension-off";
import { requireFeature } from "@/components/admin/feature-off";
import { CreateButton } from "@/components/admin/projects/create-button";
import { ViewSwitch } from "@/components/admin/projects/parts";
import { AdminLink, Chip, EmptyState, PageHeader } from "@/components/admin/ui";
import { countWords } from "@/lib/admin-fill";
import { adminLangOf } from "@/lib/admin-lang";
import type { CoursesMessages } from "@/lib/admin-messages/courses.en";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import { COURSES_WORDS } from "@/lib/admin-words/courses";
import { COURSE_LIMITS } from "@/lib/courses-model";
import { marketUrl, staffStoreHref } from "@/lib/paths";
import { canSeeCourseSales } from "@/server/course-selling";
import { listCourses, type CourseSummary } from "@/server/courses";
import { memberCan, requirePermission } from "@/server/permissions";

import { courseAction } from "./actions";

export const metadata: Metadata = { title: "Courses" };

/**
 * Courses (D995, `docs/courses.md`): Homer sees each course with its lessons, learners and who finished, and makes a new one from its name; an
 * empty page is that name and one button. A course opens to its lessons, who may take it and Publish.
 */
export default async function CoursesPage({ params }: PageProps<"/admin/[store]/courses">) {
  const member = await requirePermission((await params).store, "courses:read");
  // Courses is a paid extension (D995): an account without it sees what it is and how to add it.
  const notInAccount = requireExtension(member, "courses");
  if (notInAccount) return notInAccount;
  const off = requireFeature(member, "courses");
  if (off) return off;
  const { store } = member;
  const lang = adminLangOf(member.account.adminLocale);
  const w = COURSES_WORDS[lang];
  const courses = await listCourses(store.id);
  const canChange = memberCan(member, "courses:write");
  const make = courseAction.bind(null, store.slug, "create");
  const base = `/admin/${store.slug}/courses`;
  // Where learners find the published courses (D1005): the store's site, or the course site a workspace has of its own.
  const market = store.markets[0];
  const site = market ? marketUrl(store.slug, market.slug, "/courses") : null;
  const sales = !store.house && canSeeCourseSales(member);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={w.title}
        description={w.description}
        actions={
          canChange && courses.length > 0 ? (
            <CreateButton
              label={w.newCourse}
              title={w.newCourse}
              action={make}
              fields={{ name: { name: "title", label: w.newName, max: COURSE_LIMITS.title } }}
              submit={w.make}
              cancel={COMMON_WORDS[lang].form.cancel}
            />
          ) : undefined
        }
      />
      {/* Course sales (D1008), for who may see them where courses are sold. */}
      {sales && <ViewSwitch label={w.sales.tabs} views={coursesViews(base, w)} current="courses" />}
      {site && (
        <p className="text-body text-muted">
          {w.site}{" "}
          <a href={staffStoreHref(store, site)} target="_blank" rel="noreferrer" className="font-medium text-ink underline underline-offset-4">
            {site.replace(/^https?:\/\//, "")}
          </a>
        </p>
      )}
      {courses.length === 0 ? (
        <EmptyState
          title={w.empty.title}
          action={
            canChange && (
              <div className="mt-2 w-full max-w-xl text-left">
                <NameForm action={make} label={w.newName} placeholder={w.newPlaceholder} submit={w.make} max={COURSE_LIMITS.title} />
              </div>
            )
          }
        >
          {w.empty.text}
        </EmptyState>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {courses.map((course) => (
            <CourseCard key={course.id} course={course} href={`${base}/${course.id}`} w={w} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CourseCard({ course: c, href, w }: { course: CourseSummary; href: string; w: CoursesMessages }) {
  return (
    <li className="flex flex-col gap-3 rounded-card bg-card p-4 dark:border dark:border-line">
      <AdminLink href={href} className="text-title text-ink underline-offset-2 hover:underline">
        {c.title}
      </AdminLink>
      <div className="flex flex-wrap items-center gap-2">
        <Chip signal={c.status === "published" ? "positive" : "neutral"} dot>
          {w.status[c.status]}
        </Chip>
        <Chip>{w.access[c.access]}</Chip>
      </div>
      <p className="text-sm text-muted">
        {countWords(c.lessons, w.lessons)} · {countWords(c.learners, w.learners)} · {countWords(c.finished, w.finished)}
      </p>
    </li>
  );
}
