import { describe, expect, it } from "vitest";

import {
  accessOfGate,
  COURSE_LIMITS,
  courseMinutes,
  courseSlugOf,
  freeSlug,
  gateOfAccess,
  lessonAfter,
  lessonBefore,
  lessonReturn,
  lessonVideo,
  parseAccessForm,
  parseCourseForm,
  parseLessonForm,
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

  it("reads a stored gate, and a row it cannot read stays shut", () => {
    expect(readGate(null)).toBeNull();
    expect(readGate({ keys: ["members"], plans: ["gold"] })).toEqual({ keys: ["members"], plans: ["gold"] });
    expect(readGate({ keys: [] })).toEqual({ keys: ["email"] });
    expect(readGate("anyone")).toEqual({ keys: ["email"] });
  });

  it("reads who may take a course from the form, plans only for members", () => {
    expect(parseAccessForm(form({ access: "anyone", plan: "gold" }))).toEqual({ ok: true, gate: null });
    expect(parseAccessForm(form({ access: "email", plan: "gold" }))).toEqual({ ok: true, gate: { keys: ["email"] } });
    expect(parseAccessForm(form({ access: "members", plan: ["gold", "gold", "silver"] }))).toEqual({
      ok: true,
      gate: { keys: ["members"], plans: ["gold", "silver"] },
    });
    expect(parseAccessForm(form({ access: "something" }))).toEqual({ ok: true, gate: null });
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
