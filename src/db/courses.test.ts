import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./testing";

/**
 * Courses (D995, docs/courses.md): the rules the database holds, run against real Postgres (PGlite) with every migration applied. Every row is
 * its store's; a course's and a lesson's address is its own within the store and the course; a published course says when; a lesson's text is
 * a document of a bounded size; a learner's progress is in the lesson's own course and goes with the lesson, the course or the customer; the
 * feature needs nothing.
 */

let db: PGlite;
let shop: string;
let other: string;

type Row = Record<string, unknown>;

async function one<T = Row>(sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query<T>(sql, params);
  return rows[0];
}
const rejects = (sql: string, params: unknown[], pattern: RegExp) => expect(db.query(sql, params)).rejects.toThrow(pattern);
const id = async (sql: string, params: unknown[]) => (await one<{ id: string }>(sql, params)).id;

const course = (storeId: string, slug: string, extra = "") =>
  id(`insert into commerce.courses (store_id, slug, title${extra ? ", status, published_at" : ""}) values ($1, $2, $2${extra ? ", 'published', now()" : ""}) returning id`, [
    storeId,
    slug,
  ]);
const lesson = (storeId: string, courseId: string, slug: string, position = 0) =>
  id("insert into commerce.course_lessons (store_id, course_id, slug, title, position) values ($1, $2, $3, $3, $4) returning id", [storeId, courseId, slug, position]);
const customer = (storeId: string, email: string) => id("insert into commerce.customers (store_id, email) values ($1, $2) returning id", [storeId, email]);

beforeAll(async () => {
  db = await createTestDatabase();
  shop = await id("insert into commerce.stores (slug, name, country) values ('course-shop', 'Course shop', 'NO') returning id", []);
  other = await id("insert into commerce.stores (slug, name, country) values ('course-other', 'Other', 'NO') returning id", []);
});

afterAll(async () => {
  await db.close();
});

