import "server-only";

import { createHash } from "node:crypto";

import { cacheLife, cacheTag } from "next/cache";

import { publicEnv, showroomLightUrl } from "@/lib/env";
import { drawingSize, imageSize, shownTurned } from "@/lib/image-size";
import type { ShowroomBlock } from "@/lib/page-content";
import { absoluteUrl } from "@/lib/seo";
import { hungSize, isDrawing, photoWaits, roomChoices, roomHanging, type ShowroomWork } from "@/lib/showroom";
import { lightJob, type LightJob } from "@/lib/showroom/light-job";
import { siteUrl } from "@/lib/site";

import { catalogTag } from "./catalog";
import { safeFetch } from "./replicate-fetch";

/**
 * Which light a photoreal showroom's room has (D1080, `docs/showroom.md`): its key, worked out from what the room hangs, so the page a
 * visitor sees and the job that has the light worked out (`showroom-light-jobs.ts`) name the same one without asking each other. The room
 * itself finds out whether that light is there yet.
 */

export const LIGHT_BUCKET = "showroom-light";
/** Part of every key: raised when the tracer (`services/light`) makes another light of the same room, so every room is worked out again. */
const TRACER = 1;

export type RoomLight = { key: string; job: LightJob };

/**
 * The light of a showroom hung with these works. Null where it has the ordinary look, where the photoreal one cannot draw its room yet
 * (`photoWaits()`), and where a picture's shape is not known: how large that work hangs is then found out only in the browser. A work for
 * business buyers alone is left out, as it is from the room everyone else enters.
 */
export function roomLight(block: Pick<ShowroomBlock, "look" | "hang" | "sideCm">, all: readonly Pick<ShowroomWork, "id" | "size" | "aspect" | "bare" | "only">[]): RoomLight | null {
  if (!block.look?.photo) return null;
  const works = all.filter((work) => work.only !== "for-business");
  if (works.length === 0 || photoWaits(block.look, works.length) !== null || works.some((work) => work.aspect === null)) return null;
  const job = lightJob(
    works.map((work) => ({ ...hungSize(work.size, work.aspect, block.sideCm), bare: work.bare })),
    {
      ...roomChoices(block.look, works.length),
      ...roomHanging(
        block.hang,
        works.map((work) => work.id),
      ),
    },
  );
  return job && { key: createHash("sha256").update(JSON.stringify([TRACER, job])).digest("hex").slice(0, 32), job };
}

/** Where a light's files lie, for the browser to look; null on a server without a tracer, whose rooms keep the ordinary look. */
export function lightAddress(light: RoomLight | null): string | null {
  return light && showroomLightUrl() ? `${publicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${LIGHT_BUCKET}/${light.key}` : null;
}

/** A picture says how large it is in its first bytes; a photograph with much written about it, a little further in. */
const START_BYTES = 262_144;
/** A server that sends the whole file whatever part is asked for. */
const WHOLE_BYTES = 12_000_000;

/** The shapes (width over height) of a store's pictures by their address, read from the files themselves; one that cannot be read is left out. */
async function pictureShapes(storeId: string, urls: readonly string[]): Promise<Record<string, number>> {
  "use cache";
  cacheTag(catalogTag(storeId));
  const shapes = await Promise.all(
    urls.map(async (url) => {
      const file = await safeFetch(absoluteUrl(url, siteUrl()), {
        maxBytes: WHOLE_BYTES,
        timeoutMs: 8000,
        accept: "image/*",
        headers: { Range: `bytes=0-${START_BYTES - 1}` },
      });
      if (!file.ok) return null;
      const size = isDrawing(url) ? drawingSize(new TextDecoder().decode(file.bytes)) : imageSize(file.bytes);
      return size && (shownTurned(file.bytes) ? size.height / size.width : size.width / size.height);
    }),
  );
  // A file never changes under its address; one that did not answer is asked again within the hour.
  if (shapes.includes(null)) cacheLife("hours");
  else cacheLife("days");
  return Object.fromEntries(urls.flatMap((url, i) => (shapes[i] ? [[url, shapes[i]]] : [])));
}

/**
 * The works with their pictures' shapes, those the library does not know read from the files: a photoreal room is worked out before any
 * browser has seen them.
 */
export async function shapedWorks(storeId: string, works: readonly ShowroomWork[]): Promise<ShowroomWork[]> {
  const unknown = [...new Set(works.flatMap((work) => (work.aspect === null ? [work.pictures[0].url] : [])))].sort();
  if (unknown.length === 0) return [...works];
  const shapes = await pictureShapes(storeId, unknown);
  return works.map((work) => (work.aspect === null ? { ...work, aspect: shapes[work.pictures[0].url] ?? null } : work));
}
