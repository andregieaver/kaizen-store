import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { aiAudioMarks } from "@/lib/mp3-id3";
import { NARRATION_CHARACTERS_A_MONTH } from "@/lib/narration";

/**
 * Lessons read aloud (D1001, `docs/courses.md` C3b.1) against a real database, Azure and the bucket stood in for: a lesson asked for is read
 * in pieces in its voice, joined, marked as AI's in its ID3 tag, kept and counted as the store's AI usage; asked again unchanged it is not
 * read again; changed, it shows as out of date and the whole course's button asks only for it; Azure busy is tried again, Azure refusing
 * fails the lesson; the month's characters stop the reading; nothing is asked without a key; and deleting the lesson removes its file.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));

const narration = await import("./course-narration");
const courses = await import("./courses");
const { newStore } = await import("./inventory-test-support");

type TestStore = Awaited<ReturnType<typeof newStore>>;

/** The bucket stood in for: what was kept, by path. */
const kept = new Map<string, Uint8Array>();
narration.standInNarrationFiles({
  upload: async (path, bytes) => (kept.set(path, bytes), true),
  remove: async (paths) => (paths.forEach((p) => kept.delete(p)), true),
  signedUrl: async (path) => `https://files.test/${path}?token=t`,
});

/** Azure stood in for: each request's SSML, and an answer of 1,200 bytes (a tenth of a second) unless told otherwise. */
const asked: string[] = [];
let answer: () => Response = () => new Response(new Uint8Array(1200).fill(0xab), { status: 200 });
const speech: typeof fetch = async (_url, init) => {
  asked.push(String(init?.body));
  return answer();
};

let store: TestStore;
let courseId: string;
const lessons: string[] = [];

const text = (words: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: words }] }] });

async function lesson(title: string, words: string): Promise<string> {
  const made = await courses.addLesson(store.storeId, courseId, title);
  if (!made.ok) throw new Error(made.problem);
  await db().execute(sql`update commerce.course_lessons set body = ${JSON.stringify(text(words))}::jsonb where id = ${made.id}::uuid`);
  return made.id;
}

const row = async (lessonId: string) =>
  (
    await db().execute<{ state: string; problem: string | null; path: string | null; tries: number; seconds: number | null; made_voice: string | null }>(
      sql`select state, problem, path, tries, seconds, made_voice from commerce.course_narrations where lesson_id = ${lessonId}::uuid`,
    )
  )[0];

const make = () => narration.makeNarrations({ deadline: Date.now() + 60_000, fetch: speech });

beforeAll(async () => {
  store = await newStore("narration");
  // A run works every store's queue: what another test left waiting (`narrate_course` in `course-tools.int.test.ts`) is not this test's.
  await db().execute(sql`delete from commerce.course_narrations where state = 'waiting' and store_id <> ${store.storeId}::uuid`);
  await db().execute(sql`update commerce.stores set features = array_append(features, 'courses') where id = ${store.storeId}::uuid`);
  const course = await courses.createCourse(store.storeId, store.member.account.id, "Kaffe 101");
  if (!course.ok) throw new Error(course.problem);
  courseId = course.id;
  lessons.push(await lesson("Bønnene", "Arabica & robusta. Lys brenning er fruktig."));
  lessons.push(await lesson("Kverna", "Mal rett før du brygger."));
  lessons.push(await courses.addLesson(store.storeId, courseId, "Uten tekst").then((r) => (r.ok ? r.id : "")));
  vi.stubEnv("AZURE_SPEECH_KEY", "test-key");
  vi.stubEnv("AZURE_SPEECH_REGION", "northeurope");
});

beforeEach(() => {
  asked.length = 0;
  answer = () => new Response(new Uint8Array(1200).fill(0xab), { status: 200 });
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await db().execute(sql`delete from commerce.ai_usage where store_id = ${store.storeId}::uuid`);
  await closeDb();
});

