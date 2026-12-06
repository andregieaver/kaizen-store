import { askedAlert } from "@/lib/briefing-actions";
import { Check } from "lucide-react";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AfterSaleNote } from "@/components/admin/after-sale-gate";
import { BriefingOffer } from "@/components/admin/briefing-offer";
import { StoreDraftsSection } from "@/components/admin/store-drafts-section";
import { AdminTextScope } from "@/components/admin/admin-text";
import { BasicViewHint } from "@/components/admin/admin-view";
import { DemoContentCard } from "@/components/admin/demo-content-card";
import { WorkspaceHome } from "@/components/admin/workspace-home";
import { HomeAnalyticsAlerts, HomeAnalyticsAlertsFallback } from "@/components/admin/analytics/home-alerts";
import { StaffAlertsFailed } from "@/components/admin/notifications/staff-alerts-failed";
import { AskCard } from "@/components/admin/home/ask-card";
import { DotChip, HomeCard, HomeColumns, HomeHeader, HomeSlot, Initials, LinkRow, MilestoneTrack, NextUp, Pictures, ProgressRing, WeekBars } from "@/components/admin/home/home-parts";
import { AdminLink, Chip } from "@/components/admin/ui";
import { CARD_CLASS } from "@/components/admin/ui/card";
import { countWords, fillWords } from "@/lib/admin-fill";
import { docsUrl } from "@/lib/docs-host";
import { barHeights, firstName, homeSummary, milestoneTrack, partOfDay, weekChip, whenWords, withoutStoreName } from "@/lib/home";
import { formatMoney } from "@/lib/money";
import { orderPreviews, ordersToSend, paidOrderCount, weekSales } from "@/server/home";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { attentionFor, hidden } from "@/lib/control-center";
import { demoTotal, demoWords } from "@/lib/demo-content";
import { featureOn } from "@/lib/store-features";
import { memberCan, requireMemberAny } from "@/server/permissions";
import { adminSignalsFor } from "@/server/admin-signals";
import { AdminUseChoice } from "@/components/admin/admin-use-choice";
import { ADMIN_USE_WORDS } from "@/lib/admin-words/admin-use";
import { STORE_INCIDENTS_WORDS } from "@/lib/admin-words/store-incidents";
import { storeIncidents } from "@/server/store-incidents";
import { storeHomeReads } from "@/server/admin-screens";
import { KEEP_PARAM } from "@/lib/store-switch";
import { keptPageFor } from "@/server/store-switch";
import { demoContent } from "@/server/demo-content";
import { latestDreamRun } from "@/server/dream-factory";
import { platformModes } from "@/server/stripe";

import { removeDemoContentAction } from "./demo-actions";
import { shopifyClosedAction } from "./settings/moving/actions";
import { MoveWatchCard } from "@/components/admin/moving/move-watch-card";
import { TodayCard } from "@/components/admin/activities/today-card";
import { activityDoneAction } from "./deals/activity-actions";
import { dismissBriefingAction, turnOnBriefingAction } from "./settings/notifications/staff/actions";
import { dealsOn } from "@/lib/extensions";
import { areaTexts } from "@/lib/admin-area";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import { HOME_WORDS } from "@/lib/admin-words/home";
import { HOME_DRAFTS_WORDS } from "@/lib/admin-words/home-drafts";
import { NOTIFICATIONS_WORDS } from "@/lib/admin-words/notifications";
import { firstOpenStep, setupStepsFor, type SetupStepId } from "@/lib/setup-steps";

type Props = PageProps<"/admin/[store]">;

/** The demo content card (bloat review step 2.32): its read runs inside the page's Suspense, after the figures are shown. */
async function DemoSection({ storeId, storeSlug, locale, words }: { storeId: string; storeSlug: string; locale: string; words: (typeof HOME_WORDS)["en"]["demo"] }) {
  const demo = await demoContent(storeId, locale);
  const demoSummary =
    demo && demoTotal(demo.counts) > 0
      ? { words: demoWords(demo.counts, words), items: demo.items.map(({ noun, title }) => ({ noun, title })), changed: demo.changed.map(({ noun, title }) => ({ noun, title })) }
      : null;
  return <DemoContentCard summary={demoSummary} action={removeDemoContentAction.bind(null, storeSlug)} words={words} />;
}

