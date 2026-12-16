"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { FormState } from "@/components/admin/action-form";
import type { CoursesMessages } from "@/lib/admin-messages/courses.en";
import { fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, type AdminLang } from "@/lib/admin-lang";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import { COURSES_WORDS } from "@/lib/admin-words/courses";
import { parseAccessForm, parseCourseForm, parseCourseSale, parseLessonForm, parseOpening, type CourseProblem } from "@/lib/courses";
import { featureOffText } from "@/lib/feature-labels";
import { formatMoney } from "@/lib/money";
import { parseQuestionForm, parseQuizRules } from "@/lib/course-quiz";
import { parseSlidesOutline } from "@/lib/slides";
import { featureOn } from "@/lib/store-features";
import {
  addLesson,
  addSection,
  createCourse,
  deleteCourse,
  deleteLesson,
  deleteSection,
  getCourse,
  moveLesson,
  moveSection,
  publishCourse,
  renameSection,
  setCourseGate,
  setCourseCertificates,
  setCourseSlides,
  setLessonPreview,
  setLessonSlides,
  setSectionOpening,
  updateCourse,
  updateLesson,
  type CourseResult,
} from "@/server/courses";
import type { Membership } from "@/server/auth";
import { canSeeCourseSales, courseSaleOff, refundCourseSale } from "@/server/course-selling";
import { storeAction } from "@/server/store-action";

/**
 * Every change the Courses screens make (D995, `docs/courses.md`), as one action: each form binds the store and its `op`, which is checked
 * here whatever a stale page sends (the server-reference manifest keeps one entry for all of them). Each checks the member may change courses, that the account has the extension (refused while it is
 * read-only too) and that the feature is on, answers in the member's language, and draws the page again on success; making a course or a
 * lesson moves to it, deleting one moves back.
 */

type Moved = FormState | { to: string };

const OPS = [
  "create",
  "save",
  "access",
  "publish",
  "unpublish",
  "delete",
  "narrate",
  "narrate.all",
  "present",
  "present.all",
  "presenter.place",
  "slides.show",
  "slides.hide",
  "certificates.on",
  "certificates.off",
  "certificate.withdraw",
  "certificate.restore",
  "lesson.add",
  "lesson.save",
  "lesson.preview",
  "lesson.up",
  "lesson.down",
  "lesson.delete",
  "lesson.narrate",
  "lesson.narration.remove",
  "lesson.present",
  "lesson.presenter.remove",
  "lesson.presenter.place",
  "lesson.slides",
  "lesson.slides.reset",
  "lesson.quiz.question",
  "lesson.quiz.remove-question",
  "lesson.quiz.write",
  "lesson.quiz.rules",
  "lesson.quiz.delete",
  "section.add",
  "section.rename",
  "section.up",
  "section.down",
  "section.delete",
  "sale.refund",
] as const;
type Op = (typeof OPS)[number];

const isUuid = (value: string) => z.uuid().safeParse(value).success;

const field = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

/** A refusal in the editor's words; with `field`, said at that field too. */
const refused = (message: string, field?: string): FormState => ({ status: "error", messages: [message], ...(field && { fields: { [field]: message } }) });

/** A form's problem, said under its field where it has one. */
function formProblem(w: CoursesMessages, problem: CourseProblem): FormState {
  const fieldOf: Partial<Record<CourseProblem, string>> = { title: "title", summary: "summary", image: "imageUrl", slug: "slug", video: "videoUrl", minutes: "minutes", plans: "plan", opening: "openDays" };
  const message = w.problems[problem];
  const at = fieldOf[problem];
  return { status: "error", messages: [message], ...(at ? { fields: { [at]: message } } : {}) };
}

const answer = (w: CoursesMessages, result: CourseResult): FormState => (result.ok ? { status: "ok", messages: [] } : refused(w.problems[result.problem]));

/**
 * A paid course (D998): its pass made or changed with the prices and days typed (`savePagePass()`, D981: a hidden product of the kind
 * `pass`, so VAT, the invoice, refunds and the withdrawal consent are a sale's), then the course's gate set to it. A store's with the shop
 * and a country to sell in, by someone who may change products (the price is a product's); or a workspace's course site (D1008), which has
 * no products of its own, by someone who may change its courses.
 */
