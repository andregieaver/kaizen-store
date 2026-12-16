import { connection } from "next/server";

import { lockKind, type RowGate } from "@/lib/content-lock";
import { courseText, fill } from "@/lib/course-text";
import { coursesOn } from "@/lib/extensions";
import type { CourseMessages } from "@/lib/messages/en-course";
import { resolveCourseShop } from "@/server/shop";

/**
 * The parts a store's course pages share (D995, `docs/courses.md`): the shop with courses on, read per request (a reader's access and
 * progress are theirs), and the few words every course card and page says.
 */
export async function courseShop(storeSlug: string, marketSlug: string) {
  await connection();
  const shop = await resolveCourseShop(storeSlug, marketSlug);
  // Courses on (the feature, and the account's Courses extension): else the course pages are not there.
  if (!shop || !coursesOn(shop.store)) return null;
  return { ...shop, w: courseText(shop.market.lang) };
}

/** Who may take a course, as its card and page say it: free, free with email, or for members. */
export function accessWord(gate: RowGate | null, w: CourseMessages): string {
  if (!gate) return w.free;
  const kind = lockKind(gate);
  return kind === "members" ? w.members : kind === "pass" ? w.paid : w.email;
}

/** A course's size: its lessons and, where its lessons say, its minutes. */
export function sizeWords(lessons: number, minutes: number | null, w: CourseMessages): string {
  const count = fill(lessons === 1 ? w.lessonOne : w.lessonMany, { n: lessons });
  return minutes ? `${count} · ${fill(w.minutes, { n: minutes })}` : count;
}

/** A learner's progress as a bar, with its words beside it for screen readers and everyone. */
export function ProgressBar({ done, total, w }: { done: number; total: number; w: CourseMessages }) {
  const words = fill(w.progress, { done, total });
  return (
    <div className="flex flex-col gap-1">
      <div className="h-2 w-full overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={words}>
        <div className="h-full rounded-full bg-foreground" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
      </div>
      <p className="text-sm text-muted">{words}</p>
    </div>
  );
}

/** The fields every form on a course's pages sends (`/api/courses/done`): the store, market and course by their addresses, what it does and where to go after. */
export function CourseFormFields({ form, kind, to }: { form: { store: string; market: string; course: string }; kind: "start" | "emails" | "certificate" | "name"; to: string }) {
  return (
    <>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="store" value={form.store} />
      <input type="hidden" name="market" value={form.market} />
      <input type="hidden" name="course" value={form.course} />
      <input type="hidden" name="to" value={to} />
    </>
  );
}
