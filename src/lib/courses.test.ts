import { describe, expect, it } from "vitest";

import {
  accessOfGate,
  calendarDay,
  countsDays,
  COURSE_LIMITS,
  courseItems,
  courseMinutes,
  courseOutline,
  courseSlugOf,
  dayAfter,
  freeSlug,
  gateOfAccess,
  lessonAfter,
  lessonBefore,
  lessonOpen,
  lessonReturn,
  lessonSections,
  lessonVideo,
  movedOrder,
  openingColumns,
  openingOf,
  orderWithSection,
  parseAccessForm,
  parseCourseForm,
  parseCourseSale,
  parseLessonForm,
  parseOpening,
  progressOf,
  readGate,
  readLessonBody,
} from "./courses";

const form = (fields: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) for (const v of Array.isArray(value) ? value : [value]) data.append(key, v);
  return data;
};

describe("courses (D995)", () => {
  it("makes an address from a title, Norwegian letters written plainly, and finds a free one", () => {
    expect(courseSlugOf("Kom i gang med søk")).toBe("kom-i-gang-med-sok");
    expect(courseSlugOf("Ærlig blåbær")).toBe("aerlig-blabaer");
    expect(courseSlugOf("Café Größe")).toBe("cafe-grosse");
    expect(courseSlugOf("!!!")).toBe("course");
    expect(courseSlugOf("a".repeat(200))).toHaveLength(80);
    expect(freeSlug("start", new Set())).toBe("start");
    expect(freeSlug("start", new Set(["start", "start-2"]))).toBe("start-3");
    expect(freeSlug("a".repeat(80), new Set(["a".repeat(80)]))).toBe(`${"a".repeat(78)}-2`);
  });

  it("keeps who may take a course as a locked page's gate, and reads it back", () => {
    expect(gateOfAccess("anyone")).toBeNull();
    expect(gateOfAccess("email")).toEqual({ keys: ["email"] });
    expect(gateOfAccess("members")).toEqual({ keys: ["members"] });
    expect(gateOfAccess("members", ["gold"])).toEqual({ keys: ["members"], plans: ["gold"] });
    expect(accessOfGate(null)).toBe("anyone");
    expect(accessOfGate({ keys: ["email"] })).toBe("email");
    expect(accessOfGate({ keys: ["members"], plans: ["gold"] })).toBe("members");
  });

  it("keeps a paid course as a gate with its pass, and reads it back as paid (D998)", () => {
    const pass = "7d3b7a2e-0c6e-4f0a-9d7b-2a1c3e4f5a6b";
    expect(gateOfAccess("pass", [], pass)).toEqual({ keys: ["pass"], pass });
    expect(gateOfAccess("pass")).toEqual({ keys: ["pass"] });
    expect(accessOfGate({ keys: ["pass"], pass })).toBe("pass");
    expect(readGate({ keys: ["pass"], pass })).toEqual({ keys: ["pass"], pass });
    expect(readGate({ keys: ["pass"], pass: "not-a-uuid" })).toEqual({ keys: ["email"] });
  });

  it("reads a paid course's sale: the main price is needed, others may be empty, days for good or 1 to 3650 (D998)", () => {
    const markets = [
      { code: "NO", currency: "NOK" },
      { code: "SE", currency: "SEK" },
      { code: "DK", currency: "DKK" },
    ];
    expect(parseCourseSale(form({ "price.NO": "490", "price.SE": "", days: "" }), markets)).toEqual({
      ok: true,
      sale: { prices: { NO: 49000, SE: null, DK: null }, days: null },
    });
    expect(parseCourseSale(form({ "price.NO": "1 290,50", "price.SE": "399", "price.DK": "69,5", days: "365" }), markets)).toEqual({
      ok: true,
      sale: { prices: { NO: 129050, SE: 39900, DK: 6950 }, days: 365 },
    });
    expect(parseCourseSale(form({ "price.NO": "" }), markets)).toEqual({ ok: false, problem: "price" });
    expect(parseCourseSale(form({ "price.NO": "0" }), markets)).toEqual({ ok: false, problem: "price" });
    expect(parseCourseSale(form({ "price.NO": "490", "price.SE": "abc" }), markets)).toEqual({ ok: false, problem: "price" });
    expect(parseCourseSale(form({ "price.NO": "490", "price.DK": "-5" }), markets)).toEqual({ ok: false, problem: "price" });
    expect(parseCourseSale(form({ "price.NO": "490", days: "0" }), markets)).toEqual({ ok: false, problem: "days" });
    expect(parseCourseSale(form({ "price.NO": "490", days: "3651" }), markets)).toEqual({ ok: false, problem: "days" });
    expect(parseCourseSale(form({ "price.NO": "490", days: "2.5" }), markets)).toEqual({ ok: false, problem: "days" });
    expect(parseCourseSale(form({ "price.NO": "490" }), [])).toEqual({ ok: false, problem: "price" });
  });

  it("reads a stored gate, and a row it cannot read stays shut", () => {
    expect(readGate(null)).toBeNull();
    expect(readGate({ keys: ["members"], plans: ["gold"] })).toEqual({ keys: ["members"], plans: ["gold"] });
    expect(readGate({ keys: [] })).toEqual({ keys: ["email"] });
    expect(readGate("anyone")).toEqual({ keys: ["email"] });
  });

  it("reads who may take a course from the form, plans only for members", () => {
    expect(parseAccessForm(form({ access: "anyone", plan: "gold" }))).toEqual({ ok: true, access: "anyone", gate: null });
    expect(parseAccessForm(form({ access: "email", plan: "gold" }))).toEqual({ ok: true, access: "email", gate: { keys: ["email"] } });
    expect(parseAccessForm(form({ access: "members", plan: ["gold", "gold", "silver"] }))).toEqual({
      ok: true,
      access: "members",
      gate: { keys: ["members"], plans: ["gold", "silver"] },
    });
    expect(parseAccessForm(form({ access: "something" }))).toEqual({ ok: true, access: "anyone", gate: null });
    // A paid course's gate names its pass, which the server makes first: from the form alone it stays shut.
    expect(parseAccessForm(form({ access: "pass", plan: "gold" }))).toEqual({ ok: true, access: "pass", gate: { keys: ["pass"] } });
    expect(parseAccessForm(form({ access: "members", plan: "x".repeat(81) }))).toEqual({ ok: false, problem: "plans" });
  });

  it("checks a course's form", () => {
    expect(parseCourseForm(form({ title: "  Start here  ", summary: "", imageUrl: "", slug: "" }))).toEqual({
      ok: true,
      input: { title: "Start here", summary: null, imageUrl: null, slug: null },
    });
    expect(parseCourseForm(form({ title: " " }))).toEqual({ ok: false, problem: "title" });
    expect(parseCourseForm(form({ title: "x".repeat(COURSE_LIMITS.title + 1) }))).toEqual({ ok: false, problem: "title" });
    expect(parseCourseForm(form({ title: "A", summary: "x".repeat(COURSE_LIMITS.summary + 1) }))).toEqual({ ok: false, problem: "summary" });
    expect(parseCourseForm(form({ title: "A", imageUrl: "http://example.com/a.png" }))).toEqual({ ok: false, problem: "image" });
    expect(parseCourseForm(form({ title: "A", slug: "Not An Address" }))).toEqual({ ok: false, problem: "slug" });
    expect(parseCourseForm(form({ title: "A", slug: "Start-Here" }))).toMatchObject({ ok: true, input: { slug: "start-here" } });
  });

  it("knows a lesson's video: YouTube, Vimeo or a video file over https, nothing else", () => {
    expect(lessonVideo("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toMatchObject({ kind: "youtube" });
    expect(lessonVideo("https://vimeo.com/76979871")).toMatchObject({ kind: "vimeo" });
    expect(lessonVideo("https://cdn.example.com/lesson-1.mp4")).toEqual({ kind: "file", url: "https://cdn.example.com/lesson-1.mp4" });
    expect(lessonVideo("http://cdn.example.com/lesson-1.mp4")).toBeNull();
    expect(lessonVideo("https://example.com/page")).toBeNull();
    expect(lessonVideo("javascript:alert(1)")).toBeNull();
    expect(lessonVideo("")).toBeNull();
    expect(lessonVideo(null)).toBeNull();
  });

  it("checks a lesson's form: its video, minutes and text", () => {
    const body = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }] });
    const ok = parseLessonForm(form({ title: "One", videoUrl: "https://vimeo.com/76979871", minutes: "12", preview: "on", body }));
    expect(ok).toMatchObject({ ok: true, input: { title: "One", minutes: 12, preview: true, slug: null } });
    expect(ok.ok && JSON.stringify(ok.input.body)).toContain("Hello");
    expect(parseLessonForm(form({ title: "One" }))).toMatchObject({ ok: true, input: { videoUrl: null, minutes: null, preview: false } });
    expect(parseLessonForm(form({ title: "" }))).toEqual({ ok: false, problem: "title" });
    expect(parseLessonForm(form({ title: "One", videoUrl: "https://example.com/page" }))).toEqual({ ok: false, problem: "video" });
    for (const minutes of ["0", "1.5", "601", "ten"]) expect(parseLessonForm(form({ title: "One", minutes }))).toEqual({ ok: false, problem: "minutes" });
    expect(parseLessonForm(form({ title: "One", body: "{not json" }))).toEqual({ ok: false, problem: "body" });
    expect(parseLessonForm(form({ title: "One", body: "x".repeat(COURSE_LIMITS.lessonBody + 1) }))).toEqual({ ok: false, problem: "body" });
  });

  it("reads a stored lesson text, and an empty one for anything else", () => {
    expect(readLessonBody(null)).toEqual(readLessonBody(undefined));
    expect(readLessonBody("<script>")).toEqual(readLessonBody(null));
  });

  it("says where a learner stands, and the lessons around one", () => {
    const lessons = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(progressOf(lessons, new Set())).toEqual({ done: 0, total: 3, percent: 0, next: "a", finished: false });
    expect(progressOf(lessons, new Set(["a", "c"]))).toEqual({ done: 2, total: 3, percent: 67, next: "b", finished: false });
    expect(progressOf(lessons, new Set(["a", "b", "c", "gone"]))).toEqual({ done: 3, total: 3, percent: 100, next: null, finished: true });
    expect(progressOf([], new Set())).toEqual({ done: 0, total: 0, percent: 0, next: null, finished: false });
    expect(lessonAfter(lessons, "a")?.id).toBe("b");
    expect(lessonAfter(lessons, "c")).toBeNull();
    expect(lessonBefore(lessons, "b")?.id).toBe("a");
    expect(lessonBefore(lessons, "a")).toBeNull();
    expect(lessonAfter(lessons, "x")).toBeNull();
  });

  it("adds up a course's minutes, or says nothing when no lesson does", () => {
    expect(courseMinutes([{ minutes: 5 }, { minutes: null }, { minutes: 10 }])).toBe(15);
    expect(courseMinutes([{ minutes: null }])).toBeNull();
    expect(courseMinutes([])).toBeNull();
  });

  it("sends the Done form back only to a path on the site itself", () => {
    expect(lessonReturn("/s/shop/no/courses/coffee/grind")).toBe("/s/shop/no/courses/coffee/grind");
    expect(lessonReturn("/courses/coffee?x=1#top")).toBe("/courses/coffee?x=1");
    for (const away of ["//evil.example/x", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "https://evil.example/", "javascript:alert(1)"]) {
      expect(lessonReturn(away), away).toBe("/");
    }
    // A path a browser folds into two slashes stays on the site.
    expect(lessonReturn("/.//evil.example")).toBe("/evil.example");
    expect(lessonReturn("/a/..//evil.example")).toBe("/evil.example");
  });
});