describe("courses (D995)", () => {
  it("keeps a course's address its own in the store, in the site's shape, and a published one says when", async () => {
    await course(shop, "baking");
    await rejects("insert into commerce.courses (store_id, slug, title) values ($1, 'baking', 'Again')", [shop], /courses_slug_key/);
    await course(other, "baking");
    await rejects("insert into commerce.courses (store_id, slug, title) values ($1, 'Baking Bread', 'Bread')", [shop], /courses_slug/);
    await rejects("insert into commerce.courses (store_id, slug, title) values ($1, 'bread', ' Bread')", [shop], /courses_title/);
    await rejects("insert into commerce.courses (store_id, slug, title, status) values ($1, 'bread', 'Bread', 'published')", [shop], /courses_published/);
    await rejects("insert into commerce.courses (store_id, slug, title, status, published_at) values ($1, 'bread', 'Bread', 'live', now())", [shop], /courses_status/);
    await rejects("insert into commerce.courses (store_id, slug, title, gate) values ($1, 'bread', 'Bread', '[\"email\"]')", [shop], /courses_gate/);
    const gated = await one<{ gate: unknown }>(
      `insert into commerce.courses (store_id, slug, title, gate) values ($1, 'bread', 'Bread', '{"keys": ["email"]}') returning gate`,
      [shop],
    );
    expect(gated.gate).toEqual({ keys: ["email"] });
  });

  it("keeps a lesson in its course's store, with its own address in the course, a document of a bounded size and sensible minutes", async () => {
    const own = await course(shop, "pastry");
    await lesson(shop, own, "dough");
    await rejects("insert into commerce.course_lessons (store_id, course_id, slug, title) values ($1, $2, 'dough', 'Again')", [shop, own], /course_lessons_slug_key/);
    await rejects("insert into commerce.course_lessons (store_id, course_id, slug, title) values ($1, $2, 'other', 'Other')", [other, own], /course_lessons_course_fk/);
    await rejects("insert into commerce.course_lessons (store_id, course_id, slug, title, body) values ($1, $2, 'list', 'List', '[]')", [shop, own], /course_lessons_body/);
    const huge = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x".repeat(200_001) }] }] });
    await rejects("insert into commerce.course_lessons (store_id, course_id, slug, title, body) values ($1, $2, 'huge', 'Huge', $3)", [shop, own, huge], /course_lessons_body/);
    await rejects("insert into commerce.course_lessons (store_id, course_id, slug, title, minutes) values ($1, $2, 'none', 'None', 0)", [shop, own], /course_lessons_minutes/);
  });

  it("keeps a learner's progress in the lesson's own course, once a lesson, and lets it go with the lesson, the course or the customer", async () => {
    const one_ = await course(shop, "sourdough", "published");
    const two = await course(shop, "focaccia", "published");
    const [first, second] = [await lesson(shop, one_, "starter", 0), await lesson(shop, one_, "proof", 1)];
    const elsewhere = await lesson(shop, two, "oil");
    const learner = await customer(shop, "learner@example.com");
    const progress = "insert into commerce.course_progress (store_id, course_id, lesson_id, customer_id) values ($1, $2, $3, $4)";
    await db.query(progress, [shop, one_, first, learner]);
    await db.query(progress, [shop, one_, second, learner]);
    await rejects(progress, [shop, one_, first, learner], /course_progress_lesson_id_customer_id_pk/);
    await rejects(progress, [shop, one_, elsewhere, learner], /the lesson is not in this course/);
    const stranger = await customer(other, "stranger@example.com");
    await rejects(progress, [shop, two, elsewhere, stranger], /course_progress_customer_fk/);
    const count = async () => Number((await one<{ n: number }>("select count(*)::int as n from commerce.course_progress where customer_id = $1", [learner])).n);
    await db.query("delete from commerce.course_lessons where id = $1", [second]);
    expect(await count()).toBe(1);
    await db.query("delete from commerce.courses where id = $1", [one_]);
    expect(await count()).toBe(0);
    await db.query(progress, [shop, two, elsewhere, learner]);
    await db.query("delete from commerce.customers where id = $1", [learner]);
    expect(await count()).toBe(0);
  });

  it("is a store feature that needs nothing, and a known area of the team's roles", async () => {
    expect(await one("select commerce.feature_needs('courses') as needs")).toEqual({ needs: [] });
    await db.query("update commerce.stores set features = array_append(features, 'courses') where id = $1", [shop]);
    await db.query("insert into commerce.store_roles (store_id, name, permissions) values ($1, 'Teacher', array['courses:read', 'courses:write'])", [shop]);
  });
});

describe("course sections (D1015)", () => {
  it("keeps a section in its course's store with a trimmed heading, and lets it go with the course; its lessons stay when it goes", async () => {
    const own = await course(shop, "sections");
    const first = await lesson(shop, own, "first", 1);
    const section = await id("insert into commerce.course_sections (store_id, course_id, title, position) values ($1, $2, 'Week 1', 0) returning id", [shop, own]);
    await rejects("insert into commerce.course_sections (store_id, course_id, title) values ($1, $2, 'Elsewhere')", [other, own], /course_sections_course_fk/);
    await rejects("insert into commerce.course_sections (store_id, course_id, title) values ($1, $2, ' Week 2')", [shop, own], /course_sections_title/);
    await rejects("insert into commerce.course_sections (store_id, course_id, title) values ($1, $2, '')", [shop, own], /course_sections_title/);
    await rejects("insert into commerce.course_sections (store_id, course_id, title) values ($1, $2, $3)", [shop, own, "x".repeat(121)], /course_sections_title/);
    await db.query("delete from commerce.course_sections where id = $1", [section]);
    expect(await one("select count(*)::int as n from commerce.course_lessons where id = $1", [first])).toEqual({ n: 1 });
    await id("insert into commerce.course_sections (store_id, course_id, title) values ($1, $2, 'Week 1') returning id", [shop, own]);
    await db.query("delete from commerce.courses where id = $1", [own]);
    expect(await one("select count(*)::int as n from commerce.course_sections where course_id = $1", [own])).toEqual({ n: 0 });
  });
});

