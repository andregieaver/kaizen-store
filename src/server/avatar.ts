import "server-only";

import { avatarEnv } from "@/lib/env";
import { PRESENTER_VIDEO } from "@/lib/presenter";

import { SpeechError } from "./speech";

/**
 * Azure AI Speech's batch avatar video (D1004, `docs/courses.md` C3b.3), in the resource's EU region: a lesson's SSML and a stock presenter
 * in, an MP4 of the presenter saying it out, with the words as an embedded caption track. A job is made under an id we choose, asked after
 * until it is done, its file fetched from the address Azure gives, and the job deleted. Only lessons' words are sent, never a person's
 * data; the presenters are Azure's own stock avatars. `fetch` is injected so tests never reach the network.
 */

const API_VERSION = "2024-08-01";
/** The largest video taken: the bucket's limit (50 MB). */
export const AVATAR_MAX_BYTES = 50 * 1024 * 1024;
const TIMEOUT_MS = 30_000;
/** How long Azure keeps a job and its file when we do not delete it: a day. */
const KEEP_HOURS = 24;

/** Whether this server can make presenter videos (a key, in a region that makes them). */
export const avatarOn = (): boolean => {
  try {
    return avatarEnv() !== null;
  } catch {
    return false;
  }
};

export type AvatarJob =
  | { status: "waiting" }
  | { status: "made"; url: string; milliseconds: number | null; characters: number | null; seconds: number | null }
  | { status: "failed"; code: string | null };

type Deps = { fetch?: typeof fetch; timeoutMs?: number };

function settings() {
  let env: ReturnType<typeof avatarEnv>;
  try {
    env = avatarEnv();
  } catch (error) {
    throw new SpeechError(error instanceof Error ? error.message : "The speech settings are wrong.", "refused");
  }
  if (!env) throw new SpeechError("Presenters are not switched on (no AZURE_SPEECH_KEY in a region that makes avatar video).", "off");
  return env;
}

async function call(id: string, init: RequestInit, deps: Deps): Promise<Response> {
  const env = settings();
  if (!/^[A-Za-z0-9._-]{3,64}$/.test(id)) throw new SpeechError("Not an avatar job id.", "refused");
  try {
    return await (deps.fetch ?? fetch)(`${env.base}/avatar/batchsyntheses/${id}?api-version=${API_VERSION}`, {
      ...init,
      headers: { "Ocp-Apim-Subscription-Key": env.key, "User-Agent": "kaizenaflow-presenter", ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(deps.timeoutMs ?? TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    throw new SpeechError(`Azure's avatar service did not answer: ${error instanceof Error ? error.name : "error"}.`, "again");
  }
}

async function refusal(response: Response, what: string): Promise<SpeechError> {
  await response.body?.cancel().catch(() => undefined);
  const again = response.status === 429 || response.status >= 500;
  return new SpeechError(`Azure's avatar service answered ${response.status} to ${what}.`, again ? "again" : "refused", response.status);
}

/** A video asked for: the SSML (with its voice) said by a presenter in a pose, in the square and colour the site shows it in. */
export async function createAvatarJob(id: string, ssml: string, presenter: { character: string; style: string }, deps: Deps = {}): Promise<void> {
  const body = {
    inputKind: "SSML",
    inputs: [{ content: ssml }],
    avatarConfig: {
      talkingAvatarCharacter: presenter.character,
      talkingAvatarStyle: presenter.style,
      customized: false,
      videoFormat: PRESENTER_VIDEO.format,
      videoCodec: PRESENTER_VIDEO.codec,
      subtitleType: "soft_embedded",
      backgroundColor: PRESENTER_VIDEO.background,
      bitrateKbps: PRESENTER_VIDEO.bitrateKbps,
      videoCrop: PRESENTER_VIDEO.crop,
    },
    properties: { timeToLiveInHours: KEEP_HOURS },
  };
  const response = await call(id, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, deps);
  if (!response.ok) throw await refusal(response, "a new video");
  await response.body?.cancel().catch(() => undefined);
}

const numberOr = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null);

/** Where a video is: still being made, made (where to fetch it, how long it is, what it was billed), or failed. */
export async function getAvatarJob(id: string, deps: Deps = {}): Promise<AvatarJob> {
  const response = await call(id, { method: "GET" }, deps);
  if (response.status === 404) {
    await response.body?.cancel().catch(() => undefined);
    return { status: "failed", code: "NotFound" };
  }
  if (!response.ok) throw await refusal(response, "a video's state");
  const job = (await response.json().catch(() => null)) as {
    status?: unknown;
    outputs?: { result?: unknown };
    properties?: { durationInMilliseconds?: unknown; billingDetails?: { neuralCharacters?: unknown; talkingAvatarDurationSeconds?: unknown }; error?: { code?: unknown } };
  } | null;
  const status = typeof job?.status === "string" ? job.status : "";
  if (status === "Succeeded") {
    const url = typeof job?.outputs?.result === "string" ? job.outputs.result : "";
    if (!url.startsWith("https://") && !url.startsWith(`${settings().base}/`)) return { status: "failed", code: "NoResult" };
    const billing = job?.properties?.billingDetails;
    return {
      status: "made",
      url,
      milliseconds: numberOr(job?.properties?.durationInMilliseconds),
      characters: numberOr(billing?.neuralCharacters),
      seconds: numberOr(billing?.talkingAvatarDurationSeconds),
    };
  }
  if (status === "Failed") {
    const code = job?.properties?.error?.code;
    return { status: "failed", code: typeof code === "string" ? code.slice(0, 60) : null };
  }
  return { status: "waiting" };
}

/** A made video's bytes, from the address Azure gave (no key is sent there: it is signed). Refused past `AVATAR_MAX_BYTES`. */
export async function downloadAvatarVideo(url: string, deps: Deps = {}): Promise<Uint8Array> {
  let response: Response;
  try {
    response = await (deps.fetch ?? fetch)(url, { signal: AbortSignal.timeout(deps.timeoutMs ?? 120_000), cache: "no-store" });
  } catch (error) {
    throw new SpeechError(`The video could not be fetched: ${error instanceof Error ? error.name : "error"}.`, "again");
  }
  if (!response.ok) throw await refusal(response, "the video's file");
  const length = Number(response.headers.get("content-length") ?? "0");
  if (length > AVATAR_MAX_BYTES) {
    await response.body?.cancel().catch(() => undefined);
    throw new SpeechError("The video is larger than a lesson's video can be.", "refused", response.status);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0) throw new SpeechError("The video came with no bytes.", "again", response.status);
  if (bytes.length > AVATAR_MAX_BYTES) throw new SpeechError("The video is larger than a lesson's video can be.", "refused", response.status);
  return bytes;
}

/** A job and its file deleted at Azure once the video is ours (or given up on). A failure here only leaves it to expire in a day. */
export async function deleteAvatarJob(id: string, deps: Deps = {}): Promise<boolean> {
  try {
    const response = await call(id, { method: "DELETE" }, deps);
    await response.body?.cancel().catch(() => undefined);
    return response.ok || response.status === 404;
  } catch {
    return false;
  }
}