describe("course sections (D1015)", () => {
  // Intro, then Week 1 (a, b), then Week 2 (c), then an empty Week 3.
  const sections = [
    { id: "w1", position: 1 },
    { id: "w2", position: 4 },
    { id: "w3", position: 6 },
  ];
  const lessons = [
    { id: "intro", position: 0 },
    { id: "a", position: 2 },
    { id: "b", position: 3 },
    { id: "c", position: 5 },
  ];
  const order = () => courseItems(sections, lessons).map((item) => item.id);

  it("puts sections and lessons in one order, a section before a lesson at the same place", () => {
    expect(order()).toEqual(["intro", "w1", "a", "b", "w2", "c", "w3"]);
    // Every lesson at place 0 (as before sections) keeps its own order, under a section at 0.
    expect(courseItems([{ id: "s", position: 0 }], [{ id: "x", position: 0 }, { id: "y", position: 0 }]).map((i) => i.id)).toEqual(["s", "x", "y"]);
  });

  it("groups the lessons under their sections, the lessons before any section first", () => {
    const outline = courseOutline(sections, lessons).map((part) => [part.section?.id ?? null, part.lessons.map((l) => l.id)]);
    expect(outline).toEqual([
      [null, ["intro"]],
      ["w1", ["a", "b"]],
      ["w2", ["c"]],
      ["w3", []],
    ]);
    // No lesson before the first section: no headless part.
    expect(courseOutline([{ id: "s", position: 0 }], [{ id: "x", position: 1 }]).map((p) => p.section?.id)).toEqual(["s"]);
    // No sections: one part with every lesson, as a course was before.
    expect(courseOutline([], lessons)).toEqual([{ section: null, lessons }]);
    expect(Object.fromEntries(lessonSections(sections, lessons))).toEqual({ intro: null, a: "w1", b: "w1", c: "w2" });
  });

  it("moves a lesson one place, past a heading into the next section", () => {
    const items = courseItems(sections, lessons);
    expect(movedOrder(items, "a", -1)).toEqual(["intro", "a", "w1", "b", "w2", "c", "w3"]);
    expect(movedOrder(items, "b", 1)).toEqual(["intro", "w1", "a", "w2", "b", "c", "w3"]);
    expect(movedOrder(items, "intro", -1)).toBeNull();
    expect(movedOrder(items, "missing", 1)).toBeNull();
  });

  it("moves a section with its lessons past another section's, never above the lessons without one", () => {
    const items = courseItems(sections, lessons);
    expect(movedOrder(items, "w2", -1)).toEqual(["intro", "w2", "c", "w1", "a", "b", "w3"]);
    expect(movedOrder(items, "w1", 1)).toEqual(["intro", "w2", "c", "w1", "a", "b", "w3"]);
    expect(movedOrder(items, "w2", 1)).toEqual(["intro", "w1", "a", "b", "w3", "w2", "c"]);
    expect(movedOrder(items, "w1", -1)).toBeNull();
    expect(movedOrder(items, "w3", 1)).toBeNull();
  });

  it("puts a new section before a lesson, or at the end", () => {
    const items = courseItems(sections, lessons);
    expect(orderWithSection(items, "new", "c")).toEqual(["intro", "w1", "a", "b", "w2", "new", "c", "w3"]);
    expect(orderWithSection(items, "new", null)).toEqual([...order(), "new"]);
    expect(orderWithSection(items, "new", "gone")).toEqual([...order(), "new"]);
  });

  it("limits a section's heading and how many a course holds", () => {
    expect(COURSE_LIMITS.sectionTitle).toBe(120);
    expect(COURSE_LIMITS.sections).toBe(50);
  });
});