describe("lessons read aloud", () => {
  it("reads a lesson in its voice, marks the file as AI's, keeps it and counts the characters as the store's AI usage", async () => {
    const before = await narration.lessonNarration(store.storeId, lessons[0], "nb-NO");
    expect(before).toMatchObject({ state: null, voice: "nb-NO-PernilleNeural", rate: 0, url: null });
    expect(await narration.askNarration(store.storeId, [lessons[0]], "nb-NO-FinnNeural", -10, store.member.account.id)).toMatchObject({ ok: true, asked: 1 });
    expect(await make()).toEqual({ made: 1, failed: 0, later: 0 });
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('<voice name="nb-NO-FinnNeural"><prosody rate="-10%">Bønnene<break time="500ms"/>Arabica &amp; robusta.');
    const r = await row(lessons[0]);
    expect(r).toMatchObject({ state: "made", problem: null, made_voice: "nb-NO-FinnNeural", seconds: 1 });
    const file = kept.get(r.path!)!;
    expect(r.path).toMatch(new RegExp(`^${store.storeId}/${lessons[0]}/[0-9a-f]{16}\\.mp3$`));
    expect(aiAudioMarks(file).sourceType).toBe("http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia");
    expect(aiAudioMarks(file).xmp).toContain("trainedAlgorithmicMedia");
    expect(await narration.narrationCharactersThisMonth(store.storeId)).toBe("Bønnene\nArabica & robusta. Lys brenning er fruktig.".length);
    const shown = await narration.lessonNarration(store.storeId, lessons[0], "nb-NO");
    expect(shown).toMatchObject({ state: "made", voice: "nb-NO-FinnNeural", rate: -10, stale: false, url: `https://files.test/${r.path}?token=t` });
    expect(await narration.siteNarration(store.storeId, lessons[0])).toEqual({ url: `https://files.test/${r.path}?token=t`, seconds: 1, marks: [0] });
    expect(await narration.siteNarration(store.storeId, lessons[1])).toBeNull();
  });

  it("reads a lesson part by part, its title and then each heading, and keeps the second each part begins at for its slides (D1002)", async () => {
    const parted = await lesson("Bryggingen", "Vann på 94 grader.");
    const body = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Vann på 94 grader." }] },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Presskanne" }] },
        { type: "paragraph", content: [{ type: "text", text: "Fire minutter." }] },
        { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Filter" }] },
        { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Skyll filteret." }] }] }] },
      ],
    };
    await db().execute(sql`update commerce.course_lessons set body = ${JSON.stringify(body)}::jsonb where id = ${parted}::uuid`);
    expect(await narration.askNarration(store.storeId, [parted], "nb-NO-PernilleNeural", 0, null)).toMatchObject({ ok: true, asked: 1 });
    // Each answer is 1,200 bytes, a tenth of a second: the parts begin at 0, 0.1 and 0.2 seconds.
    expect(await make()).toEqual({ made: 1, failed: 0, later: 0 });
    expect(asked.map((ssml) => ssml.match(/rate="\+0%">([^<]+)/)?.[1])).toEqual(["Bryggingen", "Presskanne", "Filter"]);
    expect((await narration.lessonNarration(store.storeId, parted, "nb-NO")).marks).toEqual([0, 0.1, 0.2]);
    expect((await narration.siteNarration(store.storeId, parted))?.marks).toEqual([0, 0.1, 0.2]);
    await courses.deleteLesson(store.storeId, courseId, parted);
  });

  it("does not read a lesson again that has not changed, and asks the course's button only for what needs reading", async () => {
    await narration.askNarration(store.storeId, [lessons[0]], "nb-NO-FinnNeural", -10, null);
    expect(await make()).toEqual({ made: 1, failed: 0, later: 0 });
    expect(asked).toHaveLength(0);
    const course = await narration.courseNarration(store.storeId, courseId, "nb-NO");
    expect(course).toMatchObject({ lessons: 2, made: 1, waiting: 0, stale: 0, voice: "nb-NO-FinnNeural" });
    // The course's button: only the second lesson (the third has no words), in the voice the course was last read in.
    const all = await narration.askCourseNarration(store.storeId, courseId, { locale: "nb-NO", accountId: null });
    expect(all).toMatchObject({ ok: true, asked: 1, voice: "nb-NO-FinnNeural" });
    expect(await make()).toMatchObject({ made: 1 });
    expect((await row(lessons[1])).state).toBe("made");
    expect(await row(lessons[2])).toBeUndefined();
  });

  it("shows a lesson changed since it was read as out of date, and reads it again, the old file removed", async () => {
    const old = (await row(lessons[0])).path!;
    await db().execute(sql`update commerce.course_lessons set body = ${JSON.stringify(text("Bare arabica."))}::jsonb where id = ${lessons[0]}::uuid`);
    expect((await narration.lessonNarration(store.storeId, lessons[0], "nb-NO")).stale).toBe(true);
    expect((await narration.courseNarration(store.storeId, courseId, "nb-NO")).marks[lessons[0]]).toBe("stale");
    // The site plays the old file meanwhile.
    expect(await narration.siteNarration(store.storeId, lessons[0])).not.toBeNull();
    expect(await narration.askCourseNarration(store.storeId, courseId, { locale: "nb-NO", accountId: null })).toMatchObject({ asked: 1 });
    await make();
    const now = (await row(lessons[0])).path!;
    expect(now).not.toBe(old);
    expect(kept.has(old)).toBe(false);
    expect(kept.has(now)).toBe(true);
  });

  it("tries again later when Azure is busy, and fails the lesson after its tries or when Azure refuses", async () => {
    answer = () => new Response("busy", { status: 503 });
    await narration.askNarration(store.storeId, [lessons[1]], "nb-NO-PernilleNeural", 0, null);
    expect(await make()).toEqual({ made: 0, failed: 0, later: 1 });
    expect(await row(lessons[1])).toMatchObject({ state: "waiting", tries: 1 });
    await make();
    expect(await make()).toEqual({ made: 0, failed: 1, later: 0 });
    expect(await row(lessons[1])).toMatchObject({ state: "failed", problem: "speech" });
    // The file made before stays on the site.
    expect(await narration.siteNarration(store.storeId, lessons[1])).not.toBeNull();
    answer = () => new Response("no", { status: 401 });
    await narration.askNarration(store.storeId, [lessons[1]], "nb-NO-PernilleNeural", 10, null);
    expect(await make()).toEqual({ made: 0, failed: 1, later: 0 });
    expect(await row(lessons[1])).toMatchObject({ state: "failed", problem: "speech" });
  });

  it("stops at the month's characters, and asks nothing without a key or for another store's lesson", async () => {
    const other = await newStore("narration-other");
    expect(await narration.askNarration(other.storeId, [lessons[0]], "nb-NO-PernilleNeural", 0, null)).toEqual({ ok: false, problem: "not_found" });
    expect(await narration.askNarration(store.storeId, [lessons[0]], "nb-NO-Nobody", 0, null)).toEqual({ ok: false, problem: "invalid" });
    await db().execute(sql`
      insert into commerce.ai_usage (store_id, source, provider, model, kind, feature, characters)
      values (${store.storeId}::uuid, 'platform', 'azure-speech', 'neural', 'speech', 'course_narration', ${NARRATION_CHARACTERS_A_MONTH})`);
    expect(await narration.askNarration(store.storeId, [lessons[0]], "nb-NO-PernilleNeural", 0, null)).toEqual({ ok: false, problem: "ceiling" });
    vi.stubEnv("AZURE_SPEECH_KEY", "");
    expect(await narration.askNarration(store.storeId, [lessons[0]], "nb-NO-PernilleNeural", 0, null)).toEqual({ ok: false, problem: "off" });
    vi.stubEnv("AZURE_SPEECH_KEY", "test-key");
  });

  it("removes a lesson's file with the lesson, and a course's with the course", async () => {
    const first = (await row(lessons[0])).path!;
    expect(await courses.deleteLesson(store.storeId, courseId, lessons[0])).toEqual({ ok: true });
    expect(kept.has(first)).toBe(false);
    const second = (await row(lessons[1])).path!;
    expect(kept.has(second)).toBe(true);
    expect(await courses.deleteCourse(store.storeId, courseId)).toEqual({ ok: true });
    expect(kept.has(second)).toBe(false);
  });
});