describe("lessons that open over time (D1016)", () => {
  it("opens a lesson some days after the start or on a date, never both, and within a year", async () => {
    const own = await course(shop, "timed");
    const later = await lesson(shop, own, "week-2");
    await db.query("update commerce.course_lessons set open_days = 7 where id = $1", [later]);
    await db.query("update commerce.course_lessons set open_days = null, open_on = '2027-01-04' where id = $1", [later]);
    await rejects("update commerce.course_lessons set open_days = 7 where id = $1", [later], /course_lessons_opens_once/);
    await rejects("update commerce.course_lessons set open_days = 0, open_on = null where id = $1", [later], /course_lessons_open_days/);
    await rejects("update commerce.course_lessons set open_days = 366, open_on = null where id = $1", [later], /course_lessons_open_days/);
  });

  it("keeps one start a learner and course, in the course's store, with a stop token of the right shape, and lets it go with the course or the customer", async () => {
    const own = await course(shop, "started");
    const learner = await customer(shop, "starter@example.com");
    const elsewhere = await customer(other, "starter@example.com");
    const token = "a".repeat(43);
    const add = (storeId: string, customerId: string, value: string, locale = "nb-NO") =>
      db.query("insert into commerce.course_starts (store_id, course_id, customer_id, token, market_code, locale) values ($1, $2, $3, $4, 'NO', $5)", [storeId, own, customerId, value, locale]);
    await add(shop, learner, token);
    const row = await one<{ emails: boolean; emailed_on: string | null }>("select emails, emailed_on from commerce.course_starts where customer_id = $1", [learner]);
    expect(row).toEqual({ emails: true, emailed_on: null });
    await expect(add(shop, learner, "b".repeat(43))).rejects.toThrow(/course_starts_learner_key/);
    await expect(add(other, elsewhere, "c".repeat(43))).rejects.toThrow(/course_starts_course_fk/);
    const second = await customer(shop, "second@example.com");
    await expect(add(shop, second, token)).rejects.toThrow(/course_starts_token_key/);
    await expect(add(shop, second, "short")).rejects.toThrow(/course_starts_token/);
    await expect(add(shop, second, "d".repeat(43), "x")).rejects.toThrow(/course_starts_locale/);
    await db.query("delete from commerce.customers where id = $1", [learner]);
    expect(await one("select count(*)::int as n from commerce.course_starts where course_id = $1", [own])).toEqual({ n: 0 });
    await add(shop, second, "e".repeat(43));
    await db.query("delete from commerce.courses where id = $1", [own]);
    expect(await one("select count(*)::int as n from commerce.course_starts where customer_id = $1", [second])).toEqual({ n: 0 });
  });
});

describe("a lesson's quiz (D1018)", () => {
  it("keeps a quiz as an object of a bounded size", async () => {
    const own = await course(shop, "quizzed");
    const l = await lesson(shop, own, "first");
    await db.query("update commerce.course_lessons set quiz = $2 where id = $1", [l, JSON.stringify({ questions: [{ text: "Q", choices: ["A", "B"], right: 0 }], mustPass: false, passPercent: 60 })]);
    await rejects("update commerce.course_lessons set quiz = '[]' where id = $1", [l], /course_lessons_quiz/);
    await rejects("update commerce.course_lessons set quiz = $2 where id = $1", [l, JSON.stringify({ questions: "x".repeat(20_001) })], /course_lessons_quiz/);
  });

  it("keeps one result a learner and lesson, in the lesson's store, its counts sane and passed with when, and lets it go with the lesson or the customer", async () => {
    const own = await course(shop, "results");
    const l = await lesson(shop, own, "first");
    const learner = await customer(shop, "quizzer@example.com");
    const elsewhere = await customer(other, "quizzer@example.com");
    const add = (storeId: string, customerId: string, right: number, total: number, passed = false, tries = 1) =>
      db.query(
        `insert into commerce.course_quiz_results (store_id, course_id, lesson_id, customer_id, best_right, total, passed, passed_at, tries)
         values ($1, $2, $3, $4, $5, $6, $7, case when $7 then now() end, $8)`,
        [storeId, own, l, customerId, right, total, passed, tries],
      );
    await add(shop, learner, 3, 5, true);
    expect(await one("select tries, passed from commerce.course_quiz_results where customer_id = $1", [learner])).toEqual({ tries: 1, passed: true });
    await expect(add(shop, learner, 1, 5)).rejects.toThrow(/course_quiz_results_store_id_lesson_id_customer_id_pk/);
    await expect(add(other, elsewhere, 1, 5)).rejects.toThrow(/course_quiz_results_(course|lesson)_fk/);
    const second = await customer(shop, "second-quizzer@example.com");
    await expect(add(shop, second, 6, 5)).rejects.toThrow(/course_quiz_results_counts/);
    await expect(add(shop, second, 0, 0)).rejects.toThrow(/course_quiz_results_counts/);
    await expect(add(shop, second, 1, 5, false, 0)).rejects.toThrow(/course_quiz_results_counts/);
    await expect(
      db.query("insert into commerce.course_quiz_results (store_id, course_id, lesson_id, customer_id, best_right, total, passed) values ($1, $2, $3, $4, 5, 5, true)", [shop, own, l, second]),
    ).rejects.toThrow(/course_quiz_results_passed/);
    await db.query("delete from commerce.customers where id = $1", [learner]);
    expect(await one("select count(*)::int as n from commerce.course_quiz_results where lesson_id = $1", [l])).toEqual({ n: 0 });
    await add(shop, second, 1, 5);
    await db.query("delete from commerce.course_lessons where id = $1", [l]);
    expect(await one("select count(*)::int as n from commerce.course_quiz_results where customer_id = $1", [second])).toEqual({ n: 0 });
  });
});

