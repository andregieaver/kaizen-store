import type { Widen } from "./common.en";

/**
 * A website's analytics (D1026), in English: Analytics → Live and Overview for a store without the online shop, where the figures are
 * visitors, enquiries and sign-ups instead of orders. Only the server reads them (`SERVER_AREAS`), on those two pages.
 */
export const siteAnalyticsEn = {
  live: {
    joined: "Joined the list today",
    joinedHelp: "People who joined your email list since midnight.",
    enquiries: "Enquiries today",
    enquiriesHelp: "Messages and quote requests sent through your forms since midnight.",
    pagesTitle: "Where today's visitors landed",
    pagesCaption: "Today's visitors by the page they came in on",
    page: "Page",
    noPages: "No visitors yet today.",
  },
  overview: {
    title: "How your site is doing",
    lead: "{enquiries} and {joined}.",
    leadVisitors: "{visitors} brought {enquiries} and {joined}.",
    count: {
      visitors: { one: "{n} visitor", many: "{n} visitors" },
      enquiries: { one: "{n} enquiry", many: "{n} enquiries" },
      joined: { one: "{n} new on the list", many: "{n} new on the list" },
    },
    visitors: "Visitors",
    visitorsHelp: "People who opened a page, each counted once a day, without cookies.",
    readOn: "{share} opened a second page",
    enquiries: "Enquiries",
    enquiriesHelp: "Messages and quote requests sent through your forms.",
    rate: "Visitors who asked",
    rateHelp: "The share of visitors who sent an enquiry the day they came.",
    joined: "Joined the list",
    joinedHelp: "People who confirmed their sign-up to your email list.",
    chartTitle: "Visitors and enquiries",
    chartLabel: "Visitors and enquiries per {per}",
    per: { day: "day", week: "week", month: "month" },
    channelsTitle: "Where visitors came from",
    channelsDescription: "The channels that brought most visitors, and how many of them asked.",
    channelsCaption: "Visitors and enquiries by channel",
    channel: "Channel",
    asked: "Asked",
    pagesTitle: "Pages that lead to enquiries",
    pagesDescription: "The pages visitors came in on, those whose visitors asked most first.",
    pagesCaption: "Visitors and enquiries by landing page",
    page: "Page",
    noVisits: "No visitors in this period yet.",
    more: "Every visit figure is under Traffic.",
    moreLink: "Open Traffic",
  },
};

export type SiteAnalyticsMessages = Widen<typeof siteAnalyticsEn>;
