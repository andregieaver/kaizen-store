import { AdminLink, Card } from "@/components/admin/ui";
import { ShareBar } from "@/components/admin/ui/bars";
import { formatCount } from "@/lib/analytics-core";
import { formatAmount } from "@/lib/analytics-format";
import { countWords, fillWords } from "@/lib/admin-fill";
import type { AnalyticsMessages } from "@/lib/admin-messages/analytics.en";
import type { SiteAnalyticsMessages } from "@/lib/admin-messages/site-analytics.en";
import type { SiteMarketing, SiteSpendRow } from "@/server/analytics-site";

import { DataTable, type Column } from "./data-table";
import type { KpiCardProps } from "./kpi-card";
import { AnalyticsSection } from "./section";
import { SiteFigures } from "./site-overview-view";

/** Spend divided by a count, in minor units; null when there is no spend to divide or nothing to divide it by. */
const per = (spendMinor: number, count: number | null): number | null => (spendMinor === 0 || count === null || count === 0 ? null : spendMinor / count);

/** The answer above the figures: "kr 4 000 on ads brought 16 enquiries: kr 250 each." */
export function siteMarketingLead(site: SiteMarketing, w: SiteAnalyticsMessages["marketing"], money: (minor: number) => string): string {
  const { spendMinor, asked } = site.total;
  if (spendMinor === 0) return w.leadNoSpend;
  const cost = per(spendMinor, asked);
  if (cost === null) return fillWords(w.leadNoAsked, { spend: money(spendMinor) });
  return fillWords(w.lead, { spend: money(spendMinor), asked: countWords(asked ?? 0, w.askedCount, { n: formatCount(asked ?? 0) }), cost: money(cost) });
}

/**
 * A website's Marketing analytics (D1027): what the ads cost against the visitors they brought and how many of those asked, so a website
 * owner sees what an enquiry costs, in total and per channel. Presentational: the page reads `siteMarketing()` and hands it in, with the
 * spend form and the link builder after it. Without visit counting the spend shows and the visitor figures say what is missing.
 */
export function SiteMarketingView({
  base,
  currency,
  locale,
  site,
  words,
  analytics,
  channelName,
}: {
  base: string;
  currency: string;
  locale: string;
  site: SiteMarketing;
  words: SiteAnalyticsMessages["marketing"];
  analytics: AnalyticsMessages;
  channelName: (key: string) => string;
}) {
  const w = words;
  const money = (minor: number) => formatAmount(Math.round(minor), currency, locale);
  const { total, counting } = site;
  const off = { text: analytics.live.countingOff, action: { label: analytics.live.countingLink, href: `${base}/analytics/settings#visits` } };
  const noSpend = { text: w.leadNoSpend, action: { label: w.spend, href: "#spend" } };
  const costOf = (spendMinor: number, count: number | null) => {
    const value = per(spendMinor, count);
    return value === null ? "–" : money(value);
  };
  const cost = (label: string, help: string, count: number | null, extra: Partial<KpiCardProps> = {}): KpiCardProps => {
    if (!counting) return { label, help, value: null, state: "missing", missing: off };
    const value = per(total.spendMinor, count);
    if (total.spendMinor === 0) return { label, help, value: null, state: "missing", missing: noSpend };
    return { label, help, value: value === null ? "–" : money(value), ...extra };
  };
  const cards: KpiCardProps[] = [
    { label: w.spend, help: w.spendHelp, value: money(total.spendMinor) },
    counting ? { label: w.asked, help: w.askedHelp, value: formatCount(total.asked ?? 0) } : { label: w.asked, help: w.askedHelp, value: null, state: "missing", missing: off },
    cost(w.perEnquiry, w.perEnquiryHelp, total.asked, { emphasis: true }),
    // While Deals is on, what a won customer cost (D1033) takes the place of cost per visitor, which the channel table's total row keeps:
    // spend over the deals won from the period's leads, visits counted or not.
    site.deals
      ? total.spendMinor === 0
        ? { label: w.perCustomer, help: w.perCustomerHelp, value: null, state: "missing", missing: noSpend }
        : { label: w.perCustomer, help: w.perCustomerHelp, value: costOf(total.spendMinor, site.deals.won) }
      : cost(w.perVisitor, w.perVisitorHelp, total.visitors),
  ];

  const columns: Column<SiteSpendRow>[] = [
    { key: "channel", label: w.channel, cell: (r) => (r.channel === "" ? w.total : channelName(r.channel)) },
    { key: "spend", label: w.spend, align: "right", cell: (r) => (r.spendMinor === 0 ? "–" : money(r.spendMinor)) },
    ...(counting
      ? ([
          { key: "visitors", label: w.visitors, align: "right", cell: (r) => formatCount(r.visitors ?? 0) },
          { key: "asked", label: w.asked, align: "right", cell: (r) => formatCount(r.asked ?? 0) },
          { key: "perVisitor", label: w.perVisitor, align: "right", cell: (r) => costOf(r.spendMinor, r.visitors) },
          { key: "perEnquiry", label: w.perEnquiry, align: "right", cell: (r) => costOf(r.spendMinor, r.asked) },
        ] satisfies Column<SiteSpendRow>[])
      : []),
  ];
  return (
    <div className="flex flex-col gap-8" data-site-marketing>
      <SiteFigures label={analytics.overview.figuresLabel} cards={cards} />
      {counting && <SiteFunnel visitors={total.visitors ?? 0} asked={total.asked ?? 0} deals={site.deals} words={w} featuresHref={`${base}/settings/features`} />}
      <AnalyticsSection id="site-spend" title={w.tableTitle} description={w.tableDescription} level={3}>
        <DataTable
          caption={w.tableCaption}
          columns={columns}
          rows={site.rows}
          rowKey={(r) => r.channel}
          empty={w.noRows}
          exportable={false}
          exportReason="site.spend"
          footer={
            site.rows.length > 1 ? (
              <tr>
                {columns.map((c) => (
                  <td key={c.key} className={`px-3 py-1.5 ${c.align === "right" ? "text-right tabular-nums" : "text-left"}`}>
                    {c.cell(total)}
                  </td>
                ))}
              </tr>
            ) : undefined
          }
        />
      </AnalyticsSection>
    </div>
  );
}

/**
 * From visit to customer (D1033), Kaizena Flow's sign-up funnel on Plans analytics as a website's: the period's visitors, those who asked,
 * the people the store made a deal of (Leads → Make a deal) and how many of those deals are won, each as a share of the visitors. Without
 * Deals it stops at asking and says where to switch Deals on.
 */
function SiteFunnel({ visitors, asked, deals, words: w, featuresHref }: { visitors: number; asked: number; deals: SiteMarketing["deals"]; words: SiteAnalyticsMessages["marketing"]; featuresHref: string }) {
  const steps: [string, number][] = [
    [w.visitors, visitors],
    [w.asked, asked],
    ...(deals ? ([[w.dealsMade, deals.made], [w.dealsWon, deals.won]] as [string, number][]) : []),
  ];
  return (
    <Card title={w.funnelTitle} description={w.funnelDescription}>
      <div className="flex flex-col gap-3" data-site-funnel>
        {steps.map(([label, n]) => (
          <ShareBar key={label} label={label} figure={formatCount(n)} share={visitors > 0 ? Math.min(1, n / visitors) : 0} signal="positive" />
        ))}
      </div>
      {!deals && (
        <p className="mt-4 text-caption text-muted">
          {w.dealsOff}{" "}
          <AdminLink href={featuresHref} className="underline">
            {w.dealsOffLink}
          </AdminLink>
        </p>
      )}
    </Card>
  );
}