describe("certificates (D1019)", () => {
  const token = (c: string) => `crt_${c.repeat(22)}`;
  it("gives them by default, keeps one a learner and course in the course's store with a token of the right shape, a tidy name and the course's title, and lets it go with the course or the customer", async () => {
    const own = await course(shop, "certified");
    expect(await one("select certificates from commerce.courses where id = $1", [own])).toEqual({ certificates: true });
    const learner = await customer(shop, "certified@example.com");
    const elsewhere = await customer(other, "certified@example.com");
    const add = (storeId: string, customerId: string, key: string, name: string | null = "Ada Lovelace", title = "Sourdough") =>
      db.query("insert into commerce.course_certificates (store_id, course_id, customer_id, token, name, course_title) values ($1, $2, $3, $4, $5, $6)", [storeId, own, customerId, key, name, title]);
    await add(shop, learner, token("a"));
    expect(await one("select withdrawn_at, renamed_at, issued_at is not null as issued from commerce.course_certificates where customer_id = $1", [learner])).toEqual({
      withdrawn_at: null,
      renamed_at: null,
      issued: true,
    });
    await expect(add(shop, learner, token("b"))).rejects.toThrow(/course_certificates_store_id_course_id_customer_id_pk/);
    await expect(add(other, elsewhere, token("c"))).rejects.toThrow(/course_certificates_course_fk/);
    const second = await customer(shop, "second-certified@example.com");
    await expect(add(shop, second, token("a"))).rejects.toThrow(/course_certificates_token_idx/);
    await expect(add(shop, second, "crt_short")).rejects.toThrow(/course_certificates_token/);
    await expect(add(shop, second, token("d"), " Ada ")).rejects.toThrow(/course_certificates_name/);
    await expect(add(shop, second, token("d"), "x".repeat(121))).rejects.toThrow(/course_certificates_name/);
    await expect(add(shop, second, token("d"), "Ada", "")).rejects.toThrow(/course_certificates_title/);
    await add(shop, second, token("d"), null);
    await db.query("delete from commerce.customers where id = $1", [learner]);
    expect(await one("select count(*)::int as n from commerce.course_certificates where course_id = $1", [own])).toEqual({ n: 1 });
    await db.query("delete from commerce.courses where id = $1", [own]);
    expect(await one("select count(*)::int as n from commerce.course_certificates where customer_id = $1", [second])).toEqual({ n: 0 });
  });
});

