import { connection } from "next/server";
import { z } from "zod";

import { fail } from "@/lib/route-fail";
import { sameSite } from "@/lib/same-site";

const place = {
  store: z.string().min(1).max(80),
  market: z.string().min(1).max(40),
  course: z.string().min(1).max(80),
  // A path on the site itself: never another host (`//`, `/\`).
  to: z.string().max(400).regex(/^\/(?![/\\])/),
};

/**
 * The forms on a course's pages (D995, D1016, D1018), each a plain form: the store and market by their addresses, the course by its, and where to
 * go after. `done` (the default, sent without `kind`) marks a lesson done or not done; `start` is *Start the course*; `emails` switches the
 * email the morning a lesson opens off or on for the signed-in learner, or off by a stop link's `token`, signed in or not; `quiz` sends a
 * lesson's quiz answered (`q0`, `q1`, …, read apart); `certificate` asks for the learner's certificate (D1019) and `name` corrects the name
 * on it, by its token.
 */
const courseForm = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("done"), ...place, lesson: z.uuid(), done: z.enum(["1", "0"]) }),
  z.object({ kind: z.literal("start"), ...place }),
  z.object({ kind: z.literal("emails"), ...place, on: z.enum(["1", "0"]), token: z.string().max(64).optional() }),
  z.object({ kind: z.literal("quiz"), ...place, lesson: z.uuid() }),
  z.object({ kind: z.literal("certificate"), ...place }),
  z.object({ kind: z.literal("name"), ...place, token: z.string().max(64), name: z.string().max(400) }),
]);

/**
 * A learner's press on a course's pages (D995, D1016, `docs/courses.md`): the store's signed-in customer, from the course's own site (so it
 * works before any script). A lesson marked done is saved (`markLesson()`) and the learner goes on to the next lesson, or back to the course
 * after the last; Start writes their start (`startCourse()`) and opens the first lesson; the emails' switch is saved; a quiz's answers are
 * checked and the signed-in learner's best kept (`takeQuiz()`), and the lesson's page comes back with the answers in its address (`?a=`),
 * where it shows which were right. One who may not (signed out, a course they may not take, a lesson not open yet) goes where the form
 * said, and the page there says why.
 */
export async function POST(request: Request) {
  await connection();
  if (!sameSite(request)) return fail(403, "Lessons are marked from their own site only.");
  const raw = Object.fromEntries(await request.formData());
  const parsed = courseForm.safeParse({ kind: "done", ...raw });
  if (!parsed.success) return fail(400, "The form could not be read.");
  const form = parsed.data;
  const [{ resolveCourseShop }, { coursesOn }, site] = await Promise.all([import("@/server/shop"), import("@/lib/extensions"), import("@/server/course-site")]);
  const shop = await resolveCourseShop(form.store, form.market);
  if (!shop || !coursesOn(shop.store)) return fail(404, "There is no such course.");
  const where = { marketCode: shop.market.code, locale: shop.market.locale };
  const { lessonReturn } = await import("@/lib/courses");
  const back = new URL(lessonReturn(form.to), new URL(request.url).origin);
  if (form.kind === "quiz") {
    const [{ answersParam, quizFormAnswers }, { takeQuiz }] = await Promise.all([import("@/lib/course-quiz"), import("@/server/course-quiz")]);
    const taken = await takeQuiz(shop.store, form.course, form.lesson, quizFormAnswers(raw));
    if (taken) {
      back.searchParams.set("a", answersParam(taken.answers));
      back.hash = "quiz";
    }
  } else if (form.kind === "certificate" || form.kind === "name") {
    const certificates = await import("@/server/course-certificates");
    if (form.kind === "name") {
      if (!(await certificates.renameCertificate(shop.store.id, form.token, form.name))) back.searchParams.set("name", "0");
    } else {
      // Made (or already there): the learner goes to it; not due, they stay on the course's page, which says what is left.
      const made = await certificates.claimCertificate(shop.store, form.course);
      if (made && !made.withdrawn) {
        const { marketPath } = await import("@/lib/paths");
        back.pathname = marketPath(shop.store.slug, shop.market.slug, `/certificates/${made.token}`);
        back.search = "";
      }
    }
  } else if (form.kind === "done") await site.markLesson(shop.store, form.course, form.lesson, form.done === "1", where);
  else if (form.kind === "start") await site.startCourse(shop.store, form.course, where);
  else if (form.token) await site.stopCourseEmails(form.token, shop.store.id);
  else await site.setCourseEmails(shop.store, form.course, form.on === "1");
  return new Response(null, { status: 303, headers: { Location: back.toString(), "Cache-Control": "no-store" } });
}
