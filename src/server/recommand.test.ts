import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { recommandAccessPoint, ruleCodes, sendOutcome, statusOutcome } = await import("./recommand");

/**
 * Recommand as Kaizena Flow's access point (D1042), against a stand-in for its API (`https://app.recommand.eu/openapi`, read 17 December
 * 2026): the seller's verified company found by its organisation number, the UBL handed over as it is under our reference, and each answer
 * read as what it means for the document.
 */

const CONFIG = { keyId: "key_test", secret: "secret_test", url: "https://app.recommand.eu" };
const DOC = { xml: "<Invoice/>", document: "invoice" as const, sender: "0192:923609016", receiver: "0192:984851006", reference: "7d5c0e4e-1d5b-4e1f-9a57-9f0f6f2b9a10" };

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };

function standIn(answers: Record<string, { status: number; body?: unknown } | Error>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname;
      calls.push({ url, method: String(init.method), headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(String(init.body)) : undefined });
      const answer = answers[`${init.method} ${path}`];
      if (!answer) return new Response("{}", { status: 404 });
      if (answer instanceof Error) throw answer;
      return new Response(JSON.stringify(answer.body ?? {}), { status: answer.status, headers: { "content-type": "application/json" } });
    }),
  );
  return calls;
}

const company = (over: Record<string, unknown> = {}) => ({ id: "c_1", enterpriseNumber: "923609016", enterpriseNumberScheme: "0192", isVerified: true, ...over });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Recommand's access point (D1042)", () => {
  it("sends for a seller whose company is verified, found once a run by its organisation number", async () => {
    const calls = standIn({ "GET /api/v1/companies": { status: 200, body: { success: true, companies: [company()] } } });
    const ap = recommandAccessPoint(CONFIG);
    expect(await ap.sendsFor!("0192:923609016")).toBe(true);
    expect(await ap.sendsFor!("0192:923609016")).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://app.recommand.eu/api/v1/companies?enterpriseNumber=923609016");
    expect(calls[0].headers.Authorization).toBe(`Basic ${Buffer.from("key_test:secret_test").toString("base64")}`);
  });

  it("does not send for a seller that is not verified, not there, or under another scheme, and cannot tell when its key is refused", async () => {
    standIn({ "GET /api/v1/companies": { status: 200, body: { success: true, companies: [company({ isVerified: false })] } } });
    expect(await recommandAccessPoint(CONFIG).sendsFor!("0192:923609016")).toBe(false);
    standIn({ "GET /api/v1/companies": { status: 200, body: { success: true, companies: [] } } });
    expect(await recommandAccessPoint(CONFIG).sendsFor!("0192:923609016")).toBe(false);
    standIn({ "GET /api/v1/companies": { status: 200, body: { success: true, companies: [company({ enterpriseNumberScheme: "0208" })] } } });
    expect(await recommandAccessPoint(CONFIG).sendsFor!("0192:923609016")).toBe(false);
    standIn({ "GET /api/v1/companies": { status: 401, body: { success: false, errors: {} } } });
    expect(await recommandAccessPoint(CONFIG).sendsFor!("0192:923609016")).toBeNull();
    standIn({ "GET /api/v1/companies": new TypeError("fetch failed") });
    expect(await recommandAccessPoint(CONFIG).sendsFor!("0192:923609016")).toBeNull();
  });

  it("hands over the UBL exactly as made, from the seller's company, under our reference as the idempotency key", async () => {
    const calls = standIn({
      "GET /api/v1/companies": { status: 200, body: { success: true, companies: [company()] } },
      "POST /api/v1/c_1/send": { status: 200, body: { success: true, id: "doc_01", sentOverPeppol: true, deliveryStatus: "pending" } },
    });
    expect(await recommandAccessPoint(CONFIG).send(DOC)).toEqual({ ok: true, messageId: "doc_01" });
    const send = calls[1];
    expect(send).toMatchObject({ method: "POST", url: "https://app.recommand.eu/api/v1/c_1/send" });
    expect(send.headers["Idempotency-Key"]).toBe(DOC.reference);
    expect(send.body).toEqual({
      recipient: "0192:984851006",
      documentType: "xml",
      document: "<Invoice/>",
      doctypeId: "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2::Invoice##urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0::2.1",
      processId: "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0",
    });
  });

  it("refuses for a seller no longer registered, and holds every document when it cannot find out", async () => {
    standIn({ "GET /api/v1/companies": { status: 200, body: { success: true, companies: [] } } });
    expect(await recommandAccessPoint(CONFIG).send(DOC)).toEqual({ ok: false, problem: "seller_not_registered", retry: false });
    standIn({ "GET /api/v1/companies": { status: 503 } });
    expect(await recommandAccessPoint(CONFIG).send(DOC)).toMatchObject({ ok: false, retry: true, hold: true });
  });

  it("reads each answer to a send as what it means for the document", () => {
    const validation = { success: false, errors: { root: ["Document validation failed: [BR-CO-15] Invoice total amount with VAT = …", "[NO-R-002] 'Foretaksregisteret' …"] } };
    expect(sendOutcome({ status: 400, body: validation })).toEqual({ ok: false, problem: "access_point_validation,BR-CO-15,NO-R-002", retry: false });
    expect(sendOutcome({ status: 400, body: { success: false, errors: {}, code: "invalid_idempotency_key" } })).toEqual({ ok: false, problem: "access_point_request", retry: false });
    expect(sendOutcome({ status: 401, body: { success: false, errors: {} } })).toEqual({ ok: false, problem: "access_point_key", retry: true, hold: true });
    expect(sendOutcome({ status: 403, body: { success: false, errors: {}, code: "insufficient_permission" } })).toMatchObject({ hold: true });
    expect(sendOutcome({ status: 409, body: { code: "idempotency_in_progress" } })).toEqual({ ok: false, problem: "access_point_error", retry: true });
    expect(sendOutcome({ status: 409, body: { code: "idempotency_outcome_unknown" } })).toEqual({ ok: false, problem: "outcome_unknown", retry: false });
    const failed = (category: string, outcomeUnknown = false) => ({ status: 422, body: { success: false, errors: {}, deliveryFailure: { channel: "peppol", category }, outcomeUnknown } });
    expect(sendOutcome(failed("recipient_not_found"))).toEqual({ ok: false, problem: "recipient_not_found", retry: false });
    expect(sendOutcome(failed("recipient_rejected"))).toEqual({ ok: false, problem: "receiver_refused", retry: false });
    expect(sendOutcome(failed("transport"))).toEqual({ ok: false, problem: "transport", retry: true });
    expect(sendOutcome(failed("other"))).toEqual({ ok: false, problem: "access_point_error", retry: true });
    // It may have gone: never sent again.
    expect(sendOutcome(failed("transport", true))).toEqual({ ok: false, problem: "outcome_unknown", retry: false });
    expect(sendOutcome({ status: 422, body: { code: "idempotency_conflict" } })).toEqual({ ok: false, problem: "access_point_request", retry: false });
    expect(sendOutcome({ status: 429, body: null })).toMatchObject({ problem: "access_point_busy", hold: true });
    expect(sendOutcome({ status: 503, body: null })).toMatchObject({ problem: "access_point_down", hold: true });
    expect(sendOutcome({ status: 500, body: { success: false, errors: {} } })).toEqual({ ok: false, problem: "access_point_error", retry: true });
    expect(sendOutcome({ status: 0, problem: "timeout" })).toEqual({ ok: false, problem: "timeout", retry: true, hold: true });
    // Taken without an id to follow: not sent again.
    expect(sendOutcome({ status: 200, body: { success: true } })).toEqual({ ok: false, problem: "outcome_unknown", retry: false });
  });

  it("keeps a refusal's rule codes only, never its words, at most five", () => {
    const body = { success: false, errors: { root: ["Kunde AS at Kirkeveien 1 [BR-CO-15] [BR-S-08] [PEPPOL-EN16931-R001] [BR-CO-10] [BR-16] [BR-CO-17]"] } };
    expect(ruleCodes(body)).toEqual(["BR-CO-15", "BR-S-08", "PEPPOL-EN16931-R001", "BR-CO-10", "BR-16"]);
    expect(ruleCodes({ invalidInputDetails: [{ message: "Required", path: "document" }] })).toEqual([]);
    expect(ruleCodes("not json")).toEqual([]);
  });

  it("follows a document to delivered, or to refused with the Peppol delivery's reason", async () => {
    const doc = (deliveryStatus: string | null, failure: unknown = null) => ({
      status: 200,
      body: { success: true, document: { id: "doc_01", direction: "outgoing", deliveryStatus, deliveries: [{ channel: "peppol", status: deliveryStatus ?? "pending", failure }] } },
    });
    expect(statusOutcome(doc("delivered"))).toEqual({ state: "delivered" });
    expect(statusOutcome(doc("pending"))).toEqual({ state: "sent" });
    expect(statusOutcome(doc(null))).toEqual({ state: "sent" });
    expect(statusOutcome(doc("failed", { category: "recipient_rejected", message: "…" }))).toEqual({ state: "refused", problem: "receiver_refused" });
    expect(statusOutcome({ status: 404, body: { success: false, errors: {} } })).toBeNull();
    const calls = standIn({ "GET /api/v1/documents/doc_01": doc("delivered") });
    expect(await recommandAccessPoint(CONFIG).status!("doc_01")).toEqual({ state: "delivered" });
    expect(calls[0].url).toBe("https://app.recommand.eu/api/v1/documents/doc_01");
  });
});