describe("lessons read aloud (D1001)", () => {
  const ask = "insert into commerce.course_narrations (store_id, lesson_id, voice) values ($1, $2, $3)";
  it("keeps one narration a lesson, in the lesson's store, with a stock neural voice, a sane pace and a problem only when it failed", async () => {
    const c = await course(shop, "spoken");
    const l = await lesson(shop, c, "first");
    await rejects(ask, [other, l, "nb-NO-PernilleNeural"], /course_narrations_lesson_fk/);
    await rejects(ask, [shop, l, "Pernille"], /course_narrations_voice/);
    await rejects(ask, [shop, l, "nb-NO-Pernille Neural"], /course_narrations_voice/);
    await rejects("insert into commerce.course_narrations (store_id, lesson_id, voice, rate) values ($1, $2, 'nb-NO-FinnNeural', 60)", [shop, l], /course_narrations_rate/);
    await rejects("insert into commerce.course_narrations (store_id, lesson_id, voice, state) values ($1, $2, 'nb-NO-FinnNeural', 'failed')", [shop, l], /course_narrations_failed/);
    await rejects("insert into commerce.course_narrations (store_id, lesson_id, voice, problem) values ($1, $2, 'nb-NO-FinnNeural', 'speech')", [shop, l], /course_narrations_failed/);
    await rejects("insert into commerce.course_narrations (store_id, lesson_id, voice, state, problem) values ($1, $2, 'nb-NO-FinnNeural', 'failed', 'busy')", [shop, l], /course_narrations_problem/);
    await rejects("insert into commerce.course_narrations (store_id, lesson_id, voice, path) values ($1, $2, 'nb-NO-FinnNeural', 'a.mp3')", [shop, l], /course_narrations_file/);
    await db.query(ask, [shop, l, "nb-NO-PernilleNeural"]);
    await rejects(ask, [shop, l, "nb-NO-FinnNeural"], /course_narrations_store_id_lesson_id_pk/);
    const row = await one<{ state: string; rate: number; tries: number }>("select state, rate, tries from commerce.course_narrations where lesson_id = $1", [l]);
    expect(row).toEqual({ state: "waiting", rate: 0, tries: 0 });
  });

  it("goes with its lesson and with its course", async () => {
    const c = await course(shop, "gone");
    const [a, b] = [await lesson(shop, c, "a"), await lesson(shop, c, "b", 1)];
    for (const l of [a, b]) await db.query(ask, [shop, l, "en-GB-SoniaNeural"]);
    await db.query("delete from commerce.course_lessons where id = $1", [a]);
    expect((await one<{ n: number }>("select count(*)::int as n from commerce.course_narrations where lesson_id = any($1)", [[a, b]])).n).toBe(1);
    await db.query("delete from commerce.courses where id = $1", [c]);
    expect((await one<{ n: number }>("select count(*)::int as n from commerce.course_narrations where lesson_id = $1", [b])).n).toBe(0);
  });
});

describe("lessons as slides (D1002)", () => {
  it("keeps the course's switch off until the owner turns it on, a lesson's own slides as a bounded list and the narration's part marks as a short list", async () => {
    const c = await course(shop, "slides");
    expect((await one<{ slides: boolean }>("select slides from commerce.courses where id = $1", [c])).slides).toBe(false);
    const l = await lesson(shop, c, "first");
    const set = "update commerce.course_lessons set slides = $2::jsonb where id = $1";
    await rejects(set, [l, JSON.stringify({ title: "One" })], /course_lessons_slides/);
    await rejects(set, [l, JSON.stringify([{ title: "x".repeat(61_000), points: [] }])], /course_lessons_slides/);
    await db.query(set, [l, JSON.stringify([{ title: "One", points: ["A"] }])]);
    await db.query(set, [l, null]);
    const mark = "insert into commerce.course_narrations (store_id, lesson_id, voice, marks) values ($1, $2, 'nb-NO-FinnNeural', $3::jsonb)";
    await rejects(mark, [shop, l, JSON.stringify({ 0: 0 })], /course_narrations_marks/);
    await rejects(mark, [shop, l, JSON.stringify(Array.from({ length: 101 }, (_, i) => i))], /course_narrations_marks/);
    await db.query(mark, [shop, l, JSON.stringify([0, 1.5, 3.25])]);
  });
});