describe("lessons that open over time (D1016)", () => {
  it("reads a calendar day and counts days on from one, across months and years", () => {
    expect(calendarDay("2026-12-15")).toBe("2026-12-15");
    expect(calendarDay("2026-02-30")).toBeNull();
    expect(calendarDay("2026-12-15T10:00")).toBeNull();
    expect(calendarDay("1999-01-01")).toBeNull();
    expect(calendarDay("")).toBeNull();
    expect(dayAfter("2026-12-15", 7)).toBe("2026-12-22");
    expect(dayAfter("2026-12-28", 7)).toBe("2027-01-04");
    expect(dayAfter("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("keeps an opening in two columns and reads it back, a bad row as open at once", () => {
    expect(openingColumns({ days: 7 })).toEqual({ openDays: 7, openOn: null });
    expect(openingColumns({ on: "2027-01-04" })).toEqual({ openDays: null, openOn: "2027-01-04" });
    expect(openingColumns(null)).toEqual({ openDays: null, openOn: null });
    expect(openingOf({ openDays: 7, openOn: null })).toEqual({ days: 7 });
    expect(openingOf({ openDays: null, openOn: "2027-01-04" })).toEqual({ on: "2027-01-04" });
    expect(openingOf({ openDays: null, openOn: null })).toBeNull();
    expect(openingOf({ openDays: 0, openOn: null })).toBeNull();
    expect(openingOf({ openDays: 366, openOn: "nonsense" })).toBeNull();
  });

  it("reads When it opens from a form; a form without it keeps the lesson's", () => {
    expect(parseOpening(form({}))).toEqual({ ok: true, opening: undefined });
    expect(parseOpening(form({ opens: "now", openDays: "7" }))).toEqual({ ok: true, opening: null });
    expect(parseOpening(form({ opens: "days", openDays: "7" }))).toEqual({ ok: true, opening: { days: 7 } });
    expect(parseOpening(form({ opens: "date", openOn: "2027-01-04" }))).toEqual({ ok: true, opening: { on: "2027-01-04" } });
    const bad: Record<string, string>[] = [{ opens: "days", openDays: "0" }, { opens: "days", openDays: "366" }, { opens: "days", openDays: "1.5" }, { opens: "date", openOn: "2027-13-01" }, { opens: "soon" }];
    for (const fields of bad) {
      expect(parseOpening(form(fields))).toEqual({ ok: false, problem: "opening" });
    }
    const lesson = parseLessonForm(form({ title: "Week two", opens: "days", openDays: "14" }));
    expect(lesson.ok && lesson.input.opening).toEqual({ days: 14 });
    const kept = parseLessonForm(form({ title: "Week two" }));
    expect(kept.ok && "opening" in kept.input).toBe(false);
  });

  it("opens a lesson by the learner's start or by its date; a preview is always open", () => {
    const days = { preview: false, opening: { days: 7 } };
    expect(lessonOpen(days, null, "2026-12-15")).toEqual({ open: false, on: null, days: 7 });
    expect(lessonOpen(days, "2026-12-15", "2026-12-21")).toEqual({ open: false, on: "2026-12-22", days: null });
    expect(lessonOpen(days, "2026-12-15", "2026-12-22")).toEqual({ open: true });
    const dated = { preview: false, opening: { on: "2027-01-04" } };
    expect(lessonOpen(dated, null, "2027-01-03")).toEqual({ open: false, on: "2027-01-04", days: null });
    expect(lessonOpen(dated, null, "2027-01-04")).toEqual({ open: true });
    expect(lessonOpen({ preview: true, opening: { days: 7 } }, null, "2026-12-15")).toEqual({ open: true });
    expect(lessonOpen({ preview: false, opening: null }, null, "2026-12-15")).toEqual({ open: true });
  });

  it("asks for Start only when a lesson counts days from it", () => {
    expect(countsDays([{ preview: false, opening: null }, { preview: false, opening: { on: "2027-01-04" } }])).toBe(false);
    expect(countsDays([{ preview: true, opening: { days: 7 } }])).toBe(false);
    expect(countsDays([{ preview: false, opening: null }, { preview: false, opening: { days: 7 } }])).toBe(true);
    expect(COURSE_LIMITS.openDays).toBe(365);
  });
});
