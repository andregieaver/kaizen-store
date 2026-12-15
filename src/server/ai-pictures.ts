import "server-only";

import type { Sharp } from "sharp";

import { findClaims } from "@/lib/claims";
import { MEDIUM_COPY_WIDTH } from "@/lib/picture-sizes";

import { AiError, generateImage, type AiConnection, type ImageShape } from "./ai";
import { storePicture } from "./media-library";
import { loadSharp } from "./sharp-load";

/**
 * Pictures made by the site's AI (D92), kept as the site's own: the
 * model's picture, whatever its format, shrunk as the browser shrinks
 * uploads (WebP, at most 1600 pixels wide, and a 480-pixel copy), stored in
 * the site's folder and kept in the media library with its alt text, so
 * it is found, described in the other languages and used like any upload.
 */

/** As the browser's uploads (`ImageUploadButton`). */
const WIDTH = 1600;
const THUMBNAIL_WIDTH = 480;

export type MadePicture = { url: string; thumbnailUrl: string; width: number; height: number };

/**
 * How a picture came to be, in the words of IPTC's digital source types: made by a model, or a picture a model changed. Written into the
 * file's XMP so any reader can tell (AI Act Art. 50(2), `docs/ai-act.md`); a picture from elsewhere (a copied website's) gets none.
 */
export type AiSource = "made" | "edited";
/** The same words mark the narrations' ID3 tag (`src/lib/mp3-id3.ts`, D1001). */
export const AI_SOURCE_TYPE: Record<AiSource, string> = {
  made: "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia",
  edited: "http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia",
};

/** The XMP packet that says a picture is AI's (IPTC Photo Metadata, `Iptc4xmpExt:DigitalSourceType`). */
export function aiSourceXmp(source: AiSource): string {
  return (
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/">' +
    `<Iptc4xmpExt:DigitalSourceType>${AI_SOURCE_TYPE[source]}</Iptc4xmpExt:DigitalSourceType>` +
    "</rdf:Description></rdf:RDF></x:xmpmeta>"
  );
}

/**
 * A model's picture as the files the site keeps: the picture, its 480 px thumbnail and, for a picture wider than 800 px, its 800 px
 * copy (bloat review step 0.33; null otherwise). `ai` marks every file as made or changed by AI.
 */
export async function shrinkPicture(
  bytes: Uint8Array,
  ai?: AiSource,
): Promise<{ image: Buffer; thumbnail: Buffer; medium: Buffer | null; width: number; height: number }> {
  const sharp = await loadSharp();
  const source = sharp(bytes, { failOn: "error" }).rotate();
  const marked = (picture: Sharp) => (ai ? picture.withXmp(aiSourceXmp(ai)) : picture);
  const [image, thumbnail] = await Promise.all([
    marked(source.clone().resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 82 })).toBuffer({ resolveWithObject: true }),
    marked(source.clone().resize({ width: THUMBNAIL_WIDTH, withoutEnlargement: true }).webp({ quality: 78 })).toBuffer(),
  ]);
  const medium =
    image.info.width > MEDIUM_COPY_WIDTH
      ? await marked(source.clone().resize({ width: MEDIUM_COPY_WIDTH, withoutEnlargement: true }).webp({ quality: 80 })).toBuffer()
      : null;
  return { image: image.data, thumbnail, medium, width: image.info.width, height: image.info.height };
}

/** A file name from a picture's alt text: `ai-bright-shop-with-plants.webp`. */
export function pictureFileName(alt: string): string {
  const words = alt
    .replace(/[øØ]/g, "o")
    .replace(/[æÆ]/g, "ae")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return `ai-${words || "picture"}.webp`;
}

/**
 * Makes a picture from a description with the site's picture model and
 * keeps it in the owner's library with its alt text. Throws `AiError` when
 * the model cannot; a problem storing it comes back as a problem.
 */
export async function makePicture(
  connection: AiConnection,
  owner: { storeId: string | null; accountId: string },
  request: { prompt: string; alt: string; shape: ImageShape; quality?: "high" },
): Promise<{ ok: true; picture: MadePicture } | { ok: false; problem: string }> {
  const { bytes } = await generateImage(connection, request.prompt, { shape: request.shape, ...(request.quality && { quality: request.quality }) });
  let shrunk: Awaited<ReturnType<typeof shrinkPicture>>;
  try {
    shrunk = await shrinkPicture(bytes, "made");
  } catch {
    throw new AiError("The provider's picture could not be read.");
  }
  // The alt text from the description passes the claims filter (D349); one that makes a claim is left empty for the alt-text run (D89).
  const alt = checkedAlt(request.alt);
  const name = pictureFileName(request.alt);
  const stored = await storePicture(
    owner,
    new File([new Uint8Array(shrunk.image)], name, { type: "image/webp" }),
    new File([new Uint8Array(shrunk.thumbnail)], name.replace(/\.webp$/, "-480.webp"), { type: "image/webp" }),
    {
      fileName: name,
      alt,
      madeBy: "ai_made",
      aiMarked: true,
      medium: shrunk.medium ? new File([new Uint8Array(shrunk.medium)], name.replace(/\.webp$/, "-800.webp"), { type: "image/webp" }) : null,
    },
  );
  if (!stored.ok) return { ok: false, problem: stored.problem };
  return { ok: true, picture: { url: stored.url, thumbnailUrl: stored.thumbnailUrl, width: shrunk.width, height: shrunk.height } };
}

/** A made picture's alt text as kept (D349): its words when they make no claim, else none (the AI's alt-text run writes one from the picture). */
export function checkedAlt(alt: string): string {
  // Its colours are what it looks like, as in D89's alt texts: only the other claims count.
  return findClaims(alt, { colours: false }).length > 0 ? "" : alt;
}

/** A small copy of a test picture as a `data:` address, shown in the admin and not kept. */
export async function testPicture(connection: AiConnection): Promise<{ ok: true; dataUrl: string; ms: number } | { ok: false; message: string }> {
  const sharp = await loadSharp();
  if (!connection.image) return { ok: false, message: "No picture model is set." };
  const started = Date.now();
  try {
    const { bytes } = await generateImage(connection, "A small ceramic coffee cup on a light wooden table, soft daylight, simple product photo.", {
      shape: "square",
    });
    const small = await sharp(bytes).resize({ width: 256 }).webp({ quality: 70 }).toBuffer();
    return { ok: true, dataUrl: `data:image/webp;base64,${small.toString("base64")}`, ms: Date.now() - started };
  } catch (error) {
    return { ok: false, message: error instanceof AiError ? `${error.status ? `${error.status}: ` : ""}${error.message}` : "The picture could not be made." };
  }
}
