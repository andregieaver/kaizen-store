import { readFileSync } from "node:fs";
import { join } from "node:path";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";
import { mp4TextCues, mp4XmpSourceType } from "@/lib/mp4-box";
import { PRESENTER_SECONDS_A_MONTH } from "@/lib/presenter";

/**
 * Lessons presented by a stock AI presenter (D1004, `docs/courses.md` C3b.3) against a real database, Azure's avatar service and the bucket
 * stood in for: a lesson asked for holds its foreseen minutes, is sent once with the presenter, pose, voice and the square the site shows,
 * and asked after until made; the video is fetched, its captions read and laid over the lesson's parts for the slides, marked as AI's in
 * its XMP, kept, counted as the store's AI usage and deleted at Azure. Asked again unchanged it is not made again; changed, the course's
 * button asks only for it; Azure busy is tried again, refusing or failing fails the lesson; the month's minutes and the lesson's length
 * stop the asking; nothing is asked without a key; and deleting the lesson removes its video.
 */

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));

const presenter = await import("./course-presenter");
const courses = await import("./courses");
const { newStore } = await import("./inventory-test-support");

type TestStore = Awaited<ReturnType<typeof newStore>>;

/** A real MP4 with three captions: "Welcome to the lesson on sourdough.", "First, the starter." (from 3 s) and a third (from 5 s). */
const VIDEO = new Uint8Array(readFileSync(join(process.cwd(), "e2e/fixtures/presenter/captions.mp4")));

const kept = new Map<string, Uint8Array>();
presenter.standInPresenterFiles({
  upload: async (path, bytes) => (kept.set(path, bytes), true),
  remove: async (paths) => (paths.forEach((p) => kept.delete(p)), true),
  signedUrl: async (path) => `https://files.test/${path}?token=t`,
});

/** Azure stood in for: each call by method and job, the bodies sent, and what a job's state answers. */
const calls: { method: string; id: string; body?: unknown }[] = [];
let created: () => Response = () => new Response("{}", { status: 201 });
let status: (id: string) => Record<string, unknown> = (id) => ({
  status: "Succeeded",
  outputs: { result: `https://avatar-results.test/${id}.mp4` },
  properties: { durationInMilliseconds: 7800, billingDetails: { neuralCharacters: 120, talkingAvatarDurationSeconds: 8 } },
});
const azure: typeof fetch = async (input, init) => {
  const url = new URL(String(input));
  const method = init?.method ?? "GET";
  if (url.hostname === "avatar-results.test") return new Response(VIDEO, { status: 200, headers: { "content-length": String(VIDEO.length) } });
  const id = url.pathname.split("/").pop()!;
  calls.push({ method, id, body: init?.body ? JSON.parse(String(init.body)) : undefined });
  if (method === "PUT") return created();
  if (method === "DELETE") return new Response(null, { status: 204 });
  return Response.json({ id, ...status(id) });
};

let store: TestStore;
let courseId: string;
const lessons: string[] = [];

const doc = (...content: unknown[]) => ({ type: "doc", content });
const para = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const heading = (text: string) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });

async function lesson(title: string, body: unknown): Promise<string> {
  const made = await courses.addLesson(store.storeId, courseId, title);
  if (!made.ok) throw new Error(made.problem);
  await db().execute(sql`update commerce.course_lessons set body = ${JSON.stringify(body)}::jsonb where id = ${made.id}::uuid`);
  return made.id;
}

const row = async (lessonId: string) =>
  (
    await db().execute<{
      state: string;
      problem: string | null;
      path: string | null;
      job: string | null;
      tries: number;
      seconds: number | null;
      estimate: number;
      made_presenter: string | null;
      place: string;
      marks: number[] | null;
      cues: unknown;
    }>(sql`select state, problem, path, job, tries, seconds, estimate, made_presenter, place, marks, cues from commerce.course_presenters where lesson_id = ${lessonId}::uuid`)
  )[0];

const run = () => presenter.runPresenters({ deadline: Date.now() + 60_000, fetch: azure });
/** The next run asks after the video at once (no twenty seconds' wait). */
const due = () => db().execute(sql`update commerce.course_presenters set checked_at = now() - interval '1 minute' where store_id = ${store.storeId}::uuid and job is not null`);
const choice = { presenter: "harry", pose: "casual" } as const;
const ctx = () => ({ locale: "en-GB", accountId: store.member.account.id });

