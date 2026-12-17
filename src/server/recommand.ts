import "server-only";

import { z } from "zod";

import { DOCUMENT_TYPES } from "@/lib/peppol";

import type { AccessPoint, AccessPointDocument, AccessPointSent, AccessPointStatus } from "./access-point";
import { log } from "./log";

/**
 * Recommand, Kaizena Flow's Peppol access point (D1042, `docs/peppol-access-points.md`; its API as published at
 * `https://app.recommand.eu/openapi`, read 17 December 2026). One team holds a company for each seller it sends for, each verified against
 * the national register by a person with signing rights; Kaizena Flow's own (Human Web) is the first. The adapter:
 * - finds the seller's company by its organisation number (`GET /api/v1/companies`) and sends only for a verified one (`sendsFor`);
 * - hands it the document's UBL exactly as made (`POST /api/v1/{companyId}/send`, `documentType` `xml`), which Recommand validates against
 *   the Peppol rules before sending, with our reference as the `Idempotency-Key`, so a retry is never a second invoice;
 * - asks what became of it (`GET /api/v1/documents/{id}`): delivered once the buyer's access point acknowledged it, refused when it failed.
 * Answers are read for their codes and categories only: a refusal's own text can quote the document, so it is never kept or logged.
 */

/** One call's limit. A send hands the document to the network before it answers; a send cut off is repeated under the same key. */
const CALL_MS = 25_000;
/** The process every Peppol BIS Billing 3.0 invoice and credit note is sent in. */
const BILLING_PROCESS = "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0";
/** What a refusal names: the rules of EN 16931, Peppol and EHF (`BR-CO-15`, `PEPPOL-EN16931-R001`, `NO-R-002`), at most five. */
const RULE = /\b(?:BR|PEPPOL|NO|UBL|SBDH)(?:-[A-Z0-9]+)+\b/g;
const MAX_RULES = 5;

type Config = { keyId: string; secret: string; url: string };
/** An answer, or no answer: `problem` says why (status 0). */
type Answer = { status: number; body: unknown; problem?: undefined } | { status: 0; body?: undefined; problem: "network" | "timeout" };

const companiesAnswer = z.object({
  companies: z.array(
    z.object({
      id: z.string(),
      enterpriseNumber: z.string().nullish(),
      enterpriseNumberScheme: z.string().nullish(),
      isVerified: z.boolean(),
    }),
  ),
});
const sentAnswer = z.object({ id: z.string().min(1) });
const failure = z.object({ category: z.string().nullish() }).nullish();
const documentAnswer = z.object({
  document: z.object({
    deliveryStatus: z.enum(["pending", "delivered", "failed"]).nullish(),
    deliveries: z.array(z.object({ channel: z.string().nullish(), status: z.string().nullish(), failure })).nullish(),
  }),
});
const errorAnswer = z.object({
  code: z.string().nullish(),
  errors: z.record(z.string(), z.array(z.string())).nullish(),
  invalidInputDetails: z.array(z.object({ message: z.string() })).nullish(),
  deliveryFailure: z.object({ category: z.string().nullish() }).nullish(),
  outcomeUnknown: z.boolean().nullish(),
});

/** A Peppol delivery's failure, Recommand's category in our problem words (`SCREENS_WORDS.einvoiceState.problems`). */
const CATEGORY_PROBLEM: Readonly<Record<string, string>> = {
  recipient_not_found: "recipient_not_found",
  document_not_supported: "document_not_supported",
  validation: "access_point_validation",
  recipient_rejected: "receiver_refused",
  duplicate: "duplicate",
  transport: "transport",
};
/** Categories where the same document may get through later. */
const PASSING = new Set(["transport", "other"]);

/** The rule codes a refusal names, never its text. */
export function ruleCodes(body: unknown): string[] {
  const parsed = errorAnswer.safeParse(body);
  if (!parsed.success) return [];
  const texts = [...Object.values(parsed.data.errors ?? {}).flat(), ...(parsed.data.invalidInputDetails ?? []).map((d) => d.message)];
  const codes = new Set<string>();
  for (const text of texts) for (const code of text.match(RULE) ?? []) if (/\d/.test(code)) codes.add(code);
  return [...codes].slice(0, MAX_RULES);
}

