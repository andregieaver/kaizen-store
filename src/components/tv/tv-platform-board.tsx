import type { PlatformFeedEvent, PlatformFigures, TvLang } from "@/lib/tv-board";
import { countTv, fillTv, type TvWords } from "@/lib/tv-words";

import { BoardStage, FeedLine, FeedPanel, Flow, ListPanel, Odometer, RacePanel, StageBoxes, TickerRun, TitledPanel, type BoardProps, type BoxStage } from "./tv-board";
import { countryName, dateText, formatAmount, formatCount } from "./tv-format";

/**
 * Kaizena Flow's own TV board (D1017): the platform's day on the same 1920 × 1080 stage and in the same five looks as a store's (D1014), drawn
 * from `PlatformFigures` alone. Sales are its paid invoices, the flow is today's way from a visit to a paying store, the middle panel its
 * plans, the race today's sign-ups by channel. Never a person or a store's name.
 */

export function PlatformBoard({ figures, theme, lang, words: w, now, fresh, party, banner }: BoardProps<PlatformFigures>) {
  const p = w.platform;
  const money = (minor: number) => formatAmount(minor, figures.currency, lang);
  const sales = { label: p.salesToday, count: countTv(p.payments, figures.day.payments, { n: formatCount(figures.day.payments, lang) }), unconverted: countTv(p.unconverted, figures.unconverted) };
  const steps = figures.steps;
  const top = figures.race[0];
  const facts: [string, string][] = [
    [p.salesToday, money(figures.day.minor)],
    [w.week, money(figures.week.minor)],
    [w.month, money(figures.month.minor)],
    [w.year, money(figures.year.minor)],
    [p.mrr, money(figures.plans.mrrMinor)],
    [p.stages.paying, formatCount(figures.plans.paying, lang)],
    [p.stages.trialing, formatCount(figures.plans.trialing, lang)],
    [w.list, `${formatCount(figures.list.subscribers, lang)} ${w.subscribers}`],
    ...(top ? ([[p.race, channelName(top.channel, top.campaign, w)]] as [string, string][]) : []),
  ];
  return (
    <BoardStage theme={theme} className="tv-platform" figures={figures} head={{ name: p.name, headline: dateText(now, figures.timeZone, lang), hot: false }} sales={sales} now={now} lang={lang} words={w} party={party} banner={banner}>

      <section className="tv-middle">
        <Flow
          title={p.flow}
          headline={figures.visitorsNow !== null ? countTv(p.onSiteNow, figures.visitorsNow, { n: formatCount(figures.visitorsNow, lang) }) : p.countingOff}
          steps={[
            { n: figures.counting ? steps.visitors : null, label: p.steps.visitors },
            { n: steps.signedUp, label: p.steps.signedUp },
            { n: steps.storeMade, label: p.steps.storeMade },
            { n: steps.opened, label: p.steps.opened },
            { n: steps.startedPaying, label: p.steps.startedPaying, hot: true },
          ]}
          off={p.countingOff}
          rates={false}
          lang={lang}
        />
        <PlansPanel figures={figures} words={w} lang={lang} />
        <FeedPanel title={w.feed} quiet={p.feedQuiet}>
          {figures.feed.slice(0, 6).map((event) => {
            const line = feedLine(event, w, lang);
            return <FeedLine key={event.id} kind={event.kind} title={line.title} sub={line.sub} at={event.at} fresh={fresh.has(event.id)} now={now} lang={lang} />;
          })}
        </FeedPanel>
      </section>

      <section className="tv-bottom">
        <ListPanel list={figures.list} today={figures.today} words={w} lang={lang} />
        <RacePanel
          title={p.race}
          quiet={p.raceQuiet}
          rows={figures.race.map((row) => ({
            key: row.key,
            // A campaign is named beside its channel; a channel without one is named once.
            kind: row.campaign ? (p.channels[row.channel] ?? p.channels.other) : "",
            name: channelName(row.channel, row.campaign, w),
            value: row.signUps,
            valueText: countTv(p.signUps, row.signUps, { n: formatCount(row.signUps, lang) }),
            sub: "",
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

/** Recurring revenue and the stores on a plan: trying, paying, late and leaving, one square each. */
function PlansPanel({ figures, words: w, lang }: { figures: PlatformFigures; words: TvWords; lang: TvLang }) {
  const p = w.platform;
  const plans = figures.plans;
  const stages: BoxStage[] = [
    { key: "trialing", n: plans.trialing, label: p.stages.trialing },
    { key: "paying", n: plans.paying, label: p.stages.paying, done: true },
    { key: "late", n: plans.late, label: p.stages.late, bad: plans.late > 0 },
    { key: "cancelling", n: plans.cancelling, label: p.stages.cancelling },
  ];
  const moved = plans.movedMinor;
  return (
    <TitledPanel title={p.plans} className="tv-plans" warn={plans.late > 0 ? countTv(p.late, plans.late, { n: formatCount(plans.late, lang) }) : null} good={p.allPaid}>
      <div className="tv-plans-mrr">
        <Odometer className="tv-mid tv-num" minor={plans.mrrMinor} currency={figures.currency} lang={lang} />
        <span className="tv-small">{p.mrr}</span>
        {moved !== 0 ? (
          <span className={`tv-delta tv-num ${moved > 0 ? "tv-good" : "tv-bad"}`}>
            {moved > 0 ? "▲" : "▼"} {fillTv(p.movedThisMonth, { amount: formatAmount(Math.abs(moved), figures.currency, lang) })}
          </span>
        ) : null}
      </div>
      <StageBoxes stages={stages} lang={lang} height={88} />
      <div className="tv-small tv-num">{plans.trialsEnding > 0 ? countTv(p.trialsEnding, plans.trialsEnding, { n: formatCount(plans.trialsEnding, lang) }) : " "}</div>
    </TitledPanel>
  );
}

/** What a line of the platform's feed says. A place is a country, never a city; a store or a person is never named. */
function feedLine(event: PlatformFeedEvent, w: TvWords, lang: TvLang): { title: string; sub: string } {
  const p = w.platform;
  const place = event.country ? countryName(event.country, lang) : null;
  switch (event.kind) {
    case "signup":
      return { title: p.feedSignup, sub: place ?? "" };
    case "opened":
      return { title: p.feedOpened, sub: place ?? "" };
    case "paid":
      return {
        title: p.feedPaid[event.sale ?? "other"],
        sub: [event.minor !== undefined && event.currency ? formatAmount(event.minor, event.currency, lang) : null, place].filter(Boolean).join(" · "),
      };
    case "plan":
      return { title: event.move ? fillTv(p.feedPlan[event.move], { plan: event.plan ?? "" }) : (event.plan ?? ""), sub: "" };
    case "subscribed":
      return { title: w.feedSubscribed, sub: "" };
  }
}