async function sellCourse(member: Membership, w: CoursesMessages, courseId: string, form: FormData): Promise<FormState> {
  const { store } = member;
  const off = courseSaleOff(member);
  if (off) return refused(w.course.saleOff[off]);
  const main = store.keptMarkets[0]!;
  const parsed = parseCourseSale(form, store.keptMarkets.map((market) => ({ code: market.code, currency: market.nativeCurrency })));
  if (!parsed.ok) return refused(w.problems[parsed.problem], parsed.problem === "days" ? "days" : `price.${main.code}`);
  const course = await getCourse(store.id, courseId);
  if (!course) return refused(w.problems.not_found);
  const { savePagePass } = await import("@/server/page-pass");
  const input = { productId: course.gate?.pass ?? null, title: course.title, locale: store.localization.locales[0] ?? main.locale, ...parsed.sale };
  const saved = await savePagePass(store, input, member.account);
  if (!saved.ok) return refused(w.problems.price, `price.${main.code}`);
  return answer(w, await setCourseGate(store.id, courseId, { keys: ["pass"], pass: saved.pass.productId }));
}

/**
 * A lesson or a course asked to be read aloud (D1001) in the voice and pace the form sends (Customise), else the course's own: the first
 * lessons are read right after the answer, the rest by the dispatcher every five minutes.
 */
async function narrate(member: Membership, w: CoursesMessages, courseId: string, lessonId: string | null, form: FormData, all: boolean): Promise<FormState> {
  const narration = await import("@/server/course-narration");
  const voice = field(form, "voice") || null;
  const rate = Number(field(form, "rate") || 0);
  const locale = member.store.localization.locales[0] ?? null;
  const asked = lessonId
    ? await narration.askNarration(member.store.id, [lessonId], voice ?? (await narration.lessonNarration(member.store.id, lessonId, locale)).voice, rate, member.account.id)
    : await narration.askCourseNarration(member.store.id, courseId, { voice, rate, all, locale, accountId: member.account.id });
  if (!asked.ok) return refused(w.narration.problems[asked.problem]);
  if (asked.asked > 0) await narration.makeNarrationsSoon();
  return { status: "ok", messages: [] };
}

/**
 * A lesson or a course asked to be presented by a stock AI presenter (D1004) as the form sends it (Customise), else the course's own
 * presenter: sent right after the answer and asked after for a few minutes, then by the dispatcher every five minutes. Lessons that did
 * not fit the month's minutes are said.
 */
async function present(member: Membership, w: CoursesMessages, courseId: string, lessonId: string | null, form: FormData, all: boolean): Promise<FormState> {
  const presenter = await import("@/server/course-presenter");
  const locale = member.store.localization.locales[0] ?? null;
  const rate = Number(field(form, "rate") || 0);
  const chosen = { presenter: field(form, "presenter") || undefined, pose: field(form, "pose") || null, voice: field(form, "voice") || null, rate, place: field(form, "place") || null };
  const context = { locale, accountId: member.account.id };
  const asked = lessonId
    ? await presenter.askPresenter(member.store.id, [lessonId], { ...chosen, presenter: chosen.presenter ?? (await presenter.lessonPresenter(member.store.id, lessonId, locale)).presenter }, context)
    : await presenter.askCoursePresenter(member.store.id, courseId, { choice: chosen, all, ...context });
  if (!asked.ok) return refused(w.presenter.problems[asked.problem]);
  if (asked.asked > 0) await presenter.runPresentersSoon();
  return { status: "ok", messages: asked.over > 0 ? [fillWords(w.presenter.over, { n: asked.over })] : [] };
}

/** Where the presenter stands on a lesson's or the course's slides (D1004): no new video. */
async function placePresenter(member: Membership, w: CoursesMessages, where: { lessonId: string } | { courseId: string }, form: FormData): Promise<FormState> {
  const { placePresenter } = await import("@/server/course-presenter");
  return (await placePresenter(member.store.id, where, field(form, "place"))) > 0 ? { status: "ok", messages: [] } : refused(w.presenter.problems.invalid);
}

/**
 * A lesson's quiz changed (D1018): a question saved (`at`, its number from 0; none, a new one) or removed, the AI's questions written, the
 * rules under Customise, or the quiz removed. Answers in the quiz card's words.
 */