export default async function AdminOverview({ params, searchParams }: Props) {
  const current = await requireMemberAny((await params).store);
  const { account, store } = current;
  // Switched here from another store's page (D873, `switchHref()`): that page here when the person can open it and it is no record, else Home
  // at its own address. Read before anything of Home's, so the hop costs one membership read.
  const kept = (await searchParams)[KEEP_PARAM];
  if (kept !== undefined) redirect(keptPageFor(current, kept) ?? `/admin/${store.slug}`);
  // A standalone account's workspace (D748 E7) has no store to set up: its Home is its extensions, the AI manager and Add to your account.
  if (store.workspace) return <WorkspaceHome store={store} owner={memberCan(current, "owner")} words={HOME_WORDS[adminLangOf(account.adminLocale)].workspace} now={new Date()} />;
  const owner = memberCan(current, "owner");
  // A store its owner has not opened yet (D937): Home is the way to opening it, and the wizard is one press from here, so *Leave setup*
  // leads somewhere. A store template (D175) is never opened.
  const opening = !store.setupCompletedAt && !store.starter && owner;
  if (opening) {
    // A store the Dream Factory is building (D409) opens on its run.
    const dream = await latestDreamRun(store.id);
    if (dream && dream.status !== "stopped") redirect(`/admin/${store.slug}/dream-factory`);
  }

  const lang = adminLangOf(account.adminLocale);
  const locale = ADMIN_LANG_FACTS[lang].locale;
  const words = HOME_WORDS[lang];
  const { store: h } = words;
  const statuses = COMMON_WORDS[lang].orderStatus;
  const { progress, center } = await storeHomeReads(current);
  const figures = center.stores[0];
  const attention = figures ? attentionFor([figures], undefined, words.attention) : [];
  const base = `/admin/${store.slug}`;
  // After the member is known, so the clock is read in a request (the page is not prerendered).
  const now = new Date();
  // A website (D178 step 5: the online shop off) sells nothing: no sales figures, latest orders or selling steps to set up.
  const selling = featureOn(store, "shop");
  const steps = [
    { key: "details" as const, done: progress.details, label: h.steps.details, step: "details" },
    { key: "countries" as const, done: progress.countries, label: selling ? h.steps.countriesSold : h.steps.countries, step: "countries" },
    ...(selling
      ? [
          { key: "shipping" as const, done: progress.shipping, label: h.steps.shipping, href: "settings/shipping" },
          { key: "checkout" as const, done: progress.paymentsOn, label: h.steps.checkout, href: "settings/payments" },
          // Real payments only once Kaizen itself is live; test payments need no setup.
          ...(platformModes().includes("live")
            ? [{ key: "stripe" as const, done: progress.payments, label: h.steps.stripe, href: "settings/payments" }]
            : []),
        ]
      : []),
    // Kaizena Flow's own store has no plan (D466).
    ...(store.house ? [] : [{ key: "plan" as const, done: progress.plan, label: h.steps.plan, href: "billing" }]),
    ...(selling
      ? [
          {
            key: "products" as const,
            done: progress.products,
            label: progress.counts.demoProducts > 0 ? h.steps.replaceDemo : h.steps.products,
            step: "products",
          },
        ]
      : []),
  ];
  const remaining = steps.filter((s) => !s.done).length;

  // The redesigned Home (admin redesign round 1, `docs/audits/admin-redesign-round-1.md`): a greeting and one sentence, the one next step,
  // the week as a picture, what needs a look, milestones; every card it had before is kept, lower down or in the aside.
  const t = words.today;
  const salesHidden = !figures || hidden(figures, "sales");
  const ordersVisible = selling && memberCan(current, "orders:read") && !salesHidden;
  const [week, toSendIds, latestPreviews, orderCount] = ordersVisible
    ? await Promise.all([
        weekSales(store.id, store.timeZone, now),
        ordersToSend(store.id, 100),
        orderPreviews(store.id, center.latest.slice(0, 5).map((o) => o.id)),
        paidOrderCount(store.id),
      ])
    : [null, [] as string[], [], 0];
  const packPreviews = toSendIds.length > 0 ? await orderPreviews(store.id, toSendIds.slice(0, 4)) : [];
  const toSend = figures?.toSend ?? 0;
  const show = (minor: number, currency: string) => formatMoney(minor, currency, locale, { decimals: "hide_whole" });
  const weekTotal = week ? week.days.reduce((sum, d) => sum + d.total, 0) : 0;
  const priorTotal = week ? week.prior.reduce((sum, d) => sum + d.total, 0) : 0;
  const weekOrders = week ? week.days.reduce((sum, d) => sum + d.orders, 0) : 0;
  const priorOrdersCount = week ? week.prior.reduce((sum, d) => sum + d.orders, 0) : 0;
  const summary = store.setupCompletedAt
    ? homeSummary({ toSend: ordersVisible ? toSend : 0, week: weekTotal, prior: priorTotal, amount: week ? show(weekTotal, week.currency) : null }, t, locale)
    : { lead: null, rest: "" };
  const name = firstName(account.name);
  const greeting = name ? fillWords(t.greeting[partOfDay(now, store.timeZone)], { name }) : store.name;
  const dateText = now.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: store.timeZone });
  // The *Today* card lists the day's calls, meetings and tasks itself (S3, D468), as the pack card does the orders to send.
  const todayShown = Boolean(store.setupCompletedAt) && dealsOn(store) && memberCan(current, "customers:read");
  const needs = attention
    .filter((item) => !(toSend > 0 && item.kind === "to_send"))
    .filter((item) => !(todayShown && (item.kind === "activities_overdue" || item.kind === "activities_today")))
    .map((item) => ({ ...item, text: withoutStoreName(item.text, store.name) }));
  const nextStep = steps.find((s) => !s.done);
  const stepHref = (step: (typeof steps)[number]) => `${base}/${"href" in step ? step.href : `setup/${step.step}`}`;
  // A store that sells and has had no sale yet, with steps left, opens on its path to opening (the first week).
  const firstWeek = Boolean(store.setupCompletedAt && owner && selling && remaining > 0 && orderCount === 0 && !salesHidden);
  const dayName = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" });
  const heights = week ? barHeights(week.days.map((d) => d.total), week.prior.map((d) => d.total), 160) : null;
  const chip = week ? weekChip(weekTotal, priorTotal, t, locale) : null;
  const milestones = milestoneTrack(orderCount);
  const docs = (path: string) => docsUrl(`owners/${path}`, lang === "nb" ? "nb" : "en");

  const nextUp =
    ordersVisible && toSend > 0 ? (
      <NextUp
        eyebrow={t.nextUp}
        title={countWords(toSend, t.packTitle)}
        text={[
          toSend === packPreviews.length ? countWords(packPreviews.reduce((sum, o) => sum + o.items, 0), t.packItems) : "",
          packPreviews[0] ? fillWords(t.oldest, { when: whenWords(packPreviews[0].placedAt, now, store.timeZone, t.when) }) : "",
        ]
          .filter(Boolean)
          .join(" ")}
        action={{ href: `${base}/orders?show=to-send`, label: t.startPacking }}
        second={{ href: `${base}/orders/packing-slips?ids=${toSendIds.join(",")}`, label: t.packingSlips, print: true }}
      >
        {/* On a phone (round 6, D620): the orders as rows, oldest first, two shown and the rest by name. */}
        <ul className="flex flex-col sm:hidden">
          {packPreviews.slice(0, 2).map((order) => {
            const when = whenWords(order.placedAt, now, store.timeZone, t.when);
            const waiting = when !== t.when.today;
            return (
              <li key={order.id} className="border-b border-line">
                <AdminLink href={`${base}/orders/${order.id}`} className="flex min-h-14 items-center gap-3 py-1.5">
                  <Pictures lines={order.lines} size={36} max={1} moreWord={(n) => fillWords(t.more, { n })} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-body text-ink">{order.name ?? `#${order.number}`}</span>
                    <span className={`text-caption ${waiting ? "text-warning-text" : "text-muted"}`}>
                      {[fillWords(waiting ? t.waitingSince : t.placed, { when }), countWords(order.items, t.items)].join(" · ")}
                    </span>
                  </span>
                </AdminLink>
              </li>
            );
          })}
          {packPreviews.length > 2 && (
            <li className="flex min-h-10 items-center text-caption text-muted">
              {fillWords(t.andOthers, { names: packPreviews.slice(2).map((o) => o.name ?? `#${o.number}`).join(", ") })}
              {toSend > packPreviews.length ? ` ${fillWords(t.more, { n: toSend - packPreviews.length })}` : ""}
            </li>
          )}
        </ul>
        <ul className="hidden gap-3 sm:grid [grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr))]">
          {packPreviews.map((order) => {
            const when = whenWords(order.placedAt, now, store.timeZone, t.when);
            const waiting = when !== t.when.today;
            return (
              <li key={order.id}>
                <AdminLink href={`${base}/orders/${order.id}`} className="flex h-full flex-col gap-3 rounded-card bg-sunken p-3.5 hover:ring-1 hover:ring-edge">
                  <Pictures lines={order.lines} moreWord={(n) => fillWords(t.more, { n })} />
                  <span className="flex flex-col">
                    <span className="text-body-strong text-ink">{order.name ?? `#${order.number}`}</span>
                    <span className="text-caption text-muted">{[order.city, countWords(order.items, t.items)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className={`flex items-center gap-1.5 text-caption ${waiting ? "text-warning-text" : "text-muted"}`}>
                    {waiting && <span aria-hidden className="size-1.5 rounded-pill bg-warning-solid" />}
                    {fillWords(waiting ? t.waitingSince : t.placed, { when })}
                  </span>
                </AdminLink>
              </li>
            );
          })}
        </ul>
      </NextUp>
    ) : owner && nextStep ? (
      <NextUp
        eyebrow={t.nextUp}
        title={t.first.steps[nextStep.key].title}
        text={t.first.steps[nextStep.key].text}
        action={{ href: stepHref(nextStep), label: t.first.steps[nextStep.key].action }}
      />
    ) : needs[0] ? (
      <NextUp eyebrow={t.nextUp} title={needs[0].text} action={{ href: needs[0].href, label: needs[0].action }} />
    ) : (
      <NextUp
        eyebrow={t.nextUp}
        title={t.caughtUp}
        text={t.caughtUpText}
        action={selling && memberCan(current, "products:write") ? { href: `${base}/products/new`, label: t.addProduct } : undefined}
      />
    );
  const restNeeds = nextUp && !(ordersVisible && toSend > 0) && !(owner && nextStep) ? needs.slice(1) : needs;

  const setupCard = remaining > 0 && owner && nextStep && (
    <section aria-label={h.finish} className={`${CARD_CLASS} flex items-center gap-3.5 p-5`}>
      <ProgressRing done={steps.length - remaining} total={steps.length} label={fillWords(t.setupDone, { done: steps.length - remaining, total: steps.length })} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-strong text-ink">{t.setup}</span>
        <span className="text-caption text-ink-2">{fillWords(t.setupNext, { step: nextStep.label })}</span>
      </span>
      <AdminLink href={stepHref(nextStep)} className="text-body text-brand-text hover:underline">
        {t.continue} ›
      </AdminLink>
    </section>
  );

  const needsCard = store.setupCompletedAt && (
    <HomeCard title={t.needs} compact>
      {restNeeds.length === 0 ? (
        <p className="text-body text-muted">{selling ? h.nothingShop : h.nothing}</p>
      ) : (
        <ul className="flex flex-col">
          {restNeeds.slice(0, 6).map((item, i) => (
            <LinkRow
              className={i >= 3 ? "max-sm:hidden" : undefined}
              key={`${item.href}-${item.text}`}
              href={item.href}
              start={
                <span aria-hidden className={`size-2 shrink-0 rounded-pill ${item.urgent ? "bg-danger-solid" : "bg-warning-solid"}`} />
              }
              title={<span className="whitespace-normal">{item.text}</span>}
              end={<span className="shrink-0 text-body text-brand-text">{item.action} ›</span>}
            />
          ))}
        </ul>
      )}
      {/* On a phone (D620): three shown, the rest one press away. */}
      {restNeeds.length > 3 && (
        <details className="sm:hidden">
          <summary className="flex min-h-11 cursor-pointer list-none items-center text-body text-ink-2 [&::-webkit-details-marker]:hidden">
            {countWords(Math.min(restNeeds.length, 6) - 3, t.moreCount)}
          </summary>
          <ul className="flex flex-col">
            {restNeeds.slice(3, 6).map((item) => (
              <LinkRow
                key={`${item.href}-${item.text}`}
                href={item.href}
                start={<span aria-hidden className={`size-2 shrink-0 rounded-pill ${item.urgent ? "bg-danger-solid" : "bg-warning-solid"}`} />}
                title={<span className="whitespace-normal">{item.text}</span>}
                end={<span className="shrink-0 text-body text-brand-text">{item.action} ›</span>}
              />
            ))}
          </ul>
        </details>
      )}
    </HomeCard>
  );

  const weekCard = week && heights && chip && (
    <section aria-labelledby="week-heading" className={`${CARD_CLASS} flex flex-col gap-5 p-6 sm:p-7`}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="flex flex-col gap-1.5">
          <h2 id="week-heading" className="text-title text-ink">
            {t.week}
          </h2>
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="text-metric-lg text-ink">{show(weekTotal, week.currency)}</span>
            <span className={`inline-flex h-6.5 items-center rounded-pill px-2.5 text-caption ${chip.good === true ? "bg-positive-soft text-positive-text" : chip.good === false ? "bg-warning-soft text-warning-text" : "bg-neutral-soft text-neutral-text"}`}>
              {chip.text}
            </span>
          </div>
          <span className="text-caption text-muted">{fillWords(t.weekSub, { amount: show(priorTotal, week.currency) })}</span>
        </div>
        <p className="text-caption text-ink-2 sm:hidden">{countWords(weekOrders, t.weekOrders)}</p>
        <dl className="flex gap-8 max-sm:hidden">
          <div className="flex flex-col gap-0.5">
            <dt className="text-caption text-muted">{t.orders}</dt>
            <dd className="text-metric text-ink">{weekOrders}</dd>
            <dd className="text-caption text-muted">{fillWords(t.lastWeek, { value: priorOrdersCount })}</dd>
          </div>
          {weekOrders > 0 && (
            <div className="flex flex-col gap-0.5">
              <dt className="text-caption text-muted">{t.averageOrder}</dt>
              <dd className="text-metric text-ink">{show(Math.round(weekTotal / weekOrders), week.currency)}</dd>
              {priorOrdersCount > 0 && <dd className="text-caption text-muted">{fillWords(t.lastWeek, { value: show(Math.round(priorTotal / priorOrdersCount), week.currency) })}</dd>}
            </div>
          )}
        </dl>
      </div>
      <div className="max-sm:hidden">
      <WeekBars
        heights={heights.days}
        priorHeights={heights.prior}
        dayNames={week.days.map((d, i) => (i === week.days.length - 1 ? t.todayLabel : dayName(d.day)))}
        todayAmount={show(week.days[week.days.length - 1].total, week.currency)}
        label={fillWords(t.chartLabel, { amount: show(week.days[week.days.length - 1].total, week.currency) })}
        keys={{ now: t.thisWeekKey, before: t.lastWeekKey }}
        link={memberCan(current, "analytics:read") ? { href: `${base}/analytics`, label: t.openAnalytics } : undefined}
      />
      </div>
      {/* On a phone (D620): seven small bars beside the figure; the full chart is in Analytics. */}
      <div className="flex items-end justify-between gap-3 sm:hidden">
        <span aria-hidden className="flex h-11 items-end gap-1">
          {heights.days.map((height, i) => (
            <span key={i} style={{ height: `${Math.max(2, Math.round((height / 160) * 44))}px` }} className={`w-2 rounded-sm ${i === heights.days.length - 1 ? "bg-brand" : "bg-ink"}`} />
          ))}
        </span>
        {memberCan(current, "analytics:read") && (
          <AdminLink href={`${base}/analytics`} className="text-body text-brand-text hover:underline">
            {t.openAnalytics} ›
          </AdminLink>
        )}
      </div>
    </section>
  );

  const latestCard = ordersVisible && center.latest.length > 0 && (
    <HomeCard title={t.latest} link={{ href: `${base}/orders`, label: t.allOrders }}>
      <ul className="flex flex-col">
        {center.latest.slice(0, 5).map((order) => {
          const preview = latestPreviews.find((p) => p.id === order.id);
          const toSendNow = order.status === "paid";
          return (
            <LinkRow
              key={order.id}
              href={`${base}/orders/${order.id}`}
              start={<Initials name={order.name ?? order.number} strong={toSendNow} />}
              title={order.name ?? `#${order.number}`}
              sub={[whenWords(order.placedAt, now, store.timeZone, t.when), preview?.city].filter(Boolean).join(" · ")}
              end={
                <span className="flex shrink-0 items-center gap-3">
                  {preview && <span className="hidden sm:block"><Pictures lines={preview.lines} size={32} max={2} moreWord={(n) => fillWords(t.more, { n })} /></span>}
                  <Chip signal={toSendNow ? "warning" : order.status === "fulfilled" || order.status === "closed" ? "positive" : undefined}>
                    {statuses[order.status as keyof typeof statuses] ?? order.status}
                  </Chip>
                  <span className="w-24 text-right text-body text-ink tabular-nums">{show(order.totalMinor, order.currency)}</span>
                </span>
              }
            />
          );
        })}
      </ul>
    </HomeCard>
  );

  const milestoneCard = ordersVisible && orderCount > 0 && (
    <HomeCard title={t.milestones} compact>
      <p className="flex items-baseline gap-2">
        <span className="text-metric text-ink">{orderCount.toLocaleString(locale)}</span>
        <span className="text-body text-ink-2">{countWords(orderCount, t.ordersSoFar)}</span>
      </p>
      <MilestoneTrack
        share={milestones.share}
        marks={milestones.marks}
        label={milestones.next ? fillWords(t.toNext, { n: milestones.next - orderCount, target: milestones.next }) : t.allReached}
        firstSale={t.firstSale}
      />
      <p className="text-caption text-muted">{milestones.next ? fillWords(t.toNext, { n: milestones.next - orderCount, target: milestones.next }) : t.allReached}</p>
    </HomeCard>
  );

  const askCard = owner && store.status === "active" && (
    <AskCard title={t.ask} placeholder={t.askPlaceholder} asks={t.asks} />
  );

  // What the store template brought and the owner has not changed (`docs/theme-showcase-phase-1.md` step 4b): read after the page is shown.
  const demoCard = owner && (
    <Suspense fallback={null}>
      <DemoSection storeId={store.id} storeSlug={store.slug} locale={store.localization.locales[0] ?? "en"} words={words.demo} />
    </Suspense>
  );

  // The way to a goal as numbered steps with the one to do now (the first week's, and before it the way to opening, D937).
  type PathStep = { key: string; short: string; done: boolean };
  const pathOf = (list: PathStep[], at: number, now: { title: string; text: string; href: string; action: string }) => {
    const doneCount = list.filter((step) => step.done).length;
    return (
      // Guide's welcome points here as the store's to-do list (D909), as it points at the next step's card once the store is set up.
      <section aria-labelledby="path-step" data-guide="todo" className={`${CARD_CLASS} flex flex-col gap-7 p-6 sm:p-7`}>
        <ol className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(96px,100%),1fr))]">
          {list.map((step, i) => {
            const current = i === at;
            return (
              <li key={step.key} aria-current={current ? "step" : undefined} className="flex flex-col items-center gap-2.5 text-center">
                <span
                  className={`flex size-12 items-center justify-center rounded-pill ${step.done ? "bg-brand text-brand-ink" : current ? "bg-inverse text-inverse-ink ring-6 ring-brand-soft" : "bg-sunken text-ink-2"}`}
                >
                  {step.done ? <Check aria-hidden className="size-5" /> : <span className="text-body-strong">{i + 1}</span>}
                </span>
                <span className={`text-caption ${current ? "font-medium text-ink" : "text-ink-2"}`}>
                  <span className="sr-only">{step.done ? h.done : h.toDo}</span>
                  {step.short}
                </span>
              </li>
            );
          })}
        </ol>
        <div role="img" aria-label={fillWords(t.setupDone, { done: doneCount, total: list.length })} className="relative -mt-3 h-1.5 rounded-pill bg-sunken">
          <span style={{ width: `${Math.round((doneCount / list.length) * 100)}%` }} className="absolute inset-y-0 left-0 rounded-pill bg-brand" />
        </div>
        <div className="flex flex-col gap-2.5 rounded-card bg-sunken p-6 sm:p-7">
          <p className="text-eyebrow text-muted uppercase">{fillWords(t.first.stepOf, { n: at + 1, total: list.length })}</p>
          <h2 id="path-step" className="text-metric text-ink">
            {now.title}
          </h2>
          <p className="max-w-xl text-body-lg text-ink-2">{now.text}</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <AdminLink href={now.href} className="inline-flex h-11 items-center gap-2 rounded-pill bg-brand px-5 text-body-strong text-brand-ink hover:bg-brand-hover">
              {now.action} →
            </AdminLink>
          </div>
        </div>
      </section>
    );
  };

  const firstWeekPath =
    firstWeek &&
    nextStep &&
    pathOf(
      steps.map((step) => ({ key: step.key, short: t.first.steps[step.key].short, done: step.done })),
      steps.indexOf(nextStep),
      { title: t.first.steps[nextStep.key].title, text: t.first.steps[nextStep.key].text, href: stepHref(nextStep), action: t.first.steps[nextStep.key].action },
    );

  // The setup wizard's words (D937): its steps' names, and what Home says on the way to opening and in the first week after. Loaded only
  // then, so the Home of a store that is up and running reads no setup words (`admin-text-reach.scan.test.ts` counts what is imported at start).
  const wizardWords = opening || firstWeek ? (await import("@/lib/admin-words/setup")).SETUP_WORDS[lang] : null;
  // Before the store is open: the wizard's own steps, the first one not done marked, and one press into the wizard where it resumes.
  const wizard = opening ? setupStepsFor(store) : [];
  const wizardNames = wizardWords?.steps;
  const wizardAt = wizard.findIndex((step) => step.id === firstOpenStep(store, progress));
  const wizardDone = (id: SetupStepId) => id !== "launch" && progress[id];
  const openingPath =
    wizardWords &&
    wizardNames &&
    opening &&
    wizardAt >= 0 &&
    pathOf(
      wizard.map((step) => ({ key: step.id, short: step.id === "countries" && !selling ? wizardNames.countriesWebsite : wizardNames[step.id], done: wizardDone(step.id) })),
      wizardAt,
      {
        title: wizard[wizardAt].id === "countries" && !selling ? wizardNames.countriesWebsite : wizardNames[wizard[wizardAt].id],
        text: wizardWords.home.steps[wizard[wizardAt].id],
        href: `${base}/setup`,
        // Started once the owner has answered something themselves; the country and the demo products came with the store.
        action: progress.features || progress.details ? wizardWords.home.continue : wizardWords.home.start,
      },
    );

  const afterCards = (firstWeek || (opening && selling)) && (
    <section aria-label={t.first.after.title} className="grid gap-4 sm:grid-cols-3">
      {(["buy", "hear", "money"] as const).map((key) => (
        <div key={key} className={`${CARD_CLASS} flex flex-col gap-2 p-5`}>
          <span className="text-body-strong text-ink">{t.first.after[key].title}</span>
          <span className="text-caption leading-relaxed text-ink-2">{t.first.after[key].text}</span>
        </div>
      ))}
    </section>
  );

  const firstWeekAside = (firstWeek || opening) && (
    <>
      {!store.starter && (
        <section aria-label={t.first.describe} className="flex flex-col gap-2.5 rounded-card bg-insight-soft p-5">
          <h2 className="text-body-strong text-insight-text">{t.first.describe}</h2>
          <p className="text-body text-ink">{t.first.describeText}</p>
          <AdminLink href={`${base}/dream-factory`} className="inline-flex h-10 items-center justify-center rounded-pill bg-inverse px-4 text-body text-inverse-ink hover:opacity-90">
            {t.first.describeButton}
          </AdminLink>
        </section>
      )}
      <HomeCard title={t.first.learn} compact>
        <ul className="flex flex-col">
          {(
            [
              ["product", "getting-started/your-first-product"],
              ["vat", "markets-and-tax/vat"],
              ["around", "getting-started/find-your-way"],
            ] as const
          ).map(([key, path]) => (
            <li key={key} className="border-t border-line first:border-t-0">
              <a href={docs(path)} className="flex min-h-11 items-center justify-between gap-3 py-2 text-body text-ink hover:underline">
                {t.first.articles[key]}
                <span aria-hidden className="text-muted">↗</span>
              </a>
            </li>
          ))}
        </ul>
      </HomeCard>
    </>
  );

  // Heatmaps and recordings of how owners use the admin (D895 phase 3b): an owner is asked once, about their own use, while it is open.
  // And the problems Kaizena Flow saw on this store in the last 14 days (D895 IA-18), for its owner only.
  const [adminUse, incidents] = owner ? await Promise.all([adminSignalsFor(account.id), storeIncidents(store.id, now)]) : [null, []];
  const iw = STORE_INCIDENTS_WORDS[lang];
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "long", timeZone: store.timeZone });
  // How the admin is used (D895 phase 3b), asked once: first on the page, but under the way to the first sale while that is the page's job, and
  // not before the store is open (D937).
  const adminUseAsk = adminUse?.eligible && adminUse.choice === null && !opening && (
    <AdminUseChoice words={ADMIN_USE_WORDS[lang]} lang={lang} from={base} choice={null} />
  );
  return (
    // Before the store is open Guide keeps quiet here (D937): its welcome waits for the opened store's Home.
    <div className="flex flex-col gap-6" data-guide-quiet={opening ? "" : undefined}>
      {!firstWeek && adminUseAsk}
      {incidents.length > 0 && (
        <section aria-label={iw.title} className={`${CARD_CLASS} flex flex-col gap-2 p-5`}>
          <h2 className="text-body-strong text-ink">{iw.title}</h2>
          <p className="text-sm text-ink-2">{iw.lead}</p>
          <ul className="flex flex-col">
            {incidents.map((i, n) => (
              <li key={n} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-line py-2 first:border-t-0">
                <span className="text-sm text-ink">
                  {iw.areas[i.area]}
                  <span className="block text-caption text-muted">
                    {fillWords(iw.seen, { date: day(i.firstSeenAt) })}
                    {i.occurrences > 1 ? ` · ${fillWords(iw.times, { n: i.occurrences })}` : ""}
                  </span>
                </span>
                <Chip signal={i.state === "fixing" ? "warning" : "positive"}>
                  {i.state === "fixing" ? iw.fixing : fillWords(i.state === "watching" ? iw.watching : iw.fixed, { date: i.fixedAt ? day(i.fixedAt) : "" })}
                </Chip>
              </li>
            ))}
          </ul>
        </section>
      )}
      <HomeHeader
        eyebrow={fillWords(t.eyebrow, { date: dateText })}
        title={
          opening
            ? name
              ? fillWords(t.first.title, { name, store: store.name })
              : fillWords(t.first.titlePlain, { store: store.name })
            : firstWeek && wizardWords
              ? name
                ? fillWords(wizardWords.home.openTitle, { name, store: store.name })
                : fillWords(wizardWords.home.openTitlePlain, { store: store.name })
              : greeting
        }
        lead={firstWeek || opening ? null : summary.lead}
        rest={opening ? t.first.text : firstWeek && wizardWords ? wizardWords.home.openText : summary.rest}
        chips={
          <>
            {store.setupCompletedAt ? <DotChip tone="positive">{t.open}</DotChip> : <DotChip tone="warning">{h.notOpenYet}</DotChip>}
            {selling && store.paymentsTest && <DotChip tone="neutral">{t.testPayments}</DotChip>}
          </>
        }
      />
      {!store.setupCompletedAt && !opening && (
        <p role="status" className="text-body text-muted">
          {h.notOpenText}
        </p>
      )}
      {/* A store drafted from one description (D351): its drafts, or the form while it is being set up; read after the page is shown. */}
      {memberCan(current, "website:write") && (
        <AdminTextScope texts={areaTexts(lang, { homeDrafts: HOME_DRAFTS_WORDS })}>
          <Suspense fallback={null}>
            <StoreDraftsSection storeId={store.id} storeSlug={store.slug} offerStart={!store.setupCompletedAt} />
          </Suspense>
        </AdminTextScope>
      )}
      {/* A website keeps Orders out of the menu, but reachable while an order can still be withdrawn from or returned (D178 step 5). */}
      <AfterSaleNote store={store} />
      <HomeColumns
        main={
          <>
            <HomeSlot at={1}>{opening ? openingPath : firstWeek ? firstWeekPath : store.setupCompletedAt ? nextUp : null}</HomeSlot>
            <HomeSlot at={2}>{firstWeek || opening ? afterCards : weekCard}</HomeSlot>
            {/* Today's calls, meetings and tasks (S3, D468), the viewer's or the team's: read after the page is shown. */}
            <HomeSlot at={7}>
            {todayShown && (
              <Suspense fallback={null}>
                <TodayCard
                  member={current}
                  team={(await searchParams).today === "team"}
                  lang={lang}
                  done={memberCan(current, "customers:write") ? (id, done) => activityDoneAction.bind(null, store.slug, id, done) : null}
                />
              </Suspense>
            )}
            </HomeSlot>
            <HomeSlot at={8} phone={false}>{latestCard}</HomeSlot>
            {/* What Analytics found: its own reports are read after the page is shown, and a failure leaves it out. */}
            <HomeSlot at={4}>
            {store.setupCompletedAt && selling && memberCan(current, "analytics:read") && (
              <Suspense fallback={<HomeAnalyticsAlertsFallback />}>
                <HomeAnalyticsAlerts store={store} base={base} now={now} lang={lang} ask={askedAlert((await searchParams).ask)} />
              </Suspense>
            )}
            </HomeSlot>
            {/* The 14 days after a move from Shopify (D445 step 7c): the owner's card, read after the page is shown. */}
            <HomeSlot at={7}>
            {store.setupCompletedAt && owner && (
              <Suspense fallback={null}>
                <MoveWatchCard member={current} lang={lang} close={shopifyClosedAction.bind(null, store.slug)} />
              </Suspense>
            )}
            </HomeSlot>
            {/* Staff alerts that gave up after their tries (D238): the owner's to look at, read after the page is shown. */}
            <HomeSlot at={3}>
            {store.setupCompletedAt && selling && memberCan(current, "owner") && (
              <Suspense fallback={null}>
                <StaffAlertsFailed storeId={store.id} href={`${base}/settings/notifications/staff`} words={NOTIFICATIONS_WORDS[lang]} />
              </Suspense>
            )}
            </HomeSlot>
          </>
        }
        aside={
          <>
            <HomeSlot at={5}>{firstWeek || opening ? firstWeekAside : setupCard}</HomeSlot>
            <HomeSlot at={3}>{!firstWeek && needsCard}</HomeSlot>
            <HomeSlot at={6}>{!firstWeek && !opening && askCard}</HomeSlot>
            <HomeSlot at={8} phone={false}>{!firstWeek && milestoneCard}</HomeSlot>
            <HomeSlot at={7}>{demoCard}</HomeSlot>
          </>
        }
      />
      {firstWeek && adminUseAsk}
      {/* On a phone (D620) these have their places one press away: the Dream Factory under Website, the briefing under Settings, the view under More. */}
      <div className="flex flex-col gap-4 border-t border-line pt-4 empty:hidden max-sm:hidden">
        {/* An open store is changed with the Dream Factory too (D527): the owner says what to change, and nothing goes live before their press. */}
        {store.setupCompletedAt && owner && !store.starter && !firstWeek && (
          <p className="text-body text-muted">
            <AdminLink href={`${base}/dream-factory`} className="underline">
              {words.dream.rework.offer}
            </AdminLink>
          </p>
        )}
        {/* The briefing by email, offered once to an owner (D348): read after the page is shown. */}
        {store.setupCompletedAt && selling && owner && !firstWeek && (
          <Suspense fallback={null}>
            <BriefingOffer storeId={store.id} lang={lang} turnOn={turnOnBriefingAction.bind(null, store.slug)} dismiss={dismissBriefingAction.bind(null, store.slug)} />
          </Suspense>
        )}
        {/* Home has no sidebar to say it (D454): in the Basic view, where the rest of the admin is and the switch to it. */}
        <BasicViewHint card />
      </div>
    </div>
  );
}
