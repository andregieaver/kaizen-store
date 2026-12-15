import { connection } from "next/server";
import { z } from "zod";

import { fail } from "@/lib/route-fail";
import { sameSite } from "@/lib/same-site";

/** The Done form on a lesson (D995): the store and market by their addresses, the course by its, the lesson, and where to go after. */
const doneForm = z.object({
  store: z.string().min(1).max(80),
  market: z.string().min(1).max(40),
  course: z.string().min(1).max(80),
  lesson: z.uuid(),
  done: z.enum(["1", "0"]),
  // A path on the site itself: never another host (`//`, `/\`).
  to: z.string().max(400).regex(/^\/(?![/\\])/),
});

/**
 * A lesson marked done, or not done, by its learner (D995, `docs/courses.md`): the store's signed-in customer, from the lesson's own page
 * (a plain form, so it works before any script). The progress is saved (`markLesson()`) and the learner goes on to the next lesson, or back
 * to the course after the last; one who may not mark it (signed out, or a course they may not take) goes back to the lesson's course.
 */
export async function POST(request: Request) {
  await connection();
  if (!sameSite(request)) return fail(403, "Lessons are marked from their own site only.");
  const parsed = doneForm.safeParse(Object.fromEntries(await request.formData()));
  if (!parsed.success) return fail(400, "The form could not be read.");
  const { store: storeSlug, market: marketSlug, course, lesson, done, to } = parsed.data;
  const [{ resolveCourseShop }, { coursesOn }, { markLesson }] = await Promise.all([import("@/server/shop"), import("@/lib/extensions"), import("@/server/course-site")]);
  const shop = await resolveCourseShop(storeSlug, marketSlug);
  if (!shop || !coursesOn(shop.store)) return fail(404, "There is no such course.");
  await markLesson(shop.store.id, course, lesson, done === "1");
  const { lessonReturn } = await import("@/lib/courses");
  return new Response(null, { status: 303, headers: { Location: `${new URL(request.url).origin}${lessonReturn(to)}`, "Cache-Control": "no-store" } });
}