/** What a send's answer means for the document (`AccessPointSent`). */
export function sendOutcome(answer: Answer): AccessPointSent {
  if (answer.problem) return { ok: false, problem: answer.problem, retry: true, hold: true };
  if (answer.status >= 200 && answer.status < 300) {
    const sent = sentAnswer.safeParse(answer.body);
    // Taken, but with no id to follow: it must not be sent again, and staff see that it is not known whether it arrived.
    return sent.success ? { ok: true, messageId: sent.data.id } : { ok: false, problem: "outcome_unknown", retry: false };
  }
  const error = errorAnswer.safeParse(answer.body);
  const code = error.success ? (error.data.code ?? null) : null;
  switch (answer.status) {
    case 400:
      // Our request, not the document: a fault of ours that a retry would repeat.
      if (code === "invalid_idempotency_key") return { ok: false, problem: "access_point_request", retry: false };
      return { ok: false, problem: ["access_point_validation", ...ruleCodes(answer.body)].join(","), retry: false };
    case 401:
      return { ok: false, problem: "access_point_key", retry: true, hold: true };
    case 403:
      return { ok: false, problem: "access_point_permission", retry: true, hold: true };
    case 409:
      // Still running under this key: asked again later. Ended without an answer: it may have gone, so it is never sent again.
      return code === "idempotency_in_progress" ? { ok: false, problem: "access_point_error", retry: true } : { ok: false, problem: "outcome_unknown", retry: false };
    case 422: {
      if (code === "idempotency_conflict") return { ok: false, problem: "access_point_request", retry: false };
      if (error.success && error.data.outcomeUnknown) return { ok: false, problem: "outcome_unknown", retry: false };
      const category = (error.success ? error.data.deliveryFailure?.category : null) ?? "other";
      return { ok: false, problem: CATEGORY_PROBLEM[category] ?? "access_point_error", retry: PASSING.has(category) };
    }
    case 429:
      return { ok: false, problem: "access_point_busy", retry: true, hold: true };
    case 502:
    case 503:
    case 504:
      return { ok: false, problem: "access_point_down", retry: true, hold: true };
    default:
      // 404 (the company went since it was found), 500 (nothing went out): the document is tried again.
      return { ok: false, problem: "access_point_error", retry: true };
  }
}

/** What a stored document's delivery says (`AccessPointStatus`), or null when the answer says nothing. */
export function statusOutcome(answer: Answer): AccessPointStatus | null {
  if (answer.status !== 200) return null;
  const parsed = documentAnswer.safeParse(answer.body);
  if (!parsed.success) return null;
  const { deliveryStatus, deliveries } = parsed.data.document;
  if (deliveryStatus === "delivered") return { state: "delivered" };
  if (deliveryStatus === "failed") {
    const peppol = (deliveries ?? []).find((d) => d.channel === "peppol") ?? (deliveries ?? [])[0];
    const category = peppol?.failure?.category ?? "other";
    return { state: "refused", problem: CATEGORY_PROBLEM[category] ?? "access_point_error" };
  }
  return { state: "sent" };
}

/** A participant (`0192:923609016`) as its scheme and number. */
function partsOf(participant: string): { scheme: string; number: string } | null {
  const m = /^(\d{4}):([A-Za-z0-9]+)$/.exec(participant);
  return m ? { scheme: m[1], number: m[2] } : null;
}

async function call(config: Config, method: "GET" | "POST", path: string, init: { body?: unknown; key?: string } = {}): Promise<Answer> {
  const headers: Record<string, string> = {
    Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.secret}`).toString("base64")}`,
    Accept: "application/json",
  };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.key) headers["Idempotency-Key"] = init.key;
  try {
    const response = await fetch(`${config.url}${path}`, {
      method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(CALL_MS),
      cache: "no-store",
    });
    const body: unknown = await response.json().catch(() => null);
    return { status: response.status, body };
  } catch (error) {
    return { status: 0, problem: error instanceof Error && error.name === "TimeoutError" ? "timeout" : "network" };
  }
}

/** The access point for one run: the companies it learned are that run's. */
export function recommandAccessPoint(config: Config): AccessPoint {
  // The verified company of each seller asked about (its id), null for none, by participant.
  const companies = new Map<string, Promise<string | null | undefined>>();

  /** The seller's verified company: its id, null for none, undefined when Recommand could not tell. */
  const companyOf = (sender: string): Promise<string | null | undefined> => {
    const known = companies.get(sender);
    if (known) return known;
    const found = (async () => {
      const parts = partsOf(sender);
      if (!parts) return null;
      const answer = await call(config, "GET", `/api/v1/companies?enterpriseNumber=${encodeURIComponent(parts.number)}`);
      if (answer.status !== 200) {
        log(answer.status === 401 || answer.status === 403 ? "error" : "warn", "einvoice.recommand_companies_failed", { status: answer.status });
        return undefined;
      }
      const parsed = companiesAnswer.safeParse(answer.body);
      if (!parsed.success) return undefined;
      const company = parsed.data.companies.find(
        (c) => c.isVerified && c.enterpriseNumber === parts.number && (!c.enterpriseNumberScheme || c.enterpriseNumberScheme === parts.scheme),
      );
      return company?.id ?? null;
    })();
    companies.set(sender, found);
    return found;
  };

  return {
    name: "recommand",
    async sendsFor(sender) {
      const company = await companyOf(sender);
      return company === undefined ? null : company !== null;
    },
    async send(doc: AccessPointDocument) {
      const company = await companyOf(doc.sender);
      if (company === undefined) return { ok: false, problem: "access_point_error", retry: true, hold: true };
      if (company === null) return { ok: false, problem: "seller_not_registered", retry: false };
      const answer = await call(config, "POST", `/api/v1/${encodeURIComponent(company)}/send`, {
        key: doc.reference,
        body: { recipient: doc.receiver, documentType: "xml", document: doc.xml, doctypeId: DOCUMENT_TYPES[doc.document], processId: BILLING_PROCESS },
      });
      const outcome = sendOutcome(answer);
      if (!outcome.ok) log(outcome.hold ? "error" : "warn", "einvoice.recommand_not_taken", { status: answer.status, problem: outcome.problem.split(",")[0] });
      return outcome;
    },
    async status(messageId) {
      const answer = await call(config, "GET", `/api/v1/documents/${encodeURIComponent(messageId)}`);
      return statusOutcome(answer) ?? { state: "sent" };
    },
  };
}
