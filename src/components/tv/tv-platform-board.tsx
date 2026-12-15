import { changePercent, type PlatformFeedEvent, type PlatformFigures, type TvLang, type TvTheme } from "@/lib/tv-board";
import { countTv, fillTv, type TvWords } from "@/lib/tv-words";

import { BoardHead, Delta, FeedLine, Flow, GoalRing, Hours, ListPanel, Odometer, Party, partyText, PeriodPanel, RacePanel, TickerRun, type TvParty } from "./tv-board";
import { countryName, dateText, formatAmount, formatCount, weekdayOf } from "./tv-format";

/**
 * Kaizena Flow's own TV board (D1017): the platform's day on the same 1920 × 1080 stage and in the same five looks as a store's (D1014), drawn
 * from `PlatformFigures` alone. Sales are its paid invoices, the flow is today's way from a visit to a paying store, the middle panel its
 * plans, the race today's sign-ups by channel. Never a person or a store's name.
 */

export type PlatformBoardProps = {
  figures: PlatformFigures;
  theme: TvTheme;
  lang: TvLang;
  words: TvWords;
  now: number;
  fresh: ReadonlySet<string>;
  party: TvParty | null;
  banner?: string | null;
};

export function PlatformBoard({ figures, theme, lang, words: w, now, fresh, party, banner }: PlatformBoardProps) {
  const p = w.platform;
  const money = (minor: number) => formatAmount(minor, figures.currency, lang);
  const dayChange = changePercent(figures.day.minor, figures.day.lastWeekMinor);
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
    <div className={`tv-stage tv-${theme} tv-platform`} data-tv-stage="">
      {theme === "mission" ? <div className="tv-scan" aria-hidden="true" /> : null}
      <BoardHead name={p.name} headline={dateText(now, figures.timeZone, lang)} hot={false} now={now} timeZone={figures.timeZone} lang={lang} words={w} />

      <section className="tv-hero">
        <div className="tv-panel tv-today">
          <div className="tv-today-main">
            <div className="tv-today-top">
              <span className="tv-label">{p.salesToday}</span>
              {dayChange !== null ? <Delta percent={dayChange} text={fillTv(w.againstLastWeek, { day: weekdayOf(figures.today, lang) })} /> : null}
            </div>
            <Odometer className="tv-big tv-num" minor={figures.day.minor} currency={figures.currency} lang={lang} />
            <div className="tv-facts">
              <span>
                <b>{countTv(p.payments, figures.day.payments, { n: formatCount(figures.day.payments, lang) })}</b>
              </span>
              {figures.dayGoalMinor !== null ? <span>{fillTv(w.goal, { amount: money(figures.dayGoalMinor) })}</span> : null}
              {figures.unconverted > 0 ? <span>{countTv(p.unconverted, figures.unconverted)}</span> : null}
            </div>
          </div>
          {figures.dayGoalMinor !== null ? <GoalRing minor={figures.day.minor} goal={figures.dayGoalMinor} words={w} /> : <Hours hours={figures.day.hours} now={now} timeZone={figures.timeZone} />}
        </div>
        <PeriodPanel label={w.week} card={figures.week} words={w} lang={lang} currency={figures.currency} gap={6} />
        <PeriodPanel label={w.month} card={figures.month} words={w} lang={lang} currency={figures.currency} gap={2} />
        <PeriodPanel label={w.year} card={figures.year} words={w} lang={lang} currency={figures.currency} gap={4} short />
      </section>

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
        <div className="tv-panel">
          <div className="tv-panel-head">
            <span className="tv-title">{w.feed}</span>
          </div>
          <div className="tv-feed">
            {figures.feed.length === 0 ? <div className="tv-quiet">{p.feedQuiet}</div> : null}
            {figures.feed.slice(0, 6).map((event) => {
              const line = feedLine(event, w, lang);
              return <FeedLine key={event.id} kind={event.kind} title={line.title} sub={line.sub} at={event.at} fresh={fresh.has(event.id)} now={now} lang={lang} />;
            })}
          </div>
        </div>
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

      {party ? <Party text={partyText(party, w, money)} amount={party.kind === "milestone"} /> : null}
      {banner ? <div className="tv-banner">{banner}</div> : null}
    </div>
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
  const stages = [
    { key: "trialing", n: plans.trialing, label: p.stages.trialing },
    { key: "paying", n: plans.paying, label: p.stages.paying, done: true },
    { key: "late", n: plans.late, label: p.stages.late },
    { key: "cancelling", n: plans.cancelling, label: p.stages.cancelling },
  ];
  const moved = plans.movedMinor;
  return (
    <div className="tv-panel tv-plans">
      <div className="tv-panel-head">
        <span className="tv-title">{p.plans}</span>
        {plans.late > 0 ? (
          <span className="tv-chip-warn tv-num">{countTv(p.late, plans.late, { n: formatCount(plans.late, lang) })}</span>
        ) : (
          <span className="tv-chip-good">{p.allPaid}</span>
        )}
      </div>
      <div className="tv-plans-mrr">
        <Odometer className="tv-mid tv-num" minor={plans.mrrMinor} currency={figures.currency} lang={lang} />
        <span className="tv-small">{p.mrr}</span>
        {moved !== 0 ? (
          <span className={`tv-delta tv-num ${moved > 0 ? "tv-good" : "tv-bad"}`}>
            {moved > 0 ? "▲" : "▼"} {fillTv(p.movedThisMonth, { amount: formatAmount(Math.abs(moved), figures.currency, lang) })}
          </span>
        ) : null}
      </div>
      <div className="tv-steps" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12, height: 88 }}>
        {stages.map((stage) => (
          <div key={stage.key} className="tv-step">
            <span className={`tv-step-n tv-num${stage.done ? " tv-good" : ""}${stage.key === "late" && stage.n > 0 ? " tv-bad" : ""}`}>{formatCount(stage.n, lang)}</span>
            <span className="tv-step-label">{stage.label}</span>
          </div>
        ))}
      </div>
      <div className="tv-stack" aria-hidden="true">
        {stages.map((stage) => (
          <div key={stage.key} className={`tv-boxes${stage.done ? " tv-done" : ""}`}>
            {Array.from({ length: Math.min(stage.n, 45) }, (_, i) => (
              <span key={i} />
            ))}
          </div>
        ))}
      </div>
      <div className="tv-small tv-num">{plans.trialsEnding > 0 ? countTv(p.trialsEnding, plans.trialsEnding, { n: formatCount(plans.trialsEnding, lang) }) : " "}</div>
    </div>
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
