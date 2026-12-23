import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import { blocksOf } from "@/lib/content-lock";
import { showroomLightUrl } from "@/lib/env";
import type { ShowroomBlock } from "@/lib/page-content";
import { LIGHTS } from "@/lib/showroom/photo-look";

import { jobReport } from "./cache-events";
import type { GridPlace } from "./content-grid";
import { log } from "./log";
import { livePage } from "./page-text-edit";
import { LIGHT_BUCKET, roomLight, type RoomLight } from "./showroom-light";
import { showroomHome, showroomHung } from "./showroom-works";
import { textList } from "./sql-arrays";
import { getOpenStore, storeSlugOf } from "./stores";
import { secretBucket } from "./supabase-admin";
import { col, typedRow, typedRows } from "./typed-rows";

/**
 * Has the light of photoreal showrooms worked out (D1080, `docs/showroom.md`). Saving such a room from inside it asks at once
 * (`lightPageNow()`); the every-minute job (`runShowroomLights()`) sees to the rest: pages published any other way, rooms whose works have
 * changed since, the lights being worked out, and those nobody uses any more. A visitor never sets anything off: a room whose light is not
 * there yet has the ordinary look.
 *
 * The tracer (`services/light`, on Modal in the EU) is told shapes and colours only, never a name, a picture or a store, and where to put
 * its files: addresses signed here, each good for one file. So neither side holds a key of the other's.
 */

/** The files of a light, as the tracer writes them: `started.json` first, `done.json` last. */
const FILES = ["started.json", "room.json", ...LIGHTS.flatMap((name) => [`${name}.webp`, `${name}-low.webp`]), "done.json", "failed.json"];
/** A light takes about three minutes; one that has said nothing for this long is asked for again. */
const TRACE_MINUTES = 20;
const TRIES = 3;
/** A light that failed is tried afresh when its room is still there this much later. */
const AFRESH_HOURS = 6;
/** The most lights begun in a day, for one store and for all together: each costs some cents, and what a fault could spend has an end. */
const STORE_A_DAY = 25;
const ALL_A_DAY = 100;
/** Works come, go and change size: each photoreal page is hung again this often, to see whether its room is still the one its light is for. */
const AGAIN_MINUTES = 10;
/** A light no room has had for this long goes, with its files; until then an owner who goes back to it has it at once. */
const KEEP_DAYS = 30;
/** A page has one room a market at most, as good as always the same in all of them. */
const ROOMS_A_PAGE = 6;

const files = (key: string) => FILES.map((name) => `${key}/${name}`);

/** The rooms of one photoreal showroom of a page: one, and another for each market that hangs it otherwise. */
async function lightsOf(block: ShowroomBlock, page: string, store: string | null): Promise<RoomLight[]> {
  const slug = store ? await storeSlugOf(store) : null;
  const markets = slug ? ((await getOpenStore(slug))?.markets ?? []).map((market) => market.slug) : [undefined];
  const found = new Map<string, RoomLight>();
  for (const market of markets) {
    if (found.size >= ROOMS_A_PAGE) break;
    const own: GridPlace = { pageId: page, owner: store, market };
    const home = await showroomHome(block, own);
    const hung = await showroomHung(block, home ? { pageId: page, owner: null, lang: home.lang } : own);
    const light = hung && roomLight(block, hung.works);
    if (light) found.set(light.key, light);
  }
  return [...found.values()];
}

/** Asks for a room's light, or notes that it is still in use; one that failed long enough ago is tried afresh. */
async function ask(light: RoomLight, page: string, store: string | null): Promise<void> {
  const afresh = sql`(l.status = 'failed' and l.asked_at < now() - make_interval(hours => ${AFRESH_HOURS}))`;
  await db().execute(sql`
    insert into commerce.showroom_lights as l (key, store_id, page_id, job)
    values (${light.key}, ${store}::uuid, ${page}::uuid, ${JSON.stringify(light.job)}::jsonb)
    on conflict (key) do update set
      store_id = excluded.store_id, page_id = excluded.page_id, used_at = now(),
      status = case when ${afresh} then 'wanted' else l.status end,
      job = case when ${afresh} then excluded.job else l.job end,
      tries = case when ${afresh} then 0 else l.tries end,
      asked_at = case when ${afresh} then now() else l.asked_at end
  `);
}

