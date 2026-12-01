import "server-only";

import type { z } from "zod";

import { entityTypesAnswer, fetchBody, fetchDataAnswer, FETCH_BATCH, INRIVER_HOST_PATTERN, INRIVER_PATHS, queryAnswer, queryOfType, type InriverEntity, type InriverEntityType } from "@/lib/inriver";

import { log } from "./log";

/**
 * Kaizena Flow's only way to inRiver (D925, `docs/pim-inriver.md` 10): one of inRiver's API hosts (`INRIVER_HOST_PATTERN`, checked
 * again here), a path that is a constant of the code (`INRIVER_PATHS`), the key in `X-inRiver-APIKey`, a timeout, no redirect and no
 * cache. An answer is the zod-checked JSON or an `InriverFailure`, never a thrown error; an answer that is not what was expected is logged
 * by its keys only, never its values. It only reads. Only `src/server/inriver*.ts` import it.
 */

export type InriverDeps = { fetch?: typeof fetch };
export type InriverCredential = { host: string; key: string };

export type FailureClass = "auth" | "rate_limit" | "transient" | "drift";
/** A failure's stable key (`http_401`, `timeout`) is what is kept as the connection's `problem`, and what the page puts in words. */
export type InriverFailure = { class: FailureClass; key: string; status: number | null };
export type InriverResult<T> = { ok: true; value: T } | { ok: false; failure: InriverFailure };

const TIMEOUT_MS = 15_000;

export function classify(status: number): InriverFailure {
  if (status === 401 || status === 403) return { class: "auth", key: `http_${status}`, status };
  if (status === 429) return { class: "rate_limit", key: "http_429", status };
  if (status >= 500) return { class: "transient", key: "http_5xx", status };
  return { class: "drift", key: status === 404 ? "http_404" : "http_4xx", status };
}

const failure = (cls: FailureClass, key: string): InriverResult<never> => ({ ok: false, failure: { class: cls, key, status: null } });

/** The top-level keys of an answer, to log what came back without what it said. */
const shapeOf = (json: unknown): string => (Array.isArray(json) ? `array(${json.length})` : json && typeof json === "object" ? Object.keys(json).slice(0, 10).join(",") : typeof json);

async function call<T>(cred: InriverCredential, path: (typeof INRIVER_PATHS)[keyof typeof INRIVER_PATHS], schema: z.ZodType<T>, body: unknown, deps: InriverDeps): Promise<InriverResult<T>> {
  if (!INRIVER_HOST_PATTERN.test(cred.host)) return failure("drift", "host");
  const doFetch = deps.fetch ?? fetch;
  let response: Response;
  try {
    response = await doFetch(`https://${cred.host}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "X-inRiver-APIKey": cred.key, Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    return failure("transient", error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network");
  }
  if (response.status >= 300 && response.status < 400) return failure("drift", "redirect");
  if (!response.ok) return { ok: false, failure: classify(response.status) };
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    log("warn", "inriver.answer_not_json", { path, status: response.status });
    return failure("drift", "unreadable");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    log("warn", "inriver.answer_unexpected", { path, shape: shapeOf(json) });
    return failure("drift", "unreadable");
  }
  return { ok: true, value: parsed.data };
}

/** The entity types with their fields and outbound link types. */
export const entityTypes = (cred: InriverCredential, deps: InriverDeps = {}): Promise<InriverResult<InriverEntityType[]>> =>
  call(cred, INRIVER_PATHS.entityTypes, entityTypesAnswer, undefined, deps);

/** Every entity id of a type. */
export async function idsOfType(cred: InriverCredential, entityTypeId: string, deps: InriverDeps = {}): Promise<InriverResult<number[]>> {
  const answer = await call(cred, INRIVER_PATHS.query, queryAnswer, queryOfType(entityTypeId), deps);
  return answer.ok ? { ok: true, value: answer.value.entityIds } : answer;
}

/** Entities' summaries and field values, in batches, with their outbound links of the named types. */
export async function fetchEntities(cred: InriverCredential, ids: readonly number[], linkTypeIds: readonly string[] = [], deps: InriverDeps = {}): Promise<InriverResult<InriverEntity[]>> {
  const out: InriverEntity[] = [];
  for (let i = 0; i < ids.length; i += FETCH_BATCH) {
    const answer = await call(cred, INRIVER_PATHS.fetchData, fetchDataAnswer, fetchBody(ids.slice(i, i + FETCH_BATCH), linkTypeIds), deps);
    if (!answer.ok) return answer;
    out.push(...answer.value);
  }
  return { ok: true, value: out };
}