beforeAll(async () => {
  store = await newStore("presenter");
  // A run works every store's queue: what another test left waiting is not this test's.
  await db().execute(sql`delete from commerce.course_presenters where state in ('waiting', 'making') and store_id <> ${store.storeId}::uuid`);
  await db().execute(sql`update commerce.stores set features = array_append(features, 'courses') where id = ${store.storeId}::uuid`);
  const course = await courses.createCourse(store.storeId, store.member.account.id, "Sourdough");
  if (!course.ok) throw new Error(course.problem);
  courseId = course.id;
  // The first lesson's words are the video's captions: its title, then a part from its heading on.
  lessons.push(await lesson("Welcome to the lesson on sourdough", doc(heading("First, the starter"), para("Feed it flour and water every day — à la française."))));
  lessons.push(await lesson("Shaping", doc(para("Fold the dough over itself."))));
  lessons.push(await courses.addLesson(store.storeId, courseId, "No words").then((r) => (r.ok ? r.id : "")));
  vi.stubEnv("AZURE_SPEECH_KEY", "test-key");
  vi.stubEnv("AZURE_SPEECH_REGION", "northeurope");
});

beforeEach(() => {
  calls.length = 0;
  created = () => new Response("{}", { status: 201 });
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await db().execute(sql`delete from commerce.ai_usage where store_id = ${store.storeId}::uuid`);
  await closeDb();
});

