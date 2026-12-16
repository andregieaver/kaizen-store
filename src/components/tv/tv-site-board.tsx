import type { SiteFeedEvent, SiteFigures, TvLang } from "@/lib/tv-board";
import { countTv, type TvWords } from "@/lib/tv-words";

import { BoardStage, FeedLine, FeedPanel, Flow, ListPanel, RacePanel, StageBoxes, TickerRun, TitledPanel, type BoardProps, type BoxStage } from "./tv-board";
import { dateText, formatCount } from "./tv-format";

/**
 * A website's TV board (D1023): the board of a store without a shop, on the same 1920 × 1080 stage and in the same five looks as a shop's
 * (D1014), drawn from `SiteFigures` alone and in counts, never money. The top row is visitors, the flow today's way from a visit to a lead,
 * the middle panel the store's deals, courses or landing pages, the race today's visitors by channel. Never a person or a deal's title.
 */

export function SiteBoard({ figures, theme, lang, words: w, now, fresh, party, banner }: BoardProps<SiteFigures>) {
  const s = w.site;
  const count = (n: number) => formatCount(n, lang);
  const steps = figures.steps;
  const top = figures.race[0];
  // The top row counts visitors: a `PeriodCard`'s `minor` is a count here, and there is no goal and nothing unconverted.
  const day = {
    today: figures.today,
    timeZone: figures.timeZone,
    currency: "EUR",
    week: figures.week,
    month: figures.month,
    year: figures.year,
    unconverted: 0,
    dayGoalMinor: null,
    day: { minor: figures.day.visitors ?? 0, lastWeekMinor: figures.counting ? figures.day.lastWeek : 0, hours: figures.day.hours },
  };
  const sales = { label: s.visitorsToday, count: figures.counting ? countTv(s.asked, steps.asked, { n: count(steps.asked) }) : s.notCounted, unconverted: "" };
  const facts: [string, string][] = [
    [s.visitorsToday, figures.day.visitors === null ? "–" : count(figures.day.visitors)],
    [w.week, count(figures.week.minor)],
    [w.month, count(figures.month.minor)],
    [w.year, count(figures.year.minor)],
    [s.steps.asked, count(steps.asked)],
    [w.list, `${count(figures.list.subscribers)} ${w.subscribers}`],
    ...(top ? ([[s.race, channelName(top.channel, top.campaign, w)]] as [string, string][]) : []),
  ];
  return (
    <BoardStage
      theme={theme}
      className="tv-site"
      figures={day}
      count
      head={{ name: figures.storeName, headline: dateText(now, figures.timeZone, lang), hot: false }}
      sales={sales}
      now={now}
      lang={lang}
      words={w}
      party={party}
      banner={banner}
    >
      <section className="tv-middle">
        <Flow
          title={s.flow}
          headline={figures.visitorsNow !== null ? countTv(w.platform.onSiteNow, figures.visitorsNow, { n: count(figures.visitorsNow) }) : w.countingOff}
          steps={[
            { n: steps.visitors, label: s.steps.visitors },
            { n: steps.readOn, label: s.steps.readOn },
            { n: steps.joined, label: s.steps.joined },
            { n: steps.asked, label: s.steps.asked },
            { n: steps.last, label: s.steps[figures.last], hot: true },
          ]}
          off={w.countingOff}
          rates={false}
          lang={lang}
        />
        <WorkPanel figures={figures} words={w} lang={lang} />
        <FeedPanel title={w.feed} quiet={s.feedQuiet}>
          {figures.feed.slice(0, 6).map((event) => {
            const line = feedLine(event, w);
            return <FeedLine key={event.id} kind={event.kind} title={line.title} sub={line.sub} at={event.at} fresh={fresh.has(event.id)} now={now} lang={lang} />;
          })}
        </FeedPanel>
      </section>

      <section className="tv-bottom">
        <ListPanel list={figures.list} today={figures.today} words={w} lang={lang} />
        <RacePanel
          title={s.race}
          quiet={figures.counting ? s.raceQuiet : w.countingOff}
          rows={figures.race.map((row) => ({
            key: row.key,
            // A campaign is named beside its channel; a channel without one is named once.
            kind: row.campaign ? (w.platform.channels[row.channel] ?? w.platform.channels.other) : "",
            name: channelName(row.channel, row.campaign, w),
            value: row.visitors,
            valueText: count(row.visitors),
            sub: row.enquiries > 0 ? countTv(s.enquiries, row.enquiries, { n: count(row.enquiries) }) : "",
          }))}
        />
      </section>

      <TickerRun facts={facts} />
    </BoardStage>
  );
}

/** A channel as the race and the ticker name it: its campaign when it had one. */
function channelName(channel: string, campaign: string, w: TvWords): string {
  return campaign || (w.platform.channels[channel] ?? w.platform.channels.other);
}

/** The middle panel, by what the store does: its deals, its courses, or where today's visitors landed. */
function WorkPanel({ figures, words: w, lang }: { figures: SiteFigures; words: TvWords; lang: TvLang }) {
  const s = w.site;
  const work = figures.work;
  if (work.kind === "pages") {
    return (
      <RacePanel
        title={s.pages}
        quiet={figures.counting ? s.pagesQuiet : w.countingOff}
        rows={work.pages.map((page) => ({ key: page.path, kind: "", name: page.path, value: page.visitors, valueText: formatCount(page.visitors, lang), sub: "" }))}
      />
    );
  }
  const stages: BoxStage[] =
    work.kind === "deals"
      ? [
          { key: "open", n: work.open, label: s.dealStages.open },
          { key: "today", n: work.wonToday, label: s.dealStages.wonToday, done: true },
          { key: "month", n: work.wonMonth, label: s.dealStages.wonMonth, done: true },
          { key: "lost", n: work.lostMonth, label: s.dealStages.lostMonth },
        ]
      : [
          { key: "today", n: work.startedToday, label: s.courseStages.startedToday },
          { key: "month", n: work.startedMonth, label: s.courseStages.startedMonth },
          { key: "certToday", n: work.certificatesToday, label: s.courseStages.certificatesToday, done: true },
          { key: "certMonth", n: work.certificatesMonth, label: s.courseStages.certificatesMonth, done: true },
        ];
  return (
    <TitledPanel title={work.kind === "deals" ? s.deals : s.courses}>
      <StageBoxes stages={stages} lang={lang} />
    </TitledPanel>
  );
}

/** What a line of a website's feed says. An enquiry is its kind and page, a won deal only that it was won; never a person. */
function feedLine(event: SiteFeedEvent, w: TvWords): { title: string; sub: string } {
  const s = w.site;
  switch (event.kind) {
    case "asked":
      return { title: s.feedAsked[event.form ?? "message"], sub: event.path ?? "" };
    case "subscribed":
      return { title: w.feedSubscribed, sub: "" };
    case "won":
      return { title: s.feedWon, sub: "" };
    case "course":
      return { title: s.feedCourse, sub: event.title ?? "" };
    case "certificate":
      return { title: s.feedCertificate, sub: event.title ?? "" };
  }
}