/** Asks for the light of every photoreal showroom on a page as its visitors see it, and lets go of those the page has no more. */
export async function lightPage(page: string): Promise<string[]> {
  const { store, published } = await livePage(page);
  const keys: string[] = [];
  for (const block of published?.rows.flatMap((one) => blocksOf(one, "showroom")) ?? []) {
    if (!block.look?.photo) continue;
    for (const light of await lightsOf(block, page, store)) {
      await ask(light, page, store);
      keys.push(light.key);
    }
  }
  await db().execute(sql`update commerce.showroom_lights set page_id = null where page_id = ${page}::uuid and not (key = any(${textList(keys)}))`);
  return keys;
}

const CLAIMED = z.object({ key: col.text, tries: col.int, job: z.record(z.string(), z.unknown()) });

/** The room that has waited longest, marked as being worked out; null when none waits, or the day's have been begun. */
const claim = () => {
  const today = sql`from commerce.showroom_lights a where a.started_at > now() - interval '1 day'`;
  return typedRow(
    CLAIMED,
    sql`
      update commerce.showroom_lights set status = 'tracing', started_at = now(), tries = tries + 1, problem = null
       where key = (
         select l.key from commerce.showroom_lights l
          where l.status = 'wanted' and l.job is not null
            and (select count(*) ${today}) < ${ALL_A_DAY}
            and (select count(*) ${today} and (a.store_id = l.store_id or (a.store_id is null and l.store_id is null))) < ${STORE_A_DAY}
          order by l.asked_at limit 1 for update skip locked)
      returning key, tries, job
    `,
  );
};

/** Tells the tracer of the rooms that wait, a few at a time and no more a day than what it may cost allows. */
export async function startLights(most = 4): Promise<number> {
  const url = showroomLightUrl();
  const bucket = secretBucket(LIGHT_BUCKET);
  if (!url || !bucket) return 0;
  // One by one, so each is counted before the next is chosen: the day's limits hold to the room.
  const claimed: z.infer<typeof CLAIMED>[] = [];
  while (claimed.length < most) {
    const next = await claim();
    if (!next) break;
    claimed.push(next);
  }
  await Promise.all(
    claimed.map(async ({ key, tries, job }) => {
      try {
        // What an earlier try left behind is in the way: an address is good for a file that is not there yet.
        if (tries > 1) await bucket.remove(files(key));
        const signed = await Promise.all(files(key).map((path) => bucket.createSignedUploadUrl(path)));
        const to = Object.fromEntries(
          signed.map(({ data, error }, i) => {
            if (!data) throw error ?? new Error("No address was signed.");
            return [FILES[i], data.signedUrl];
          }),
        );
        const answer = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...job, to }),
          signal: AbortSignal.timeout(50_000),
        });
        if (!answer.ok) throw new Error(`The light tracer answered ${answer.status}.`);
      } catch (error) {
        log("error", "showroom_light.start_failed", { key, tries }, error);
        await missed(key, "The room could not be handed to the tracer.");
      }
    }),
  );
  return claimed.length;
}

/** A try that came to nothing: asked for again, up to `TRIES`. */
async function missed(key: string, problem: string): Promise<void> {
  await db().execute(sql`
    update commerce.showroom_lights set status = case when tries >= ${TRIES} then 'failed' else 'wanted' end, problem = ${problem}
     where key = ${key} and status = 'tracing'
  `);
}

const TOLD = z.object({ seconds: z.record(z.string(), z.number()) });
/** What a failed try says of itself: the sort of error it was, by name. */
const WHY = z.object({ problem: z.string().regex(/^\w{1,60}$/) });

/** Why the tracer gave a room up: its file goes when the room is tried again, so it is read before. */
async function whyFailed(bucket: NonNullable<ReturnType<typeof secretBucket>>, key: string): Promise<string | null> {
  try {
    const { data: file } = await bucket.download(`${key}/failed.json`);
    const told = WHY.safeParse(file && JSON.parse(await file.text()));
    return told.success ? told.data.problem : null;
  } catch {
    return null;
  }
}

