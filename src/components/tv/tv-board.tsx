import { changePercent, type BoardFigures, type FeedEvent, type PeriodCard, type RaceRow, type TvLang, type TvTheme } from "@/lib/tv-board";
import { countTv, fillTv, type TvWords } from "@/lib/tv-words";

import {
  agoText,
  amountParts,
  clockText,
  countdownText,
  countryName,
  dateText,
  formatAmount,
  formatCount,
  formatShort,
  lastMonthNames,
  weekdayOf,
} from "./tv-format";

/**
 * The TV board (D1014): a store's day on one 1920 × 1080 stage, drawn from `BoardFigures` alone, in one of five looks. Presentational: the
 * screen (`TvScreen`) reads the figures, keeps the clock and says which feed rows are new and when to celebrate. Everything moves in CSS
 * (`src/app/tv/tv.css`); numbers roll on an odometer, the funnel flows, parcels ride the belt and the race reorders itself.
 */

export type TvParty = { kind: "milestone"; minor: number } | { kind: "goal" } | { kind: "paying" } | { kind: "visitors"; n: number } | { kind: "won" };

/** What a celebration says. */
export function partyText(party: TvParty, w: TvWords, money: (minor: number) => string, lang: TvLang): string {
  switch (party.kind) {
    case "milestone":
      return fillTv(w.milestone, { amount: money(party.minor) });
    case "goal":
      return w.goalParty;
    case "paying":
      return w.platform.payingParty;
    case "visitors":
      return fillTv(w.site.visitorsParty, { n: formatCount(party.n, lang) });
    case "won":
      return w.site.wonParty;
  }
}

/** A board's props: a store's figures, or (`BoardProps<PlatformFigures>`) Kaizena Flow's. */
export type BoardProps<F = BoardFigures> = {
  figures: F;
  theme: TvTheme;
  lang: TvLang;
  words: TvWords;
  /** The client's clock (ms), for the header, the countdown and how long ago. */
  now: number;
  /** Feed rows that arrived since the last reading, to slide in. */
  fresh: ReadonlySet<string>;
  /** A celebration to show: a milestone's amount, the day's goal, (Kaizena Flow's board) a store that started paying, or (a website's) a round count of visitors or a deal won. */
  party: TvParty | null;
  /** Something to say over the board (the network is gone). */
  banner?: string | null;
};

export function TvBoard({ figures, theme, lang, words: w, now, fresh, party, banner }: BoardProps) {
  const headline = figures.countdown
    ? `${fillTv(w.endsIn, { name: figures.countdown.name })} ${countdownText(figures.countdown.endsAt, now, lang)}`
    : dateText(now, figures.timeZone, lang);
  const sales = { label: w.salesToday, count: countTv(w.orders, figures.day.orders, { n: formatCount(figures.day.orders, lang) }), unconverted: countTv(w.unconverted, figures.unconverted) };
  return (
    <BoardStage theme={theme} figures={figures} head={{ name: figures.storeName, headline, hot: figures.countdown !== null }} sales={sales} now={now} lang={lang} words={w} party={party} banner={banner}>

      {/* A store that sends nothing (D1025) has no parcels: the funnel and the feed share the row. */}
      <section className={figures.pipeline ? "tv-middle" : "tv-middle tv-middle-two"}>
        <Funnel figures={figures} words={w} lang={lang} />
        {figures.pipeline && <Pipeline pipeline={figures.pipeline} words={w} lang={lang} />}
        <FeedPanel title={w.feed} quiet={w.feedQuiet}>
          {figures.feed.slice(0, 6).map((event) => (
            <FeedRow key={event.id} event={event} fresh={fresh.has(event.id)} now={now} lang={lang} words={w} currency={figures.currency} />
          ))}
        </FeedPanel>
      </section>

      <section className="tv-bottom">
        <ListPanel list={figures.list} today={figures.today} words={w} lang={lang} />
        <Race rows={figures.race} words={w} lang={lang} currency={figures.currency} />
      </section>

      <Ticker figures={figures} words={w} lang={lang} />
    </BoardStage>
  );
}

