import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { analyticsEn } from "@/lib/admin-messages/analytics.en";
import { siteAnalyticsEn } from "@/lib/admin-messages/site-analytics.en";
import type { SiteMarketing } from "@/server/analytics-site";

import { SiteMarketingView, siteMarketingLead } from "./site-marketing-view";

/** A website's Marketing (D1027): what an enquiry costs, in total and per channel, as the owner reads it. */

const w = siteAnalyticsEn.marketing;
const html = (site: SiteMarketing) =>
  renderToString(h(SiteMarketingView, { base: "/admin/s", currency: "NOK", locale: "nb-NO", site, words: w, analytics: analyticsEn, channelName: (k) => k }))
    .replace(/<!-- -->/g, "")
    .replace(/&#x27;/g, "'");
const money = (minor: number) => `kr ${minor / 100}`;

const counted: SiteMarketing = {
  counting: true,
  rows: [
    { channel: "paid_social", spendMinor: 20_000, visitors: 0, asked: 0 },
    { channel: "organic_search", spendMinor: 12_000, visitors: 2, asked: 1 },
    { channel: "direct", spendMinor: 0, visitors: 2, asked: 1 },
  ],
  total: { channel: "", spendMinor: 32_000, visitors: 4, asked: 2 },
  deals: null,
};

describe("a website's Marketing (D1027)", () => {
  it("says what the ads cost and what each enquiry came to, or what to do first", () => {
    expect(siteMarketingLead(counted, w, money)).toBe("kr 320 on ads brought 2 enquiries: kr 160 each.");
    expect(siteMarketingLead({ ...counted, total: { ...counted.total, asked: 0 } }, w, money)).toBe("kr 320 on ads, and no visitor has asked yet.");
    expect(siteMarketingLead({ ...counted, total: { ...counted.total, spendMinor: 0 } }, w, money)).toBe(w.leadNoSpend);
  });

  it("puts each channel's cost per visitor and per enquiry in the table, with a total row, and a dash where nothing divides", () => {
    const page = html(counted);
    for (const label of [w.spend, w.asked, w.perEnquiry, w.perVisitor, w.total]) expect(page).toContain(label);
    expect(page).toContain("data-site-marketing");
    expect(page).toContain("–");
  });

  it("without visit counting shows the spend and asks for counting, never a zero cost", () => {
    const page = html({ counting: false, rows: [{ channel: "paid_social", spendMinor: 20_000, visitors: null, asked: null }], total: { channel: "", spendMinor: 20_000, visitors: null, asked: null }, deals: null });
    expect(page).toContain(analyticsEn.live.countingOff);
    expect(page).not.toContain(w.perVisitor + "</th>");
  });
});

describe("from visit to customer (D1033)", () => {
  it("follows the visitors to those who asked, the deals made of them and those won, and says what a won customer cost", () => {
    const page = html({ ...counted, deals: { made: 2, won: 1 } });
    expect(page).toContain(w.funnelTitle);
    expect(page).toContain("data-site-funnel");
    for (const label of [w.visitors, w.asked, w.dealsMade, w.dealsWon, w.perCustomer]) expect(page).toContain(label);
    expect(page).toContain("320");
    expect(page).not.toContain(w.dealsOff);
  });

  it("stops at asking while Deals is off and says where to switch it on; no funnel without visit counting", () => {
    const page = html(counted);
    expect(page).toContain(w.funnelTitle);
    expect(page).not.toContain(w.dealsMade);
    expect(page).not.toContain(w.perCustomer);
    expect(page).toContain(w.dealsOff);
    expect(page).toContain('href="/admin/s/settings/features"');
    expect(html({ ...counted, counting: false, deals: { made: 1, won: 0 } })).not.toContain("data-site-funnel");
  });
});