async function changeQuiz(member: Membership, w: CoursesMessages, op: Op, courseId: string, lessonId: string, form: FormData): Promise<FormState> {
  const quiz = await import("@/server/course-quiz");
  const storeId = member.store.id;
  const done = (result: { ok: true } | { ok: false; problem: keyof CoursesMessages["quiz"]["problems"] }): FormState =>
    result.ok ? { status: "ok", messages: [] } : refused(w.quiz.problems[result.problem]);
  const rawAt = field(form, "at");
  if (rawAt && !/^[0-9]$/.test(rawAt)) return refused(w.quiz.problems.not_found);
  const at = rawAt ? Number(rawAt) : null;
  switch (op) {
    case "lesson.quiz.question": {
      const parsed = parseQuestionForm(form);
      if (!parsed.ok) return refused(w.quiz.problems[parsed.problem], parsed.problem === "question" ? "text" : undefined);
      return done(await quiz.saveQuestion(storeId, courseId, lessonId, at, parsed.question));
    }
    case "lesson.quiz.remove-question":
      return at === null ? refused(w.quiz.problems.not_found) : done(await quiz.removeQuestion(storeId, courseId, lessonId, at));
    case "lesson.quiz.write": {
      const { writeQuizQuestions } = await import("@/server/course-quiz-writer");
      const written = await writeQuizQuestions(storeId, courseId, lessonId, member.account.id);
      if (!written.ok) return done(written);
      return { status: "ok", messages: [fillWords(written.added === 1 ? w.quiz.written.one : w.quiz.written.many, { n: written.added })] };
    }
    case "lesson.quiz.rules": {
      const parsed = parseQuizRules(form);
      if (!parsed.ok) return refused(w.quiz.problems[parsed.problem], "passPercent");
      return done(await quiz.setQuizRules(storeId, courseId, lessonId, { mustPass: parsed.mustPass, passPercent: parsed.passPercent }));
    }
    default:
      return done(await quiz.removeQuiz(storeId, courseId, lessonId));
  }
}

/**
 * *Refund* on Course sales (D1008): the whole order paid back, which ends the pass. A store's sale needs the orders' key too; an order that
 * holds more than passes is refunded on its own page.
 */
async function refundSale(member: Membership, w: CoursesMessages, lang: AdminLang, orderId: string): Promise<FormState> {
  if (!canSeeCourseSales(member, true)) return refused(w.sales.problems.rights);
  if (!isUuid(orderId)) return refused(w.sales.problems.gone);
  const refunded = await refundCourseSale(member.store.id, orderId, member.account.id);
  if (!refunded.ok) return refused(w.sales.problems[refunded.problem]);
  return { status: "ok", messages: [fillWords(w.sales.done, { amount: formatMoney(refunded.amountMinor, refunded.currency, ADMIN_LANG_FACTS[lang].locale, { decimals: "hide_whole" }) })] };
}

