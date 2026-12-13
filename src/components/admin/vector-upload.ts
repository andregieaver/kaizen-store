import { VECTOR_FILE_MAX_BYTES, type AnimationVector } from "@/lib/animation-model";
import { lottieSafe, lottieSize, VECTOR_STORED_TYPES, vectorFileKind, vectorSize, type VectorExtension } from "@/lib/animation-vector";
import { unpackDotLottie } from "@/lib/dotlottie";
import { uploadToSignedUrl } from "@/lib/supabase/signed-upload";
import { putWithRetry } from "@/lib/upload-retry";

import { RIVE_FALLBACK_WASM, RIVE_WASM } from "../rive-wasm";
import type { StartVideo } from "./video-upload";

/** Starts a Lottie or Rive file's upload (D972). */
type StartVector = (file: { name: string; size: number }) => ReturnType<StartVideo>;

/** The builder's video action starts a Lottie or Rive file's upload too (`vector`): one action, one entry in each page's manifest. */
export const vectorStarter =
  (startVideo: StartVideo): StartVector =>
  (file) =>
    startVideo({ name: file.name, type: "", size: file.size, vector: true });

/** Why a chosen file is not taken, in the builder's words (`ANIMATION_WORDS.vectorRefusals`). */
export type VectorRefusal = "size" | "lottie" | "rive";

const RIVE_SIGNATURE = [0x52, 0x49, 0x56, 0x45];

/** A Rive file's artboard size and state machines, read by Rive's own runtime (from the site, as the page's player loads it). */
async function riveFacts(bytes: ArrayBuffer): Promise<{ width: number; height: number; machines: string[] } | null> {
  const { Rive, RuntimeLoader } = await import("@rive-app/canvas-lite");
  RuntimeLoader.setWasmUrl(RIVE_WASM);
  RuntimeLoader.setWasmFallbackUrl(RIVE_FALLBACK_WASM);
  return new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    const rive: InstanceType<typeof Rive> = new Rive({
      buffer: bytes,
      canvas,
      autoplay: false,
      onLoad: () => {
        const { minX, minY, maxX, maxY } = rive.bounds;
        const machines = rive.stateMachineNames;
        rive.cleanup();
        resolve({ width: maxX - minX, height: maxY - minY, machines });
      },
      onLoadError: () => {
        rive.cleanup();
        resolve(null);
      },
    });
  });
}

/**
 * Reads the Lottie (`.json`, or a `.lottie` unpacked to its JSON) or Rive file the owner chose, uploads it and gives back what the
 * Animation keeps, with a Rive file's state machines for the panel to offer. `problem`: the server's or Storage's words, when it was
 * the upload that failed.
 */
export async function sendVector(
  start: StartVector,
  file: File,
): Promise<{ ok: true; vector: AnimationVector; machines: string[] } | { ok: false; why: VectorRefusal } | { ok: false; problem: string | null }> {
  const kind = vectorFileKind(file.name);
  if (!kind) return { ok: false, why: "lottie" };
  if (!(file.size > 0) || file.size > VECTOR_FILE_MAX_BYTES) return { ok: false, why: "size" };
  let body: Blob;
  let size: { width: number; height: number } | null;
  let machines: string[] = [];
  let extension: VectorExtension;
  if (kind === "rive") {
    const bytes = await file.arrayBuffer();
    const head = new Uint8Array(bytes.slice(0, 4));
    if (!RIVE_SIGNATURE.every((byte, i) => head[i] === byte)) return { ok: false, why: "rive" };
    const facts = await riveFacts(bytes);
    if (!facts) return { ok: false, why: "rive" };
    size = vectorSize(facts.width, facts.height);
    machines = facts.machines;
    body = new Blob([bytes], { type: VECTOR_STORED_TYPES.riv });
    extension = "riv";
  } else {
    let doc: unknown;
    try {
      doc = kind === "dotlottie" ? await unpackDotLottie(await file.arrayBuffer()) : JSON.parse(await file.text());
    } catch {
      doc = null;
    }
    size = lottieSize(doc);
    // Written again without its spacing and without addresses elsewhere (`lottieSafe()`): smaller, and only what was read is sent.
    body = new Blob([JSON.stringify(lottieSafe(doc))], { type: VECTOR_STORED_TYPES.json });
    extension = "json";
  }
  if (!size) return { ok: false, why: kind === "rive" ? "rive" : "lottie" };
  if (body.size > VECTOR_FILE_MAX_BYTES) return { ok: false, why: "size" };
  const name = `${file.name.replace(/\.[a-z0-9]+$/i, "")}.${extension}`;
  const started = await start({ name, size: body.size });
  if (!started.ok) return { ok: false, problem: started.problem };
  const stored = await putWithRetry(
    () => uploadToSignedUrl(started.bucket, started.path, started.token, body, { contentType: VECTOR_STORED_TYPES[extension], cacheControl: "31536000" }),
    (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  );
  if (!stored.ok) return { ok: false, problem: null };
  return { ok: true, vector: { kind: kind === "rive" ? "rive" : "lottie", url: started.url, ...size }, machines };
}

/** A stored Rive file's state machines, for the panel to offer when it opens again; none when the file cannot be read. */
export async function riveMachines(url: string): Promise<string[]> {
  try {
    const answer = await fetch(url);
    if (!answer.ok) return [];
    return (await riveFacts(await answer.arrayBuffer()))?.machines ?? [];
  } catch {
    return [];
  }
}