/** What a board's top row draws, a store's and Kaizena Flow's alike. */
type DayFigures = Pick<BoardFigures, "today" | "timeZone" | "currency" | "week" | "month" | "year" | "unconverted" | "dayGoalMinor"> & {
  day: { minor: number; lastWeekMinor: number; hours: number[] };
};

/** What a board's top row says of today's sales: its label, how many paid, and what was left out for want of a rate (said only when any was). */
type SalesWords = { label: string; count: string; unconverted: string };

/**
 * The stage a board stands on, in its look: its head (the name, a headline and the clock) and its top row of sales, then the board's own
 * rows, and a party or a banner over them all. With `count` (a website's board, D1023) the top row counts (visitors) instead of money.
 */
export function BoardStage({
  theme,
  className,
  figures,
  count,
  head,
  sales,
  now,
  lang,
  words,
  party,
  banner,
  children,
}: {
  theme: TvTheme;
  className?: string;
  figures: DayFigures;
  count?: boolean;
  head: { name: string; headline: string; hot: boolean };
  sales: SalesWords;
  now: number;
  lang: TvLang;
  words: TvWords;
  party: TvParty | null;
  banner?: string | null;
  children: React.ReactNode;
}) {
  const money = (minor: number) => formatAmount(minor, figures.currency, lang);
  return (
    <div className={`tv-stage tv-${theme}${className ? ` ${className}` : ""}`} data-tv-stage="">
      {theme === "mission" ? <div className="tv-scan" aria-hidden="true" /> : null}
      <BoardHead name={head.name} headline={head.headline} hot={head.hot} now={now} timeZone={figures.timeZone} lang={lang} words={words} />
      <HeroRow figures={figures} count={count ?? false} sales={sales} words={words} lang={lang} now={now} />
      {children}
      {party ? <Party text={partyText(party, words, money, lang)} amount={party.kind === "milestone" || party.kind === "visitors"} /> : null}
      {banner ? <div className="tv-banner">{banner}</div> : null}
    </div>
  );
}

/** The top row: today's sales and how many paid, against the same weekday last week and the day's goal; then the week, month and year. */
function HeroRow({ figures, count, sales, words: w, lang, now }: { figures: DayFigures; count: boolean; sales: SalesWords; words: TvWords; lang: TvLang; now: number }) {
  const dayChange = changePercent(figures.day.minor, figures.day.lastWeekMinor);
  return (
    <section className="tv-hero">
      <div className="tv-panel tv-today">
        <div className="tv-today-main">
          <div className="tv-today-top">
            <span className="tv-label">{sales.label}</span>
            {dayChange !== null ? <Delta percent={dayChange} text={fillTv(w.againstLastWeek, { day: weekdayOf(figures.today, lang) })} /> : null}
          </div>
          <Odometer className="tv-big tv-num" minor={figures.day.minor} currency={figures.currency} lang={lang} count={count ? figures.day.minor : undefined} />
          <div className="tv-facts">
            <span>
              <b>{sales.count}</b>
            </span>
            {figures.dayGoalMinor !== null ? <span>{fillTv(w.goal, { amount: formatAmount(figures.dayGoalMinor, figures.currency, lang) })}</span> : null}
            {figures.unconverted > 0 ? <span>{sales.unconverted}</span> : null}
          </div>
        </div>
        {figures.dayGoalMinor !== null ? <GoalRing minor={figures.day.minor} goal={figures.dayGoalMinor} words={w} /> : <Hours hours={figures.day.hours} now={now} timeZone={figures.timeZone} />}
      </div>
      <PeriodPanel label={w.week} card={figures.week} words={w} lang={lang} currency={figures.currency} count={count} gap={6} />
      <PeriodPanel label={w.month} card={figures.month} words={w} lang={lang} currency={figures.currency} count={count} gap={2} />
      <PeriodPanel label={w.year} card={figures.year} words={w} lang={lang} currency={figures.currency} count={count} gap={4} short />
    </section>
  );
}