describe("lessons presented (D1004)", () => {
  const ask = "insert into commerce.course_presenters (store_id, lesson_id, presenter, pose, voice) values ($1, $2, $3, $4, $5)";
  const into = (columns: string, values: string) => `insert into commerce.course_presenters (store_id, lesson_id, presenter, pose, voice, ${columns}) values ($1, $2, 'lisa', 'casual-sitting', 'en-GB-SoniaNeural', ${values})`;

  it("keeps one presenter a lesson, in the lesson's store: a stock presenter and pose, a neural voice, a place on the slides, and a problem only when it failed", async () => {
    const c = await course(shop, "presented");
    const l = await lesson(shop, c, "first");
    await rejects(ask, [other, l, "lisa", "casual-sitting", "en-GB-SoniaNeural"], /course_presenters_lesson_fk/);
    await rejects(ask, [shop, l, "jeff", "business", "en-GB-SoniaNeural"], /course_presenters_presenter/);
    await rejects(ask, [shop, l, "lisa", "Casual Sitting", "en-GB-SoniaNeural"], /course_presenters_presenter/);
    await rejects(ask, [shop, l, "lisa", "casual-sitting", "Sonia"], /course_presenters_voice/);
    await rejects(into("rate", "60"), [shop, l], /course_presenters_rate/);
    await rejects(into("place", "'top'"), [shop, l], /course_presenters_place/);
    await rejects(into("state", "'failed'"), [shop, l], /course_presenters_failed/);
    await rejects(into("state, problem", "'failed', 'busy'"), [shop, l], /course_presenters_problem/);
    await rejects(into("path", "'a.mp4'"), [shop, l], /course_presenters_file/);
    // An Azure job's id is short, and only on a lesson sent.
    await rejects(into("job", "'kf-1'"), [shop, l], /course_presenters_job/);
    await rejects(into("job, sent_at", `'${"x".repeat(65)}', now()`), [shop, l], /course_presenters_job/);
    // What a video is foreseen to take is held to an hour; captions and slide marks are bounded lists.
    await rejects(into("estimate", "4000"), [shop, l], /course_presenters_amounts/);
    await rejects(into("cues", `'{"a": 1}'::jsonb`), [shop, l], /course_presenters_cues/);
    await rejects(into("marks", `'${JSON.stringify(Array.from({ length: 101 }, (_, i) => i))}'::jsonb`), [shop, l], /course_presenters_marks/);
    await db.query(ask, [shop, l, "harry", "business", "nb-NO-FinnNeural"]);
    await rejects(ask, [shop, l, "meg", "formal", "nb-NO-FinnNeural"], /course_presenters_store_id_lesson_id_pk/);
    const row = await one<Row>("select state, rate, tries, place, estimate from commerce.course_presenters where lesson_id = $1", [l]);
    expect(row).toEqual({ state: "waiting", rate: 0, tries: 0, place: "corner", estimate: 0 });
  });

  it("goes with its lesson and with its course, and the work queue's index is the one a run reads", async () => {
    const c = await course(shop, "presented-gone");
    const [a, b] = [await lesson(shop, c, "a"), await lesson(shop, c, "b", 1)];
    for (const l of [a, b]) await db.query(ask, [shop, l, "max", "formal", "en-GB-RyanNeural"]);
    await db.query("delete from commerce.course_lessons where id = $1", [a]);
    expect((await one<{ n: number }>("select count(*)::int as n from commerce.course_presenters where lesson_id = any($1)", [[a, b]])).n).toBe(1);
    await db.query("delete from commerce.courses where id = $1", [c]);
    expect((await one<{ n: number }>("select count(*)::int as n from commerce.course_presenters where lesson_id = $1", [b])).n).toBe(0);
    const index = await one<{ def: string }>("select pg_get_indexdef('commerce.course_presenters_work_idx'::regclass) as def");
    expect(index.def).toMatch(/WHERE \(state = ANY \(ARRAY\['waiting'::text, 'making'::text\]\)\)/);
  });

  it("prices a minute of presenter video, so the usage pages count its cost", async () => {
    const price = await one<Row>("select per_audio_minute::float as minute from commerce.ai_model_prices where provider = 'azure-avatar' and model = 'standard'");
    expect(price).toEqual({ minute: 1.9 });
  });
});
