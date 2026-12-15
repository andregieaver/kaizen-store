import "server-only";

import { speechEnv } from "@/lib/env";
import { NARRATION_FORMAT } from "@/lib/narration";

/**
 * Azure AI Speech's text to speech (D1001, `docs/courses.md` C3b.1), through its REST endpoint in the resource's EU region: SSML in, MP3
 * out. Only lessons' words are sent, never a person's data. The key is the platform's (`AZURE_SPEECH_KEY`); a store pays nothing extra,
 * within its monthly characters (`NARRATION_CHARACTERS_A_MONTH`). `fetch` is injected so tests never reach the network.
 */

/** Why a piece was not read: `off` (no key on this server), `again` (busy or down: try later), `refused` (the key or the request). */
export class SpeechError extends Error {
  constructor(
    message: string,
    readonly kind: "off" | "again" | "refused",
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = "SpeechError";
  }
}

/** Whether this server can read lessons aloud (a key is set). */
export const speechOn = (): boolean => {
  try {
    return speechEnv() !== null;
  } catch {
    return false;
  }
};

/** The largest answer taken for one piece: ten minutes at 96 kbit/s, and room. */
const MAX_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 60_000;

/** One piece of SSML read aloud, as MP3 bytes. */
export async function speakSsml(ssml: string, deps: { fetch?: typeof fetch; timeoutMs?: number } = {}): Promise<Uint8Array> {
  let env: ReturnType<typeof speechEnv>;
  try {
    env = speechEnv();
  } catch (error) {
    throw new SpeechError(error instanceof Error ? error.message : "The speech settings are wrong.", "refused");
  }
  if (!env) throw new SpeechError("Reading aloud is not switched on (no AZURE_SPEECH_KEY).", "off");
  const doFetch = deps.fetch ?? fetch;
  let response: Response;
  try {
    response = await doFetch(env.url, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": env.key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": NARRATION_FORMAT,
        "User-Agent": "kaizenaflow-narration",
      },
      body: ssml,
      signal: AbortSignal.timeout(deps.timeoutMs ?? TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    throw new SpeechError(`Azure Speech did not answer: ${error instanceof Error ? error.name : "error"}.`, "again");
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    const again = response.status === 429 || response.status >= 500;
    throw new SpeechError(`Azure Speech answered ${response.status}.`, again ? "again" : "refused", response.status);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0) throw new SpeechError("Azure Speech answered with no audio.", "again", response.status);
  if (bytes.length > MAX_BYTES) throw new SpeechError("Azure Speech answered with more audio than a piece can hold.", "refused", response.status);
  return bytes;
}