/** A panel under its title, with a chip at the right when given: a warning while something needs a look, else the good word. */
export function TitledPanel({ title, warn, good, className, children }: { title: string; warn?: string | null; good?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`tv-panel${className ? ` ${className}` : ""}`}>
      <div className="tv-panel-head">
        <span className="tv-title">{title}</span>
        {warn ? <span className="tv-chip-warn tv-num">{warn}</span> : good ? <span className="tv-chip-good">{good}</span> : null}
      </div>
      {children}
    </div>
  );
}

/** The feed's panel: its newest lines, or a quiet word before the day's first. */
export function FeedPanel({ title, quiet, children }: { title: string; quiet: string; children: React.ReactNode[] }) {
  return (
    <TitledPanel title={title}>
      <div className="tv-feed">
        {children.length === 0 ? <div className="tv-quiet">{quiet}</div> : null}
        {children}
      </div>
    </TitledPanel>
  );
}

/** A stage of orders or of plans: its count over its label, and a box for each (up to 45) beneath. */
export type BoxStage = { key: string; n: number; label: string; done?: boolean; bad?: boolean };

/** Stages side by side, each counted, with their boxes stacked under them. */
export function StageBoxes({ stages, lang, height }: { stages: readonly BoxStage[]; lang: TvLang; height?: number }) {
  return (
    <>
      <div className="tv-steps" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))`, gap: 12, height }}>
        {stages.map((stage) => (
          <div key={stage.key} className="tv-step">
            <span className={`tv-step-n tv-num${stage.done ? " tv-good" : ""}${stage.bad ? " tv-bad" : ""}`}>{formatCount(stage.n, lang)}</span>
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
    </>
  );
}

/** The board's top line: the name, a headline (the date, or a sale's countdown) and the live clock. */
export function BoardHead({ name, headline, hot, now, timeZone, lang, words: w }: { name: string; headline: string; hot: boolean; now: number; timeZone: string; lang: TvLang; words: TvWords }) {
  return (
    <header className="tv-head">
      <div className="tv-brand">
        <div className="tv-mark" aria-hidden="true">
          {name.trim().charAt(0).toUpperCase() || "K"}
        </div>
        <div className="tv-name">{name}</div>
      </div>
      <div className={`tv-headline tv-num${hot ? " tv-hot" : ""}`}>{headline}</div>
      <div className="tv-live">
        <span className="tv-dot" aria-hidden="true" />
        <span className="tv-live-word">{w.live}</span>
        <span className="tv-clock tv-num">{clockText(now, timeZone, lang)}</span>
      </div>
    </header>
  );
}

export function Delta({ percent, text }: { percent: number; text?: string }) {
  return (
    <span className={`tv-delta tv-num ${percent >= 0 ? "tv-good" : "tv-bad"}`}>
      {percent >= 0 ? "▲" : "▼"} {Math.abs(percent)} %{text ? ` ${text}` : ""}
    </span>
  );
}

/** A number that rolls to its value: each digit a column of 0 to 9 that slides into place. */
export function Odometer({ minor, currency, lang, className, count }: { minor: number; currency: string; lang: TvLang; className: string; count?: number }) {
  const parts = count === undefined ? amountParts(minor, currency, lang) : { number: formatCount(count, lang), sign: "", signFirst: false };
  const sign = parts.sign ? <span className="tv-currency">{parts.sign}</span> : null;
  return (
    <div className={className} aria-label={count === undefined ? formatAmount(minor, currency, lang) : formatCount(count, lang)}>
      {parts.signFirst ? sign : null}
      <span className="tv-odo" aria-hidden="true">
        {[...parts.number].map((ch, i, all) =>
          /\d/.test(ch) ? (
            <span key={all.length - i} className="tv-digit">
              <span style={{ transform: `translateY(-${Number(ch) * 1.1}em)` }}>{"0\n1\n2\n3\n4\n5\n6\n7\n8\n9"}</span>
            </span>
          ) : (
            <span key={`g${all.length - i}`} className="tv-gap" />
          ),
        )}
      </span>
      {parts.signFirst ? null : sign}
    </div>
  );
}

export function GoalRing({ minor, goal, words: w }: { minor: number; goal: number; words: TvWords }) {
  const share = goal > 0 ? Math.min(1, minor / goal) : 1;
  const length = 2 * Math.PI * 64;
  return (
    <div className={`tv-ring${share >= 1 ? " tv-ring-done" : ""}`}>
      <div className="tv-ring-box">
        <svg width="150" height="150" viewBox="0 0 150 150" aria-hidden="true">
          <circle cx="75" cy="75" r="64" className="tv-ring-track" />
          <circle cx="75" cy="75" r="64" className="tv-ring-fill" transform="rotate(-90 75 75)" strokeDasharray={`${(share * length).toFixed(1)} ${length.toFixed(1)}`} />
        </svg>
        <div className="tv-ring-pct tv-num">{goal > 0 ? Math.round((minor / goal) * 100) : 100}%</div>
      </div>
      <span className="tv-small">{share >= 1 ? w.goalReached : ""}</span>
    </div>
  );
}

/** Sales per hour today, when the store set no target: the hour now in the hot colour. */
export function Hours({ hours, now, timeZone }: { hours: number[]; now: number; timeZone: string }) {
  const max = Math.max(1, ...hours);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone }).format(now)) % 24;
  return (
    <div className="tv-hours" aria-hidden="true">
      {hours.map((minor, i) => (
        <span key={i} className={i === hour ? "tv-now" : undefined} style={{ height: `${Math.max(1.5, (minor / max) * 100)}%`, opacity: i > hour ? 0.25 : 1 }} />
      ))}
    </div>
  );
}

/** A week's, month's or year's card: money, or with `count` a count (a website's visitors). */
export function PeriodPanel({
  label,
  card,
  words: w,
  lang,
  currency,
  count,
  gap,
  short,
}: {
  label: string;
  card: PeriodCard;
  words: TvWords;
  lang: TvLang;
  currency: string;
  count?: boolean;
  gap: number;
  short?: boolean;
}) {
  const change = changePercent(card.minor, card.lastYearMinor);
  const max = Math.max(1, ...card.bars, ...card.lastYearBars) * 1.05;
  const value = (n: number) => (count ? formatCount(n, lang) : short ? formatShort(n, currency, lang) : formatAmount(n, currency, lang));
  return (
    <div className="tv-panel tv-period">
      <div className="tv-panel-head">
        <span className="tv-label">{label}</span>
        {change !== null ? <Delta percent={change} /> : <span className="tv-small">{w.noLastYear}</span>}
      </div>
      <div className="tv-card-value tv-num">{value(card.minor)}</div>
      {card.lastYearMinor > 0 ? <div className="tv-card-then tv-num">{fillTv(w.lastYearWas, { amount: value(card.lastYearMinor) })}</div> : null}
      <div className="tv-bars" style={{ gap: `${gap}px` }} aria-hidden="true">
        {card.bars.map((minor, i) => (
          <div key={i} className="tv-bar">
            <div className="tv-bar-then" style={{ height: `${((card.lastYearBars[i] ?? 0) / max) * 100}%` }} />
            <div className={`tv-bar-now${i === card.elapsed - 1 ? " tv-now" : ""}`} style={{ height: `${(minor / max) * 100}%` }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Seeded so the dots keep their places from one reading to the next. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

const GATES = [140, 280, 420];

function Funnel({ figures, words: w, lang }: { figures: BoardFigures; words: TvWords; lang: TvLang }) {
  const f = figures.funnel;
  return (
    <Flow
      title={w.funnel}
      headline={figures.visitorsNow !== null ? countTv(w.visitorsNow, figures.visitorsNow, { n: formatCount(figures.visitorsNow, lang) }) : null}
      steps={
        f
          ? [
              { n: f.browsing, label: w.steps.browsing },
              { n: f.product, label: w.steps.product },
              { n: f.cart, label: w.steps.cart },
              { n: f.checkout, label: w.steps.checkout },
              { n: figures.boughtRecently, label: w.steps.bought, hot: true },
            ]
          : null
      }
      off={w.countingOff}
      rates
      lang={lang}
    />
  );
}

export type FlowStep = { n: number | null; label: string; hot?: boolean };

/**
 * Five steps people flow through, as dots that drift right and drop out at each gate, in proportion to the people at each step; with `rates`,
 * the share that went on at each gate. Without steps, `off` says why. A step not counted (null) shows a dash and no dots.
 */
export function Flow({ title, headline, steps, off, rates, lang }: { title: string; headline: string | null; steps: FlowStep[] | null; off: string; rates: boolean; lang: TvLang }) {
  // Dots in proportion to the people at each step (at least one where there is anyone), so the flow looks like the shop.
  const counts = (steps ?? []).map((s) => s.n ?? 0);
  const total = counts.reduce((a, n) => a + n, 0);
  const random = seeded(11);
  const dots = counts.flatMap((n, i) => {
    const count = n === 0 ? 0 : Math.max(1, Math.round((n / Math.max(1, total)) * 42));
    return Array.from({ length: Math.min(count, 18) }, (_, j) => ({
      key: `${i}-${j}`,
      lane: Math.floor(random() * 8),
      stage: i + 1,
      duration: (8 + random() * 3).toFixed(2),
      delay: (-random() * 11).toFixed(2),
    }));
  });
  const beyond = (k: number) => counts.slice(k).reduce((a, n) => a + n, 0);
  return (
    <div className="tv-panel">
      <div className="tv-panel-head">
        <span className="tv-title">{title}</span>
        {headline !== null ? <span className="tv-small tv-num">{headline}</span> : null}
      </div>
      {steps ? (
        // One box of 700 px, so a screen standing upright can shrink the drawing whole (D1028).
        <div className="tv-flow-box">
          <div className="tv-steps" style={{ width: 700, gridTemplateColumns: "repeat(5, minmax(0, 1fr))" }}>
            {steps.map((step) => {
              const text = step.n === null ? "–" : formatCount(step.n, lang);
              return (
                <div key={step.label} className="tv-step">
                  {/* A column is 140 px: a count of five characters or more is set smaller, so a busy day's 12,480 never runs into the next. */}
                  <span className={`tv-step-n tv-num${step.hot ? " tv-good" : ""}${text.length >= 5 ? " tv-step-wide" : ""}`}>{text}</span>
                  <span className="tv-step-label">{step.label}</span>
                </div>
              );
            })}
          </div>
          <div className="tv-flow" aria-hidden="true">
            <svg width="700" height="140" viewBox="0 0 700 140">
              <path className="tv-flow-shape" d="M0 4 L140 16 L280 32 L420 46 L560 56 L700 62 L700 78 L560 84 L420 94 L280 108 L140 124 L0 136 Z" />
              <path className="tv-flow-gates" d="M140 0 V140 M280 0 V140 M420 0 V140 M560 0 V140" />
            </svg>
            {dots.map((dot) => (
              <span
                key={dot.key}
                className={`tv-particle tv-y${dot.lane}${dot.stage === 5 ? " tv-buyer" : ""}`}
                style={{ animation: `tvF${dot.stage} ${dot.duration}s linear ${dot.delay}s infinite` }}
              />
            ))}
          </div>
          {rates ? (
            <div className="tv-rates tv-num" aria-hidden="true">
              {GATES.map((x, i) => {
                const from = beyond(i);
                return from > 0 ? (
                  <span key={x} style={{ left: x }}>
                    {Math.round((beyond(i + 1) / from) * 100)} %
                  </span>
                ) : null;
              })}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="tv-off">{off}</div>
      )}
    </div>
  );
}

function Pipeline({ pipeline: p, words: w, lang }: { pipeline: NonNullable<BoardFigures["pipeline"]>; words: TvWords; lang: TvLang }) {
  const stages: BoxStage[] = [
    { key: "pack", n: p.toPack, label: w.stages.toPack },
    { key: "carrier", n: p.withCarrier, label: w.stages.withCarrier },
    { key: "out", n: p.outForDelivery, label: w.stages.outForDelivery },
    { key: "delivered", n: p.deliveredToday, label: w.stages.deliveredToday, done: true },
  ];
  const parcels = Math.min(7, Math.max(p.withCarrier > 0 ? 2 : 0, Math.ceil(p.withCarrier / 6)));
  return (
    <TitledPanel title={w.pipeline} warn={p.needLook > 0 ? countTv(w.needLook, p.needLook, { n: formatCount(p.needLook, lang) }) : null} good={w.allOnTrack}>
      <StageBoxes stages={stages} lang={lang} />
      <div className="tv-belt" aria-hidden="true">
        {Array.from({ length: parcels }, (_, i) => (
          <svg key={i} width="32" height="32" viewBox="0 0 24 24" style={{ animationDelay: `${(-i * 2).toFixed(1)}s` }}>
            <path d="M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10" />
          </svg>
        ))}
      </div>
    </TitledPanel>
  );
}

/** The feed's icons, by the kind of thing that happened (a store's and the platform's). */
export const FEED_ICONS: Record<string, React.ReactNode> = {
  signup: (
    <>
      <circle cx="10" cy="8" r="4" />
      <path d="M3 21a7 7 0 0 1 14 0" />
      <path d="M19 8v6 M16 11h6" />
    </>
  ),
  opened: (
    <>
      <path d="M4 10l2-6h12l2 6" />
      <path d="M4 10h16v10H4z" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  paid: (
    <>
      <rect x="2" y="6" width="20" height="13" rx="2" />
      <path d="M2 10h20 M6 15h4" />
    </>
  ),
  plan: (
    <>
      <path d="M4 18l6-6 4 4 6-8" />
      <path d="M15 8h5v5" />
    </>
  ),
  order: (
    <>
      <path d="M6 8h12l-1 12H7L6 8z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </>
  ),
  subscribed: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </>
  ),
  sent: (
    <>
      <path d="M3 6h11v10H3z" />
      <path d="M14 10h4l3 3v3h-7" />
      <circle cx="7" cy="18" r="2" />
      <circle cx="17" cy="18" r="2" />
    </>
  ),
  delivered: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.5 2.5L16 9.5" />
    </>
  ),
  asked: (
    <>
      <path d="M4 5h16v11H9l-5 4z" />
      <path d="M8 9h8 M8 12h5" />
    </>
  ),
  won: (
    <>
      <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
      <path d="M8 6H5a3 3 0 0 0 3 4 M16 6h3a3 3 0 0 1-3 4" />
      <path d="M12 13v4 M8 20h8" />
    </>
  ),
  course: (
    <>
      <path d="M2 9l10-5 10 5-10 5z" />
      <path d="M6 11v5c3 2 9 2 12 0v-5" />
    </>
  ),
  certificate: (
    <>
      <circle cx="12" cy="9" r="5" />
      <path d="M9 13l-2 8 5-3 5 3-2-8" />
    </>
  ),
};

function FeedRow({ event, fresh, now, lang, words: w, currency }: { event: FeedEvent; fresh: boolean; now: number; lang: TvLang; words: TvWords; currency: string }) {
  let title: string;
  let sub = "";
  switch (event.kind) {
    case "order":
      title = event.country ? fillTv(w.feedOrder, { country: countryName(event.country, lang) }) : w.feedOrderHere;
      sub = [event.items ? countTv(w.items, event.items, { n: formatCount(event.items, lang) }) : null, event.title ?? null, event.minor !== undefined ? formatAmount(event.minor, currency, lang) : null]
        .filter(Boolean)
        .join(" · ");
      break;
    case "sent":
      title = w.feedSent;
      break;
    case "delivered":
      title = w.feedDelivered;
      break;
    case "subscribed":
      title = w.feedSubscribed;
      break;
  }
  return <FeedLine kind={event.kind} title={title} sub={sub} at={event.at} fresh={fresh} now={now} lang={lang} />;
}

/** One line of the feed: an icon for its kind, what happened, a detail and how long ago, sliding in when it is new. */
export function FeedLine({ kind, title, sub, at, fresh, now, lang }: { kind: string; title: string; sub: string; at: string; fresh: boolean; now: number; lang: TvLang }) {
  return (
    <div className={`tv-feed-row${fresh ? " tv-fresh" : ""}`}>
      <span className={`tv-feed-icon tv-${kind}`} aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {FEED_ICONS[kind]}
        </svg>
      </span>
      <div className="tv-feed-text">
        <b>{title}</b>
        {sub ? <span>{sub}</span> : null}
      </div>
      <span className="tv-feed-ago tv-num">{agoText(at, now, lang)}</span>
    </div>
  );
}

/** The email list: its size rolling up, who joined today, and its size at each of the last twelve months' ends. */
export function ListPanel({ list, today, words: w, lang }: { list: BoardFigures["list"]; today: string; words: TvWords; lang: TvLang }) {
  const months = list.months;
  const max = Math.max(1, ...months) * 1.05;
  const min = Math.min(...months);
  const floor = Math.max(0, min - (max - min) * 0.4);
  const points = months.map((v, i) => [Math.round((i * 560) / Math.max(1, months.length - 1)), Math.round(126 - ((v - floor) / Math.max(1, max - floor)) * 120)] as const);
  const line = `M${points.map(([x, y]) => `${x} ${y}`).join(" L")}`;
  const lastY = points.length > 0 ? points[points.length - 1][1] : 126;
  return (
    <div className="tv-panel tv-list">
      <div className="tv-list-side">
        <span className="tv-title">{w.list}</span>
        <Odometer className="tv-mid tv-num" minor={0} currency="EUR" lang={lang} count={list.subscribers} />
        <span className="tv-small">{w.subscribers}</span>
        <span className="tv-good tv-num" style={{ fontSize: 24, fontWeight: 700 }}>
          {fillTv(w.joinedToday, { n: formatCount(list.today, lang) })}
        </span>
      </div>
      <div className="tv-list-chart">
        <div className="tv-small">{w.lastMonths}</div>
        <div className="tv-curve" aria-hidden="true">
          <svg width="100%" height="130" viewBox="0 0 560 130" preserveAspectRatio="none">
            <path className="tv-curve-area" d={`${line} L560 130 L0 130 Z`} />
            <path className="tv-curve-line" d={line} vectorEffect="non-scaling-stroke" />
          </svg>
          <span className="tv-curve-dot" style={{ top: lastY - 7 }} />
          {list.today > 0
            ? [0, 1, 2].map((i) => (
                <span key={`${list.subscribers}-${i}`} className="tv-bubble" style={{ right: 6 + i * 16, top: lastY - 30, animationDelay: `${i * 0.6}s` }}>
                  +1
                </span>
              ))
            : null}
        </div>
        <div className="tv-months">
          {lastMonthNames(today, lang).map((name, i) => (
            <span key={i}>{name}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Race({ rows, words: w, lang, currency }: { rows: RaceRow[]; words: TvWords; lang: TvLang; currency: string }) {
  return (
    <RacePanel
      title={w.race}
      quiet={w.raceQuiet}
      rows={rows.map((row) => ({
        key: row.key,
        kind: w.kinds[row.kind],
        name: row.kind === "automation" ? (w.automations[row.label] ?? w.kinds.automation) : row.label || w.unnamed,
        value: row.minor,
        valueText: formatAmount(row.minor, currency, lang),
        sub: countTv(w.orders, row.orders, { n: formatCount(row.orders, lang) }),
      }))}
    />
  );
}

export type RaceLine = { key: string; kind: string; name: string; value: number; valueText: string; sub: string };

/** A race of up to six rows, longest bar first; rows keep their place in the DOM (by key) and move by `top`, so one overtaking another slides past it. */
export function RacePanel({ title, quiet, rows }: { title: string; quiet: string; rows: RaceLine[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const ordered = [...rows].sort((a, b) => a.key.localeCompare(b.key));
  return (
    <div className="tv-panel">
      <div className="tv-panel-head">
        <span className="tv-title">{title}</span>
      </div>
      <div className="tv-race">
        {rows.length === 0 ? <div className="tv-quiet">{quiet}</div> : null}
        {ordered.map((row) => {
          const rank = rows.indexOf(row);
          return (
            <div key={row.key} className="tv-race-row" style={{ top: rank * 26 }}>
              <span className="tv-race-rank tv-num">{rank + 1}</span>
              <span className="tv-race-kind">{row.kind}</span>
              <span className="tv-race-name">{row.name}</span>
              <div className="tv-race-track">
                <div className={`tv-race-fill${rank === 0 ? " tv-lead" : ""}`} style={{ width: `${((row.value / max) * 100).toFixed(1)}%` }} />
              </div>
              <span className="tv-race-money tv-num">{row.valueText}</span>
              <span className="tv-race-orders tv-num">{row.sub}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The running line at the bottom: the day's facts. */
function Ticker({ figures, words: w, lang }: { figures: BoardFigures; words: TvWords; lang: TvLang }) {
  const money = (minor: number) => formatAmount(minor, figures.currency, lang);
  const best = figures.day.hours.reduce((at, v, i, all) => (v > all[at] ? i : at), 0);
  const facts: [string, string][] = [
    [w.salesToday, money(figures.day.minor)],
    [w.week, money(figures.week.minor)],
    [w.month, money(figures.month.minor)],
    [w.year, money(figures.year.minor)],
    ...(figures.day.minor > 0 ? ([[`${String(best).padStart(2, "0")}:00`, money(figures.day.hours[best])]] as [string, string][]) : []),
    [w.list, `${formatCount(figures.list.subscribers, lang)} ${w.subscribers}`],
    ...(figures.pipeline ? ([[w.stages.deliveredToday, formatCount(figures.pipeline.deliveredToday, lang)]] as [string, string][]) : []),
    ...(figures.race[0] ? ([[w.race, `${figures.race[0].kind === "automation" ? (w.automations[figures.race[0].label] ?? w.kinds.automation) : figures.race[0].label || w.unnamed}`]] as [string, string][]) : []),
  ];
  return <TickerRun facts={facts} />;
}

/** The running line at the bottom: facts, twice over so the loop never shows a seam. */
export function TickerRun({ facts }: { facts: [string, string][] }) {
  const run = [...facts, ...facts];
  return (
    <div className="tv-ticker" aria-hidden="true">
      <div className="tv-ticker-run tv-num">
        {run.map(([k, v], i) => (
          <span key={i}>
            <b>{k}</b>
            {v}
          </span>
        ))}
      </div>
    </div>
  );
}

const CONFETTI = (() => {
  const random = seeded(7);
  return Array.from({ length: 56 }, (_, i) => ({
    x: (random() * 100).toFixed(1),
    w: 8 + Math.round(random() * 8),
    h: 12 + Math.round(random() * 10),
    d: (3 + random() * 3).toFixed(2),
    delay: (-random() * 6).toFixed(2),
    c: ["var(--accent)", "var(--hot)", "var(--good)", "var(--text)"][i % 4],
  }));
})();

/** Confetti over the board, and what is celebrated. */
export function Party({ text, amount }: { text: string; amount: boolean }) {
  return (
    <div className="tv-party" role="status">
      {CONFETTI.map((c, i) => (
        <span
          key={i}
          className="tv-confetti"
          aria-hidden="true"
          style={{ left: `${c.x}%`, width: c.w, height: c.h, background: c.c, animationDuration: `${c.d}s`, animationDelay: `${c.delay}s` }}
        />
      ))}
      <div className="tv-party-card">
        <div className={`tv-party-amount${amount ? " tv-num" : ""}`}>{text}</div>
      </div>
    </div>
  );
}
