import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { privacyEn } from "@/lib/admin-messages/privacy.en";
import { privacyNb } from "@/lib/admin-messages/privacy.nb";
import { RETENTION_SEED } from "@/lib/retention";
import { storeRecord } from "@/lib/store-processing";

import { RequestsView } from "./requests-view";
import { StoreRecordView } from "./store-record-view";
import { BAD, plain } from "./test-fixtures";

const DETAILS = { legalName: "Fjord Fiber AS", organisationNumber: "912 345 678", postalAddress: "Storgata 1\n0155 Oslo", contactEmail: "post@fjord.example", country: "NO" };
const draw = (over: Partial<Parameters<typeof StoreRecordView>[0]> = {}) => {
  const html = renderToString(
    h(StoreRecordView, {
      base: "/admin/fjord",
      storeName: "Fjord Fiber",
      details: DETAILS,
      officer: null,
      rows: storeRecord({ features: ["shop"], recordings: false }, "NO", "2026-12-16", RETENTION_SEED),
      countryName: "Norway",
      agreementHref: "/data-processing-agreement",
      words: privacyEn,
      ...over,
    }),
  );
  const text = plain(html);
  expect(text).not.toMatch(BAD);
  return { html, text };
};

describe("a store's record of processing page (D1034)", () => {
  it("says who is responsible: the store, its officer and Kaizena Flow as processor", () => {
    const { html, text } = draw({ officer: { name: "Kari Nordmann", email: "kari@fjord.example", phone: null, firm: null, staff: true } });
    expect(text).toContain("Fjord Fiber AS");
    expect(text).toContain("912 345 678");
    expect(text).toContain("Kari Nordmann");
    expect(text).toContain("Kaizena Flow, under the data processing agreement");
    expect(html).toContain('href="/data-processing-agreement"');
    expect(text).toContain("The periods are those for Norway.");
    expect(text).not.toContain("Add your company's name and address");
  });

  it("asks for the company's details and names no officer when there are none", () => {
    const { html, text } = draw({ details: { ...DETAILS, legalName: null, country: null }, countryName: null });
    expect(text).toContain("Fjord Fiber");
    expect(text).toContain("Add your company's name and address");
    expect(html).toContain('href="/admin/fjord/settings/company"');
    expect(text).toContain("None named");
    expect(text).toContain("The periods are those for every country.");
  });

  it("lists each purpose with its basis and how long each kind is kept", () => {
    const { html, text } = draw();
    expect(html).toContain('data-purpose="orders"');
    expect(html).not.toContain('data-purpose="sales"');
    expect(text).toContain("Art. 6(1)(b)");
    expect(text).toContain("Orders, invoices and payments (bookkeeping): 5 years from the end of the calendar year");
    expect(text).toContain("Form submissions: 30 days");
    expect(text).toContain("As long as the purpose needs it");
    expect(text).toContain("Print or save as PDF");
  });

  it("reads in Norwegian", () => {
    const { text } = draw({ words: privacyNb, countryName: "Norge" });
    expect(text).toContain("Behandlingsprotokoll");
    expect(text).toContain("Hvem som har ansvaret");
    expect(text).toContain("Tidene er de som gjelder for Norge.");
    expect(text).toContain("Skriv ut eller lagre som PDF");
  });

  it("is a step away from the privacy requests", () => {
    const html = renderToString(h(RequestsView, { base: "/admin/fjord", requests: [], filter: "open", canWrite: false, timeZone: "Europe/Oslo", words: privacyEn, locale: "en-GB" }));
    expect(html).toContain('href="/admin/fjord/privacy/record"');
    expect(plain(html)).toContain("Record of processing");
  });
});
