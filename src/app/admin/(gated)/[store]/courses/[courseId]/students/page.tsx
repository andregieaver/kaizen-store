import type { Metadata } from "next";

import { StudentCertificate } from "@/components/admin/courses/certificate-cards";
import { courseViews, openCourse } from "@/components/admin/courses/course-screen";
import { requireExtension } from "@/components/admin/extension-off";
import { requireFeature } from "@/components/admin/feature-off";
import { ViewSwitch } from "@/components/admin/projects/parts";
import { Card, Chip, EmptyState, List, ListRow, PageHeader, RowFact, RowLead } from "@/components/admin/ui";
import { adminDate } from "@/lib/admin-date";
import { fillWords } from "@/lib/admin-fill";
import { marketPath, staffStoreHref, storeHref } from "@/lib/paths";
import { courseStudents, STUDENTS_SHOWN } from "@/server/course-students";
import { memberCan, requirePermission } from "@/server/permissions";

import { courseAction } from "../../actions";

export const metadata: Metadata = { title: "Students" };

/**
 * A course's students (D998, `docs/courses.md`): everyone who started it or bought it, the latest first, with how far each is, since when,
 * the last lesson they did, when they bought it and their certificate (D1019: its page, Withdraw or Give it back). Who they are shows only to a
 * member who may see customers (and links to the customer).
 */
export default async function CourseStudentsPage({ params }: PageProps<"/admin/[store]/courses/[courseId]/students">) {
  const { store: slug, courseId } = await params;
  const member = await requirePermission(slug, "courses:read");
  const off = requireExtension(member, "courses") ?? requireFeature(member, "courses");
  if (off) return off;
  const { course, lang, w } = await openCourse(member, courseId);
  const { store } = member;
  const s = w.students;
  const seeCustomers = memberCan(member, "customers:read");
  const { students, total } = await courseStudents(store.id, { id: course.id, pass: course.gate?.pass ?? null }, seeCustomers);
  const lessons = course.lessons.length;
  // The lessons that end with a quiz (D1018): a column of how many each student passed, where there are any.
  const quizzes = course.lessons.filter((lesson) => lesson.quiz > 0).length;
  const date = (iso: string) => adminDate(store, iso, "day", lang);
  const base = `/admin/${store.slug}/courses`;
  // A student's certificate (D1019): its page on the store's first market, and Withdraw or Give it back for a member who may change courses.
  const market = store.markets[0];
  const certificateHref = (token: string | null) => (token && market ? staffStoreHref(store, storeHref(store.slug, marketPath(store.slug, market.slug, `/certificates/${token}`))) : null);
  const act = memberCan(member, "courses:write") ? (op: string) => courseAction.bind(null, store.slug, op) : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader back={{ href: base, label: w.course.back }} title={course.title} />
      <ViewSwitch label={s.tabs} views={courseViews(`${base}/${course.id}`, w)} current="students" />
      <p className="text-body text-ink-2">{s.intro}</p>
      <Card>
        <div className="flex flex-col gap-2 p-5">
          {students.length === 0 ? (
            <EmptyState title={s.noneTitle}>{s.none}</EmptyState>
          ) : (
            <List label={s.tab}>
              {students.map((student) => {
                const finished = lessons > 0 && student.done >= lessons;
                const since = [student.firstAt, student.boughtAt, student.startedAt].filter((at): at is string => at !== null).sort()[0];
                return (
                  <ListRow key={student.customerId}>
                    <RowLead
                      title={student.who ?? s.hidden}
                      href={seeCustomers ? `/admin/${store.slug}/customers/${student.customerId}` : undefined}
                      sub={since ? fillWords(s.since, { date: date(since) }) : undefined}
                    />
                    <RowFact sub={student.lastLesson && student.lastAt ? fillWords(s.last, { lesson: student.lastLesson, date: date(student.lastAt) }) : undefined}>
                      {student.done === 0 ? (student.startedAt ? s.startedNone : s.notStarted) : fillWords(s.progress, { done: student.done, total: lessons })}
                    </RowFact>
                    {quizzes > 0 && <RowFact>{fillWords(s.quizzes, { passed: student.quizzes, total: quizzes })}</RowFact>}
                    <span className="flex shrink-0 flex-wrap items-center gap-2">
                      {finished && (
                        <Chip signal="positive" dot>
                          {s.finished}
                        </Chip>
                      )}
                      {student.boughtAt && <Chip>{fillWords(s.bought, { date: date(student.boughtAt) })}</Chip>}
                      {student.certificate && (
                        <StudentCertificate
                          w={w.certificates}
                          certificate={student.certificate}
                          href={certificateHref(student.certificate.token)}
                          who={student.who ?? s.hidden}
                          act={act}
                          ids={{ course: course.id, customer: student.customerId }}
                        />
                      )}
                    </span>
                  </ListRow>
                );
              })}
            </List>
          )}
          {total > STUDENTS_SHOWN && <p className="text-sm text-muted">{fillWords(s.more, { n: total - STUDENTS_SHOWN })}</p>}
          {!seeCustomers && students.length > 0 && <p className="text-sm text-muted">{s.hiddenNote}</p>}
        </div>
      </Card>
    </div>
  );
}