/** Looks after the lights being worked out: each is done once its last file is there. */
async function followLights(): Promise<number> {
  const bucket = secretBucket(LIGHT_BUCKET);
  if (!bucket) return 0;
  const tracing = await typedRows(
    z.object({ key: col.text, late: col.bool }),
    sql`
      select key, started_at < now() - make_interval(mins => ${TRACE_MINUTES}) as late
        from commerce.showroom_lights where status = 'tracing' order by asked_at limit 40
    `,
  );
  const ends = await Promise.all(
    tracing.map(async ({ key, late }) => {
      const { data, error } = await bucket.list(key, { limit: FILES.length });
      if (error) throw error;
      const there = new Set(data.map((file) => file.name));
      if (there.has("done.json")) {
        const { data: file } = await bucket.download(`${key}/done.json`);
        const told = TOLD.safeParse(file && JSON.parse(await file.text()));
        const seconds = told.success ? Math.round(Object.values(told.data.seconds).reduce((sum, one) => sum + one, 0)) : null;
        await db().execute(sql`
          update commerce.showroom_lights set status = 'done', done_at = now(), seconds = ${seconds}, job = null, problem = null
           where key = ${key} and status = 'tracing'
        `);
        return true;
      }
      const failed = there.has("failed.json");
      if (failed || late) {
        const why = failed ? await whyFailed(bucket, key) : null;
        log("error", "showroom_light.trace_failed", { key, late, why });
        await missed(key, failed ? `The tracer could not work the room out${why ? ` (${why})` : ""}.` : "The tracer did not answer in time.");
      }
      return false;
    }),
  );
  return ends.filter(Boolean).length;
}

/**
 * The pages to hang again: those published in the last minutes with a photoreal showroom on them, those whose lights were last asked
 * about some time ago, and once an hour every page with one, whatever it was that kept it from being asked for.
 */
async function pagesToSee(): Promise<string[]> {
  const rows = await typedRows(
    z.object({ id: col.uuid }),
    sql`
      select id from commerce.pages
       where jsonb_path_exists(published, '$.**.photo ? (@ == true)')
         and (updated_at > now() - interval '3 minutes' or extract(minute from now()) = 7)
      union
      (select page_id from commerce.showroom_lights where page_id is not null
        group by page_id having max(used_at) < now() - make_interval(mins => ${AGAIN_MINUTES}) order by max(used_at) limit 10)
    `,
  );
  return rows.map((row) => row.id);
}

/** Lights no room has had for long go, with their files. */
async function dropLights(): Promise<number> {
  const bucket = secretBucket(LIGHT_BUCKET);
  if (!bucket) return 0;
  const old = await typedRows(
    z.object({ key: col.text }),
    sql`
      select key from commerce.showroom_lights
       where status <> 'tracing' and used_at < now() - make_interval(days => ${KEEP_DAYS}) order by used_at limit 20
    `,
  );
  if (old.length === 0) return 0;
  const { error } = await bucket.remove(old.flatMap(({ key }) => files(key)));
  if (error) throw error;
  await db().execute(sql`delete from commerce.showroom_lights where key = any(${textList(old.map(({ key }) => key))})`);
  return old.length;
}

/** The every-minute job's part. With nothing to do it costs a few short reads; without a tracer, none. */
export async function runShowroomLights(): Promise<{ done: number; pages: number; started: number; dropped: number }> {
  const result = { done: 0, pages: 0, started: 0, dropped: 0 };
  if (!showroomLightUrl()) return result;
  const report = jobReport();
  try {
    result.done = await followLights();
  } catch (error) {
    report(error, "follow");
  }
  try {
    for (const page of await pagesToSee()) {
      // Each by itself: a page whose room cannot be read does not keep the next one waiting.
      try {
        await lightPage(page);
        result.pages += 1;
      } catch (error) {
        report(error, "page");
      }
    }
  } catch (error) {
    report(error, "pages");
  }
  try {
    result.started = await startLights();
    result.dropped = await dropLights();
  } catch (error) {
    report(error, "start");
  }
  return result;
}

/** A photoreal room was just saved by someone standing in it: its light is asked for now, not at the next minute. */
export async function lightPageNow(page: string): Promise<void> {
  if (!showroomLightUrl()) return;
  try {
    await lightPage(page);
    await startLights();
  } catch (error) {
    // The every-minute job asks again.
    log("warn", "showroom_light.ask_failed", { page }, error);
  }
}