describe("lessons presented", () => {
  it("holds a lesson's minutes, sends it once with the presenter, and makes, marks, keeps and counts its video", async () => {
    const before = await presenter.lessonPresenter(store.storeId, lessons[0], "nb-NO");
    expect(before).toMatchObject({ state: null, presenter: "lisa", pose: "casual-sitting", voice: "nb-NO-PernilleNeural", place: "corner", url: null });
    expect(before.estimate).toBeGreaterThan(0);
    const asked = await presenter.askPresenter(store.storeId, [lessons[0]], choice, ctx());
    expect(asked).toMatchObject({ ok: true, asked: 1, over: 0, tooLong: 0 });
    const held = (await row(lessons[0])).estimate;
    expect(await presenter.presenterSecondsThisMonth(store.storeId)).toEqual({ used: 0, held, left: PRESENTER_SECONDS_A_MONTH - held });

    // Sent: the presenter in their pose, the voice that suits them in the store's language, H.264 with the captions inside.
    status = () => ({ status: "Running" });
    // Sent now: asked after on a later run, not in the same breath.
    expect(await run()).toMatchObject({ sent: 1, made: 0, waiting: 0 });
    const put = calls.find((c) => c.method === "PUT")!;
    expect(put.id).toMatch(new RegExp(`^[0-9a-f]{16}\\.${lessons[0]}\\.[0-9a-z]+$`));
    expect(put.body).toMatchObject({
      inputKind: "SSML",
      avatarConfig: { talkingAvatarCharacter: "harry", talkingAvatarStyle: "casual", customized: false, videoCodec: "h264", subtitleType: "soft_embedded" },
    });
    const ssml = (put.body as { inputs: { content: string }[] }).inputs[0].content;
    expect(ssml).toContain('<voice name="en-GB-RyanNeural"><prosody rate="+0%">Welcome to the lesson on sourdough<break time="500ms"/>First, the starter');
    expect(await row(lessons[0])).toMatchObject({ state: "making", job: put.id });
    expect((await presenter.lessonPresenter(store.storeId, lessons[0], "en-GB")).state).toBe("making");

    // Still being made: asked after, not sent again.
    calls.length = 0;
    await due();
    expect(await run()).toMatchObject({ sent: 0, waiting: 1 });
    expect(calls.map((c) => c.method)).toEqual(["GET"]);

    // Made.
    status = (id) => ({
      status: "Succeeded",
      outputs: { result: `https://avatar-results.test/${id}.mp4` },
      properties: { durationInMilliseconds: 7800, billingDetails: { neuralCharacters: 120, talkingAvatarDurationSeconds: 8 } },
    });
    calls.length = 0;
    await due();
    expect(await run()).toMatchObject({ made: 1, failed: 0, waiting: 0 });
    expect(calls.map((c) => c.method)).toEqual(["GET", "DELETE"]);
    const r = await row(lessons[0]);
    expect(r).toMatchObject({ state: "made", problem: null, job: null, seconds: 8, estimate: 0, made_presenter: "harry", marks: [0, 3] });
    expect(r.path).toMatch(new RegExp(`^${store.storeId}/${lessons[0]}/[0-9a-f]{16}\\.mp4$`));
    const file = kept.get(r.path!)!;
    expect(mp4XmpSourceType(file)).toBe("http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia");
    expect(file.subarray(0, VIDEO.length)).toEqual(VIDEO);
    expect(await presenter.presenterSecondsThisMonth(store.storeId)).toEqual({ used: 8, held: 0, left: PRESENTER_SECONDS_A_MONTH - 8 });
    const shown = await presenter.lessonPresenter(store.storeId, lessons[0], "en-GB");
    expect(shown).toMatchObject({ state: "made", presenter: "harry", pose: "casual", madePresenter: "harry", stale: false, captions: true, url: `https://files.test/${r.path}?token=t` });
    expect(await presenter.sitePresenter(store.storeId, lessons[0])).toEqual({
      url: `https://files.test/${r.path}?token=t`,
      seconds: 8,
      marks: [0, 3],
      cues: mp4TextCues(VIDEO),
      place: "corner",
    });
    expect(await presenter.sitePresenter(store.storeId, lessons[1])).toBeNull();
  });

  it("does not make a lesson again that has not changed, moves it beside the slides without a new video, and asks the course's button only for what needs it", async () => {
    await presenter.askPresenter(store.storeId, [lessons[0]], choice, ctx());
    expect(await run()).toMatchObject({ sent: 0, made: 1 });
    expect(calls).toHaveLength(0);
    expect(await presenter.placePresenter(store.storeId, { courseId }, "beside")).toBe(1);
    expect((await presenter.sitePresenter(store.storeId, lessons[0]))?.place).toBe("beside");
    const course = await presenter.coursePresenter(store.storeId, courseId, "en-GB");
    expect(course).toMatchObject({ lessons: 2, made: 1, waiting: 0, stale: 0, presenter: "harry", pose: "casual", voice: "en-GB-RyanNeural", place: "beside" });
    expect(course.todo).toBeGreaterThan(0);
    // The course's button: only the second lesson (the third has no words), by the presenter the course was last presented by.
    const all = await presenter.askCoursePresenter(store.storeId, courseId, ctx());
    expect(all).toMatchObject({ ok: true, asked: 1, presenter: "harry" });
    expect(await row(lessons[1])).toMatchObject({ state: "waiting", place: "beside" });
    expect(await row(lessons[2])).toBeUndefined();
    await run();
    await due();
    expect(await run()).toMatchObject({ made: 1 });
    // The second lesson's words are not the video's captions: they are kept, but turn no slides.
    expect(await row(lessons[1])).toMatchObject({ state: "made", marks: null });
  });

  it("shows a lesson changed since its video as out of date, and makes it again, the old video removed", async () => {
    const old = (await row(lessons[1])).path!;
    await db().execute(sql`update commerce.course_lessons set body = ${JSON.stringify(doc(para("Fold it twice.")))}::jsonb where id = ${lessons[1]}::uuid`);
    expect((await presenter.lessonPresenter(store.storeId, lessons[1], "en-GB")).stale).toBe(true);
    expect((await presenter.coursePresenter(store.storeId, courseId, "en-GB")).marks[lessons[1]]).toBe("stale");
    expect(await presenter.sitePresenter(store.storeId, lessons[1])).not.toBeNull();
    expect(await presenter.askCoursePresenter(store.storeId, courseId, ctx())).toMatchObject({ asked: 1 });
    await run();
    await due();
    await run();
    const now = (await row(lessons[1])).path!;
    expect(now).not.toBe(old);
    expect(kept.has(old)).toBe(false);
    expect(kept.has(now)).toBe(true);
  });

  it("follows the video it sent right after the owner asks, until it is made", async () => {
    await presenter.askPresenter(store.storeId, [lessons[1]], { presenter: "lori" }, ctx());
    const made = status;
    let asked = 0;
    status = (id) => (asked++ === 0 ? { status: "Running" } : made(id));
    const pauses: number[] = [];
    const pause = async (ms: number) => {
      pauses.push(ms);
      await due();
    };
    // Sent, then asked after twenty seconds later (still being made), and again (made): one run, as right after the owner's button.
    expect(await presenter.runPresenters({ deadline: Date.now() + 120_000, wait: true, fetch: azure, pause })).toMatchObject({ sent: 1, made: 1, waiting: 0 });
    expect(pauses).toEqual([20_000, 20_000]);
    expect(calls.map((c) => c.method)).toEqual(["PUT", "GET", "GET", "DELETE"]);
    expect(await row(lessons[1])).toMatchObject({ state: "made", made_presenter: "lori" });
    status = made;
    // With nothing sent or being made, a waiting run ends at once.
    expect(await presenter.runPresenters({ deadline: Date.now() + 120_000, wait: true, fetch: azure, pause })).toMatchObject({ sent: 0, made: 0 });
    expect(pauses).toHaveLength(2);
  });

  it("tries again later when Azure is busy, and fails the lesson after its tries, when Azure refuses, or when its video fails", async () => {
    created = () => new Response("busy", { status: 503 });
    await presenter.askPresenter(store.storeId, [lessons[1]], { presenter: "meg" }, ctx());
    expect(await run()).toMatchObject({ sent: 0, later: 1 });
    expect(await row(lessons[1])).toMatchObject({ state: "waiting", tries: 1 });
    await run();
    expect(await run()).toMatchObject({ failed: 1 });
    expect(await row(lessons[1])).toMatchObject({ state: "failed", problem: "avatar" });
    // The video made before stays on the site.
    expect(await presenter.sitePresenter(store.storeId, lessons[1])).not.toBeNull();

    created = () => new Response("no", { status: 400 });
    await presenter.askPresenter(store.storeId, [lessons[1]], { presenter: "meg" }, ctx());
    expect(await run()).toMatchObject({ failed: 1 });

    created = () => new Response("{}", { status: 201 });
    status = () => ({ status: "Failed", properties: { error: { code: "InvalidSsml", message: "Bad SSML" } } });
    await presenter.askPresenter(store.storeId, [lessons[1]], { presenter: "meg" }, ctx());
    expect(await run()).toMatchObject({ sent: 1 });
    await due();
    expect(await run()).toMatchObject({ failed: 1 });
    expect(await row(lessons[1])).toMatchObject({ state: "failed", problem: "avatar", job: null });
    expect(calls.at(-1)?.method).toBe("DELETE");
  });

  it("stops at a lesson's ten minutes and the month's twenty, and asks nothing without a key or for another store's lesson", async () => {
    const long = await lesson("Everything", doc(para("word ".repeat(2000))));
    expect(await presenter.askPresenter(store.storeId, [long], choice, ctx())).toEqual({ ok: false, problem: "too_long" });
    const other = await newStore("presenter-other");
    expect(await presenter.askPresenter(other.storeId, [lessons[0]], choice, ctx())).toEqual({ ok: false, problem: "not_found" });
    expect(await presenter.askPresenter(store.storeId, [lessons[0]], { presenter: "jeff" }, ctx())).toEqual({ ok: false, problem: "invalid" });
    expect(await presenter.askPresenter(store.storeId, [lessons[2]], choice, ctx())).toEqual({ ok: false, problem: "no_text" });
    await db().execute(sql`
      insert into commerce.ai_usage (store_id, source, provider, model, kind, feature, audio_seconds)
      values (${store.storeId}::uuid, 'platform', 'azure-avatar', 'standard', 'speech', 'course_presenter', ${PRESENTER_SECONDS_A_MONTH - 5})`);
    expect(await presenter.askPresenter(store.storeId, [lessons[0]], { presenter: "lori" }, ctx())).toEqual({ ok: false, problem: "ceiling", left: expect.any(Number) });
    vi.stubEnv("AZURE_SPEECH_REGION", "norwayeast");
    expect(await presenter.askPresenter(store.storeId, [lessons[0]], choice, ctx())).toEqual({ ok: false, problem: "off" });
    vi.stubEnv("AZURE_SPEECH_REGION", "northeurope");
    vi.stubEnv("AZURE_SPEECH_KEY", "");
    expect(await presenter.askPresenter(store.storeId, [lessons[0]], choice, ctx())).toEqual({ ok: false, problem: "off" });
    vi.stubEnv("AZURE_SPEECH_KEY", "test-key");
    await courses.deleteLesson(store.storeId, courseId, long);
  });

  it("removes a lesson's video with the lesson, and a course's with the course", async () => {
    const first = (await row(lessons[0])).path!;
    expect(kept.has(first)).toBe(true);
    expect(await courses.deleteLesson(store.storeId, courseId, lessons[0])).toEqual({ ok: true });
    expect(kept.has(first)).toBe(false);
    const second = (await row(lessons[1])).path!;
    expect(kept.has(second)).toBe(true);
    expect(await courses.deleteCourse(store.storeId, courseId)).toEqual({ ok: true });
    expect(kept.has(second)).toBe(false);
  });
});