export async function courseAction(store: string, raw: string, _state: FormState, form: FormData): Promise<FormState> {
  const op: Op | null = (OPS as readonly string[]).includes(raw) ? (raw as Op) : null;
  const moved = await storeAction(
    { store, key: "courses:write", action: `courses.${op ?? "unknown"}`, extension: "courses", answer: (message): Moved => refused(message) },
    async (member, lang): Promise<Moved> => {
      const w = COURSES_WORDS[lang];
      if (!op) return refused(w.problems.invalid);
      if (!featureOn(member.store, "courses")) return refused(featureOffText("courses", COMMON_WORDS[lang].features));
      const storeId = member.store.id;
      const base = `/admin/${member.store.slug}/courses`;
      const course = field(form, "course");
      const lesson = field(form, "lesson");
      // A stale or altered form names no course or lesson of this store: refused as one, not left to the database's cast.
      if (op === "sale.refund") return refundSale(member, w, lang, field(form, "order"));
      if (op !== "create" && !isUuid(course)) return refused(w.problems.not_found);
      if (op.startsWith("lesson.") && op !== "lesson.add" && !isUuid(lesson)) return refused(w.problems.not_found);
      const section = field(form, "section");
      if (op.startsWith("section.") && op !== "section.add" && !isUuid(section)) return refused(w.problems.not_found);
      switch (op) {
        case "create": {
          const made = await createCourse(storeId, member.account.id, field(form, "title"));
          return made.ok ? { to: `${base}/${made.id}` } : made.problem === "invalid" ? formProblem(w, "title") : answer(w, made);
        }
        case "save": {
          const parsed = parseCourseForm(form);
          if (!parsed.ok) return formProblem(w, parsed.problem);
          const saved = await updateCourse(storeId, course, parsed.input);
          return saved.ok || saved.problem !== "taken" ? answer(w, saved) : refused(w.problems.taken, "slug");
        }
        case "access": {
          const parsed = parseAccessForm(form);
          if (!parsed.ok) return formProblem(w, parsed.problem);
          return parsed.access === "pass" ? sellCourse(member, w, course, form) : answer(w, await setCourseGate(storeId, course, parsed.gate));
        }
        case "publish":
        case "unpublish":
          return answer(w, await publishCourse(storeId, course, op === "publish"));
        case "delete": {
          const gone = await deleteCourse(storeId, course);
          return gone.ok ? { to: base } : answer(w, gone);
        }
        case "lesson.add": {
          const made = await addLesson(storeId, course, field(form, "title"));
          return made.ok ? { to: `${base}/${course}/lessons/${made.id}` } : made.problem === "invalid" ? formProblem(w, "title") : answer(w, made);
        }
        case "lesson.save": {
          const parsed = parseLessonForm(form);
          if (!parsed.ok) return formProblem(w, parsed.problem);
          const saved = await updateLesson(storeId, course, lesson, parsed.input);
          return saved.ok || saved.problem !== "taken" ? answer(w, saved) : refused(w.problems.taken, "slug");
        }
        case "lesson.preview":
          return answer(w, await setLessonPreview(storeId, course, lesson, field(form, "preview") === "on"));
        case "lesson.up":
        case "lesson.down":
          return answer(w, await moveLesson(storeId, course, lesson, op === "lesson.up" ? -1 : 1));
        case "lesson.delete": {
          const gone = await deleteLesson(storeId, course, lesson);
          return gone.ok ? { to: `${base}/${course}` } : answer(w, gone);
        }
        case "narrate":
        case "narrate.all":
          return narrate(member, w, course, null, form, op === "narrate.all");
        case "lesson.narrate":
          return narrate(member, w, course, lesson, form, false);
        case "lesson.narration.remove": {
          const { removeNarration } = await import("@/server/course-narration");
          return (await removeNarration(storeId, lesson)) ? { status: "ok", messages: [] } : refused(w.problems.not_found);
        }
        case "present":
        case "present.all":
          return present(member, w, course, null, form, op === "present.all");
        case "presenter.place":
          return placePresenter(member, w, { courseId: course }, form);
        case "lesson.present":
          return present(member, w, course, lesson, form, false);
        case "lesson.presenter.remove": {
          const { removePresenter } = await import("@/server/course-presenter");
          return (await removePresenter(storeId, lesson)) ? { status: "ok", messages: [] } : refused(w.problems.not_found);
        }
        case "lesson.presenter.place":
          return placePresenter(member, w, { lessonId: lesson }, form);
        case "slides.show":
        case "slides.hide":
          return answer(w, await setCourseSlides(storeId, course, op === "slides.show"));
        case "certificates.on":
        case "certificates.off":
          return answer(w, await setCourseCertificates(storeId, course, op === "certificates.on"));
        case "certificate.withdraw":
        case "certificate.restore": {
          // A learner's certificate of this course (D1019), withdrawn or given back; the Students tab names the learner.
          const customer = field(form, "customer");
          if (!isUuid(customer)) return refused(w.problems.not_found);
          const { withdrawCertificate } = await import("@/server/course-certificates");
          return (await withdrawCertificate(storeId, course, customer, op === "certificate.withdraw")) ? { status: "ok", messages: [] } : refused(w.problems.not_found);
        }
        case "lesson.slides": {
          const parsed = parseSlidesOutline(field(form, "outline"));
          if (!parsed.ok) return refused(w.slides.problems[parsed.problem], "outline");
          return answer(w, await setLessonSlides(storeId, course, lesson, parsed.slides));
        }
        case "lesson.slides.reset":
          return answer(w, await setLessonSlides(storeId, course, lesson, null));
        case "lesson.quiz.question":
        case "lesson.quiz.remove-question":
        case "lesson.quiz.write":
        case "lesson.quiz.rules":
        case "lesson.quiz.delete":
          return changeQuiz(member, w, op, course, lesson, form);
        case "section.add": {
          const before = field(form, "before");
          if (before && !isUuid(before)) return refused(w.problems.not_found);
          const made = await addSection(storeId, course, field(form, "title"), before || null);
          return made.ok || made.problem !== "invalid" ? answer(w, made) : formProblem(w, "title");
        }
        case "section.rename": {
          // The name, and when every lesson under the section opens where the form chose one (D1016).
          const opening = parseOpening(form);
          if (!opening.ok) return formProblem(w, opening.problem);
          const renamed = await renameSection(storeId, course, section, field(form, "title"));
          if (!renamed.ok) return renamed.problem !== "invalid" ? answer(w, renamed) : formProblem(w, "title");
          return opening.opening === undefined ? answer(w, renamed) : answer(w, await setSectionOpening(storeId, course, section, opening.opening));
        }
        case "section.up":
        case "section.down":
          return answer(w, await moveSection(storeId, course, section, op === "section.up" ? -1 : 1));
        case "section.delete":
          return answer(w, await deleteSection(storeId, course, section));
      }
    },
  );
  if ("to" in moved) redirect(moved.to);
  if (moved.status === "ok") refresh();
  return moved;
}
