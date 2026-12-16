import Link from "next/link";

import { ActionForm, type FormState } from "@/components/admin/action-form";
import { Button, ButtonLink, Card, Chip, List, ListRow, PageHeader, RowActions, RowFact, RowLead } from "@/components/admin/ui";
import { adminDate } from "@/lib/admin-date";
import { fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, type AdminLang } from "@/lib/admin-lang";
import type { AssistantMessages } from "@/lib/admin-messages/assistant.en";
import type { HouseAutopilotMessages } from "@/lib/admin-messages/house-autopilot.en";
import { formatUsd } from "@/lib/ai-cost";
import { AUTONOMY_AREAS, AUTONOMY_LEVELS, levelOf } from "@/lib/autopilot-autonomy";
import { suggestedSignupPercent } from "@/lib/autopilot-goals";
import { FINISHED_STEPS, RETRY_OPTIONS } from "@/lib/autopilot-plans";
import { testLine } from "@/lib/autopilot-tests";
import { ASSISTANT_WORDS } from "@/lib/admin-words/assistant";
import { HOUSE_AUTOPILOT_WORDS } from "@/lib/admin-words/house-autopilot";
import type { AutopilotOverview } from "@/server/autopilot-overview";
import type { Plan, PlanStep } from "@/server/autopilot-plans";

import { AutopilotResults } from "./autopilot-results";

/**
 * The Autopilot page (D309, `docs/ai-autopilot.md` 7.5), a store's and Kaizena Flow's: Decisions first (what waits on the owner, each with its
 * buttons), then Plans, Goals and Settings, one deliberate step away. Words from the `assistant` catalogue's `autopilot`; the plans' own
 * titles, results and questions are the plans', as written.
 */

type Action = { (state: FormState, form: FormData): Promise<FormState> };

export type AutopilotActions = { decide: Action; answer: Action; plan: Action; dropGoal: Action; setSignupGoal: Action; settings: Action; cancelFollowUp: Action };

export const AUTOPILOT_TABS = ["decisions", "plans", "goals", "results", "settings"] as const;
export type AutopilotTab = (typeof AUTOPILOT_TABS)[number];

export function AutopilotPage({
  overview,
  base,
  assistantHref,
  siteName,
  tab,
  lang,
  actions,
  links,
  wallet,
  timeZone,
}: {
  overview: AutopilotOverview;
  /** The page's own address. */
  base: string;
  assistantHref: string;
  siteName: string;
  tab: AutopilotTab;
  lang: AdminLang;
  actions: AutopilotActions;
  /** Where the owner-only things are done (the store's settings pages), and the store's A/B tests (its autopilot tests, E4.1). */
  links: { payments?: string; plan?: string; tests?: string };
  /** The AI wallet (D599), shown under the settings: the store's page passes its own card. */
  wallet?: React.ReactNode;
  /** The store's time zone, or the platform's for Kaizena Flow's own autopilot (D786). */
  timeZone: string;
}) {
  const w = ASSISTANT_WORDS[lang];
  const a = w.autopilot;
  const date = (iso: string) => adminDate(timeZone, iso, "day", lang);
  // Kaizena Flow's own site (E5.3, D757): a server area, so these words are not handed to the browser with the assistant's.
  const house = HOUSE_AUTOPILOT_WORDS[lang];
  const waiting = overview.calls.length + overview.questions.length + overview.ownerOnly.length;
  const tabClass = (on: boolean) => `rounded-pill px-3 py-1.5 text-sm ${on ? "bg-sunken text-ink" : "text-muted hover:bg-sunken"}`;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader back={{ href: assistantHref, label: w.name }} title={a.title} description={fillWords(a.description, { site: siteName })} />
      <nav aria-label={a.title} className="flex flex-wrap gap-1">
        {AUTOPILOT_TABS.filter((t) => t !== "results" || overview.effects).map((t) => (
          <Link key={t} href={t === "decisions" ? base : `${base}?tab=${t}`} className={tabClass(tab === t)} aria-current={tab === t ? "page" : undefined}>
            {a.tabs[t]}
            {t === "decisions" && waiting > 0 ? ` (${waiting})` : ""}
          </Link>
        ))}
      </nav>
      {overview.settings.challenge && (
        <p role="status" className="rounded-panel border border-edge bg-card p-4 text-ink">
          {overview.settings.challenge.day >= 1
            ? fillWords(a.challenge, { day: String(overview.settings.challenge.day), end: overview.settings.challenge.endsOn })
            : fillWords(a.rehearsal, { dayOne: overview.settings.challenge.dayOne })}
        </p>
      )}
      {overview.settings.paused && (
        <p role="status" className="rounded-panel border border-warning-line bg-warning-soft p-4 text-warning-text">
          {a.paused}
        </p>
      )}
      {tab === "decisions" && <Decisions overview={overview} words={a} actions={actions} links={links} locale={ADMIN_LANG_FACTS[lang].locale} />}
      {tab === "decisions" && overview.tests && overview.tests.length > 0 && links.tests && <Tests tests={overview.tests} words={a} base={links.tests} />}
      {/* Kaizena Flow's own Autopilot: its site's store's tests of the site's pages (D484, D757), each opening the test there. */}
      {tab === "decisions" && overview.site && overview.site.tests.length > 0 && <Tests tests={overview.site.tests} words={a} base={`/admin/${overview.site.slug}/experiments`} />}
      {tab === "decisions" && overview.report && <Report report={overview.report} words={a} />}
      {tab === "decisions" && overview.events && overview.events.length > 0 && <Events events={overview.events} words={a} date={date} />}
      {tab === "plans" && <Plans plans={overview.plans} words={a} action={actions.plan} assistantHref={assistantHref} />}
      {tab === "goals" && overview.signups && <SignupGoal signups={overview.signups} words={house.signups} action={actions.setSignupGoal} locale={ADMIN_LANG_FACTS[lang].locale} />}
      {/* A website's enquiries and sign-ups per visit (D1032), set by the same action, which reads the store's kind. */}
      {tab === "goals" && overview.leads && <SignupGoal signups={overview.leads} words={house.leads} action={actions.setSignupGoal} locale={ADMIN_LANG_FACTS[lang].locale} />}
      {tab === "goals" && <Goals goals={overview.goals} reviews={overview.reviews} words={a} action={actions.dropGoal} date={date} />}
      {tab === "results" && overview.effects && <AutopilotResults effects={overview.effects} words={a} date={date} />}
      {tab === "settings" && <Settings overview={overview} words={a} siteWords={house.siteTests} action={actions.settings} />}
      {tab === "settings" && wallet}
    </div>
  );
}

type Words = AssistantMessages["autopilot"];

function Decisions({ overview, words: a, actions, links, locale }: { overview: AutopilotOverview; words: Words; actions: AutopilotActions; links: { payments?: string; plan?: string }; locale: string }) {
  const d = a.decisions;
  if (overview.calls.length + overview.questions.length + overview.ownerOnly.length + overview.followUps.length === 0) {
    return <Card><p className="text-body text-muted">{d.empty}</p></Card>;
  }
  return (
    <>
      {overview.calls.length > 0 && (
        <Card title={d.calls} count={overview.calls.length}>
          <List label={d.calls}>
            {overview.calls.map((call) => (
              <ListRow key={call.id}>
                <RowLead title={call.summary} sub={call.plan ? fillWords(d.fromPlan, { plan: call.plan.title }) : undefined} />
                <RowActions>
                  <ActionForm action={actions.decide} successMessage={d.approved} className="flex gap-2">
                    <input type="hidden" name="approval" value={call.id} />
                    <Button type="submit" name="approve" value="yes" kind="main" size="dense">
                      {d.approve}
                    </Button>
                    <Button type="submit" name="approve" value="no" size="dense">
                      {d.decline}
                    </Button>
                  </ActionForm>
                </RowActions>
              </ListRow>
            ))}
          </List>
        </Card>
      )}
      {overview.questions.length > 0 && (
        <Card title={d.questions} count={overview.questions.length}>
          <div className="flex flex-col gap-4">
            {overview.questions.map((q) => (
              <div key={`${q.planId}:${q.step}`} className="flex flex-col gap-2 rounded-panel bg-sunken p-4">
                <p className="text-caption text-muted">{fillWords(d.fromPlan, { plan: q.planTitle })}</p>
                <p className="text-body-strong text-ink">{q.question.text}</p>
                <ActionForm action={actions.answer} successMessage={d.answered} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="plan" value={q.planId} />
                  <input type="hidden" name="step" value={q.step} />
                  {q.question.options.length > 0 ? (
                    q.question.options.map((option, i) => (
                      <Button key={option} type="submit" name="answer" value={option} kind={i === 0 ? "main" : "secondary"} size="dense">
                        {/* A failing step's own choices are the code's, so they are said in the admin's language; a plan's own as it wrote them. */}
                        {q.question.retry ? (d.retryOptions[(RETRY_OPTIONS as readonly string[]).indexOf(option)] ?? option) : option}
                      </Button>
                    ))
                  ) : (
                    <>
                      <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm">
                        {d.yourAnswer}
                        <input name="answer" required maxLength={500} className="min-h-10 rounded-lg border border-edge bg-card px-3 text-sm" />
                      </label>
                      <Button type="submit" kind="main" size="dense">
                        {d.answer}
                      </Button>
                    </>
                  )}
                </ActionForm>
              </div>
            ))}
          </div>
        </Card>
      )}
      {overview.ownerOnly.length > 0 && (
        <Card title={d.ownerOnly}>
          <List label={d.ownerOnly}>
            {overview.ownerOnly.map((key) => (
              <ListRow key={key}>
                <RowLead title={d[key]} />
                {links[key] && (
                  <RowActions>
                    <ButtonLink href={links[key]} size="dense">
                      {d.open}
                    </ButtonLink>
                  </RowActions>
                )}
              </ListRow>
            ))}
          </List>
        </Card>
      )}
      {overview.followUps.length > 0 && (
        <Card title={d.followUps} count={overview.followUps.length}>
          <List label={d.followUps}>
            {overview.followUps.map((f) => (
              <ListRow key={f.id}>
                <RowLead
                  title={f.task}
                  sub={`${new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: f.timeZone }).format(new Date(f.dueAt))}${f.repeat === "none" ? "" : `, ${d.repeat[f.repeat]}`}`}
                />
                <RowActions>
                  <ActionForm action={actions.cancelFollowUp} successMessage={d.followUpCancelled}>
                    <input type="hidden" name="followUp" value={f.id} />
                    <Button type="submit" size="dense">
                      {d.cancelFollowUp}
                    </Button>
                  </ActionForm>
                </RowActions>
              </ListRow>
            ))}
          </List>
        </Card>
      )}
    </>
  );
}

const PLAN_SIGNAL = { draft: "neutral", running: "positive", paused: "warning", done: "positive", stopped: "neutral" } as const;
const STEP_SIGNAL = { pending: "neutral", running: "insight", waiting: "warning", asking: "warning", done: "positive", skipped: "neutral", cancelled: "neutral" } as const;

function Plans({ plans, words: a, action, assistantHref }: { plans: AutopilotOverview["plans"]; words: Words; action: Action; assistantHref: string }) {
  const p = a.plans;
  if (plans.length === 0) {
    return (
      <Card>
        <p className="text-body text-muted">{p.empty}</p>
        <div className="mt-4">
          <ButtonLink href={assistantHref} kind="main">
            {p.newPlan}
          </ButtonLink>
        </div>
      </Card>
    );
  }
  return (
    <>
      {plans.map(({ plan, steps }) => (
        <PlanCard key={plan.id} plan={plan} steps={steps} words={a} action={action} />
      ))}
    </>
  );
}

function PlanCard({ plan, steps, words: a, action }: { plan: Plan; steps: PlanStep[]; words: Words; action: Action }) {
  const p = a.plans;
  const done = steps.filter((s) => s.status === "done").length;
  const buttons: ("start" | "resume" | "pause" | "stop")[] =
    plan.status === "draft" ? ["start", "stop"] : plan.status === "running" ? ["pause", "stop"] : plan.status === "paused" ? ["resume", "stop"] : [];
  return (
    <Card
      title={plan.title}
      aside={<Chip signal={PLAN_SIGNAL[plan.status]}>{p.status[plan.status]}</Chip>}
      description={[fillWords(p.steps, { done, all: steps.length }), plan.pauseReason].filter(Boolean).join(" · ")}
    >
      {plan.summary && <p className="mb-3 text-body text-ink-2">{plan.summary}</p>}
      <ol className="flex flex-col divide-y divide-line">
        {steps.map((s) => (
          <li key={s.id} className="flex flex-col gap-1 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-body ${FINISHED_STEPS.includes(s.status) ? "text-ink-2" : "text-ink"}`}>{s.title}</span>
              <Chip signal={STEP_SIGNAL[s.status]}>{p.step[s.status]}</Chip>
            </div>
            {s.result && <StepOutcome result={s.result} toldLabel={p.told} />}
            {s.result?.problem && <p className="text-caption text-danger-text">{s.result.problem}</p>}
            {s.answer && s.status !== "asking" && <p className="text-caption text-muted">{fillWords(p.answeredWith, { answer: s.answer })}</p>}
          </li>
        ))}
      </ol>
      {buttons.length > 0 && (
        <ActionForm action={action} successMessage={p.started} className="mt-4 flex flex-wrap gap-2">
          <input type="hidden" name="plan" value={plan.id} />
          <input type="hidden" name="version" value={plan.version} />
          {buttons.map((b) => (
            <Button key={b} type="submit" name="do" value={b} kind={b === "start" || b === "resume" ? "main" : b === "stop" ? "danger" : "secondary"} size="dense">
              {p[b]}
            </Button>
          ))}
        </ActionForm>
      )}
    </Card>
  );
}

/**
 * What a step did, and the changes it made at *Do it and tell me* (D309 7.4), so the level tells. A tool step's one change is its result
 * (kept cut to 300 characters), shown once under the label.
 */
function StepOutcome({ result, toldLabel }: { result: NonNullable<PlanStep["result"]>; toldLabel: string }) {
  const told = result.told ?? [];
  const toldIsDone = told.length === 1 && !!result.done?.startsWith(told[0]);
  return (
    <>
      {result.done && !toldIsDone && <p className="text-caption text-muted">{result.done}</p>}
      {told.length > 0 && <Told label={toldLabel} items={toldIsDone && result.done ? [result.done] : told} />}
    </>
  );
}

/** The changes made at *Do it and tell me*: code-written summaries, the label above them. */
function Told({ label, items }: { label: string; items: readonly string[] }) {
  return (
    <span className="block text-caption text-ink-2">
      <span className="block font-medium">{label}</span>
      {items.map((item, i) => (
        <span key={i} className="block">
          · {item}
        </span>
      ))}
    </span>
  );
}

/** Its tests of its own page changes (E4.1, D729), in its own voice, each opening the test on the A/B tests screens. */
function Tests({ tests, words: a, base }: { tests: NonNullable<AutopilotOverview["tests"]>; words: Words; base: string }) {
  const t = a.tests;
  return (
    <Card title={t.title} compact>
      <List label={t.title}>
        {tests.map((test) => (
          <ListRow key={test.experimentId} href={`${base}/${test.experimentId}`}>
            <RowLead title={testLine(test, t)} />
            <RowFact className="text-brand-text">{t.open}</RowFact>
          </ListRow>
        ))}
      </List>
    </Card>
  );
}

function Events({ events, words: a, date }: { events: NonNullable<AutopilotOverview["events"]>; words: Words; date: (iso: string) => string }) {
  const e = a.events;
  return (
    <Card title={e.title}>
      <List label={e.title}>
        {events.map((event) => (
          <ListRow key={event.id}>
            <RowLead
              title={e.kinds[event.kind]}
              sub={
                event.outcome || event.told.length > 0 ? (
                  <>
                    {event.outcome}
                    {event.told.length > 0 && <Told label={e.told} items={event.told} />}
                  </>
                ) : undefined
              }
            />
            <RowFact>{date(event.at)}</RowFact>
            <Chip signal={event.status === "done" ? "positive" : event.status === "failed" ? "danger" : "neutral"}>{e.statuses[event.status as keyof typeof e.statuses] ?? event.status}</Chip>
          </ListRow>
        ))}
      </List>
    </Card>
  );
}

/**
 * Kaizena Flow's sign-ups per visit as a goal (ecosystem plan E5.3, D757), on its own Autopilot and its own store's while no active goal aims at
 * them: today's share in words, one field holding a fifth more, one button; a website's enquiries and sign-ups the same way (D1032), which the
 * AI manager's `set_goal` sets only once the agents' eval is recorded with it (`HELD_GOAL_TARGETS`).
 */
function SignupGoal<R extends string>({
  signups,
  words: w,
  action,
  locale,
}: {
  signups: { percent: number | null; reason: R | null };
  words: Pick<HouseAutopilotMessages["signups"], "title" | "now" | "aim" | "help" | "set" | "setNow"> & { notCounted: Record<R, string> };
  action: Action;
  locale: string;
}) {
  const percent = (n: number) => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n)} %`;
  return (
    <Card title={w.title} description={signups.percent === null ? (signups.reason ? w.notCounted[signups.reason] : undefined) : fillWords(w.now, { percent: percent(signups.percent) })}>
      <ActionForm action={action} successMessage={w.setNow} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          {w.aim}
          <input
            name="percent"
            type="number"
            inputMode="decimal"
            min={0.1}
            max={100}
            step={0.1}
            required
            defaultValue={suggestedSignupPercent(signups.percent)}
            className="min-h-10 max-w-40 rounded-lg border border-edge bg-card px-3 text-sm"
          />
        </label>
        <Button type="submit" kind="main">
          {w.set}
        </Button>
      </ActionForm>
      <p className="mt-3 text-caption text-muted">{w.help}</p>
    </Card>
  );
}

function Goals({ goals, reviews, words: a, action, date }: { goals: AutopilotOverview["goals"]; reviews: AutopilotOverview["reviews"]; words: Words; action: Action; date: (iso: string) => string }) {
  const g = a.goals;
  if (goals.length === 0) return <Card><p className="text-body text-muted">{g.empty}</p></Card>;
  return (
    <>
      {goals.map((goal) => (
        <Card
          key={goal.id}
          title={goal.title}
          aside={<Chip signal={goal.status === "met" ? "positive" : goal.status === "dropped" ? "neutral" : "insight"}>{g[goal.status === "met" ? "met" : goal.status === "dropped" ? "dropped" : "active"]}</Chip>}
          description={goal.dueOn ? fillWords(g.due, { date: goal.dueOn }) : undefined}
        >
          {goal.vision && <p className="mb-3 text-body text-ink-2">{goal.vision}</p>}
          {(() => {
            const review = reviews.find((r) => r.goalId === goal.id);
            return review?.outcome ? <p className="mb-3 text-caption text-muted">{fillWords(g.lastReview, { date: date(review.at), outcome: review.outcome })}</p> : null;
          })()}
          <ul className="flex flex-col divide-y divide-line">
            {goal.progress.map((t, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-body text-ink">{t.target}</span>
                <span className="flex items-center gap-2 text-body text-ink-2">
                  {t.met === null ? g.notMeasured : t.now}
                  {t.met === true && <Chip signal="positive">{g.met}</Chip>}
                </span>
                {t.missing && <span className="w-full text-caption text-muted">{t.missing}</span>}
              </li>
            ))}
          </ul>
          {goal.status === "active" && (
            <ActionForm action={action} successMessage={g.droppedNow} className="mt-4">
              <input type="hidden" name="goal" value={goal.id} />
              <Button type="submit" size="dense">
                {g.drop}
              </Button>
            </ActionForm>
          )}
        </Card>
      ))}
    </>
  );
}

function Settings({ overview, words: a, siteWords, action }: { overview: AutopilotOverview; words: Words; siteWords: HouseAutopilotMessages["siteTests"]; action: Action }) {
  const s = a.settings;
  const settings = overview.settings;
  return (
    <Card title={a.tabs.settings} description={s.intro}>
      <ActionForm action={action} successMessage={s.saved} className="flex flex-col gap-6">
        <label className="flex items-start gap-3">
          <input type="checkbox" name="running" defaultChecked={!settings.paused} className="mt-1" />
          <span className="flex flex-col">
            <span className="text-body-strong text-ink">{s.running}</span>
            <span className="text-caption text-muted">{s.runningHelp}</span>
          </span>
        </label>
        {/* In the challenge everything but the pause is locked (`docs/100-day-challenge.md` 4A1): shown as it is, not sent. */}
        <fieldset disabled={Boolean(settings.challenge)} className="flex flex-col gap-6 disabled:opacity-60">
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-title text-ink">{s.planning}</legend>
          <label className="flex items-start gap-3">
            <input type="checkbox" name="keep_going" defaultChecked={settings.planning.continues} className="mt-1" />
            <span className="flex flex-col">
              <span className="text-body-strong text-ink">{s.keepGoing}</span>
              <span className="text-caption text-muted">{s.keepGoingHelp}</span>
            </span>
          </label>
          <label className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-body text-ink">{s.starts}</span>
            <select name="plan_starts" defaultValue={settings.planning.starts} className="min-h-10 min-w-56 rounded-lg border border-edge bg-card px-3 text-sm">
              <option value="ask">{s.startsAsk}</option>
              <option value="auto">{s.startsAuto}</option>
            </select>
          </label>
          <p className="text-caption text-muted">{s.startsHelp}</p>
          <label className="flex flex-col gap-1 text-sm">
            {s.reviewDays}
            <input name="review_days" type="number" min={1} max={30} defaultValue={settings.planning.reviewDays} className="min-h-10 max-w-40 rounded-lg border border-edge bg-card px-3 text-sm" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {s.plansPerWeek}
            <input name="plans_per_week" type="number" min={1} max={20} defaultValue={settings.planning.plansPerWeek} className="min-h-10 max-w-40 rounded-lg border border-edge bg-card px-3 text-sm" />
            <span className="text-caption text-muted">{s.plansPerWeekHelp}</span>
          </label>
        </fieldset>
        {overview.events && (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-title text-ink">{s.reacting}</legend>
            <label className="flex items-start gap-3">
              <input type="checkbox" name="reacts" defaultChecked={settings.planning.reacts} className="mt-1" />
              <span className="flex flex-col">
                <span className="text-body-strong text-ink">{s.reacts}</span>
                <span className="text-caption text-muted">{s.reactsHelp}</span>
              </span>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              {s.waitMinutes}
              <input name="wait_minutes" type="number" min={5} max={240} defaultValue={settings.planning.waitMinutes} className="min-h-10 max-w-40 rounded-lg border border-edge bg-card px-3 text-sm" />
            </label>
          </fieldset>
        )}
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-title text-ink">{s.levels}</legend>
          {AUTONOMY_AREAS.map((area) => (
            <label key={area} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-body text-ink">{a.areas[area]}</span>
              <select name={`level_${area}`} defaultValue={levelOf(settings, area)} className="min-h-10 min-w-56 rounded-lg border border-edge bg-card px-3 text-sm">
                {AUTONOMY_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {a.levelNames[level]}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {/* Its page changes tested first (E4.1, D729): a store's, whose pages A/B tests cover; Kaizena Flow's own site is its house store's (D757). */}
          {overview.tests !== null ? (
            <label className="flex items-start gap-3">
              <input type="checkbox" name="tests_changes" defaultChecked={settings.planning.testsPageChanges} className="mt-1" />
              <span className="flex flex-col">
                <span className="text-body-strong text-ink">{s.testsChanges}</span>
                <span className="text-caption text-muted">{s.testsChangesHelp}</span>
              </span>
            </label>
          ) : (
            settings.planning.testsPageChanges && <input type="hidden" name="tests_changes" value="on" />
          )}
          {overview.site && (
            <div className="flex flex-wrap items-start justify-between gap-3" data-site-tests>
              <span className="flex max-w-prose flex-col">
                <span className="text-body-strong text-ink">{siteWords.title}</span>
                <span className="text-caption text-muted">{siteWords.help}</span>
              </span>
              <ButtonLink href={`/admin/${overview.site.slug}/assistant/autopilot?tab=settings`} size="dense">
                {siteWords.open}
              </ButtonLink>
            </div>
          )}
          <p className="text-caption text-muted">{s.never}</p>
        </fieldset>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-title text-ink">{s.budgets}</legend>
          <label className="flex flex-col gap-1 text-sm">
            {s.aiMonthly}
            <input
              name="ai_monthly"
              type="number"
              min={0}
              step="0.01"
              defaultValue={settings.budgets.aiMonthlyUsd ?? ""}
              className="min-h-10 max-w-40 rounded-lg border border-edge bg-card px-3 text-sm"
            />
            <span className="text-caption text-muted">{fillWords(s.aiMonthlyHelp, { spent: formatUsd(overview.costMicros) })}</span>
            {overview.unpricedCalls > 0 && settings.budgets.aiMonthlyUsd !== null && (
              <span className="text-caption text-warning-text">{fillWords(s.aiUnpriced, { count: String(overview.unpricedCalls) })}</span>
            )}
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {s.discount}
            <input name="discount_percent" type="number" min={0} max={100} defaultValue={settings.budgets.discountPercent} className="min-h-10 max-w-40 rounded-lg border border-edge bg-card px-3 text-sm" />
            <span className="text-caption text-muted">{s.discountHelp}</span>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {s.priceChange}
            <input name="price_change_percent" type="number" min={0} max={1000} defaultValue={settings.budgets.priceChangePercent} className="min-h-10 max-w-40 rounded-lg border border-edge bg-card px-3 text-sm" />
            <span className="text-caption text-muted">{s.priceChangeHelp}</span>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {s.customerEmails}
            <input name="customer_emails" type="number" min={0} max={100} defaultValue={settings.budgets.customerEmailsPerWeek} className="min-h-10 max-w-40 rounded-lg border border-edge bg-card px-3 text-sm" />
            <span className="text-caption text-muted">{s.customerEmailsHelp}</span>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {s.adRaise}
            <input name="ad_raise_percent" type="number" min={0} max={1000} defaultValue={settings.budgets.adRaisePercent} className="min-h-10 max-w-40 rounded-lg border border-edge bg-card px-3 text-sm" />
            <span className="text-caption text-muted">{s.adRaiseHelp}</span>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {s.marginFloor}
            <input name="margin_floor" type="number" min={0} max={95} step="0.5" defaultValue={settings.budgets.marginFloorPercent ?? ""} className="min-h-10 max-w-40 rounded-lg border border-edge bg-card px-3 text-sm" />
            <span className="text-caption text-muted">{s.marginFloorHelp}</span>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {s.purchasePerOrder}
            <input name="purchase_per_order" type="number" min={0} step="1" defaultValue={settings.budgets.purchasePerOrder ?? ""} className="min-h-10 max-w-40 rounded-lg border border-edge bg-card px-3 text-sm" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {s.purchaseMonthly}
            <input name="purchase_monthly" type="number" min={0} step="1" defaultValue={settings.budgets.purchaseMonthly ?? ""} className="min-h-10 max-w-40 rounded-lg border border-edge bg-card px-3 text-sm" />
            <span className="text-caption text-muted">{s.purchaseHelp}</span>
          </label>
        </fieldset>
        </fieldset>
        <div>
          <Button type="submit" kind="main">
            {s.save}
          </Button>
        </div>
      </ActionForm>
    </Card>
  );
}

function Report({ report, words: a }: { report: NonNullable<AutopilotOverview["report"]>; words: Words }) {
  const r = a.report;
  const f = report.facts;
  const figure = (value: string | number | null | undefined) => (value === null || value === undefined ? r.notMeasured : String(value));
  const rows = [
    ...(f.sales ? [{ label: r.sales, value: figure(f.sales.now) }] : []),
    ...(f.orders ? [{ label: r.orders, value: figure(f.orders.now) }] : []),
    { label: r.steps, value: String(f.stepsDoneCount) },
    ...(f.goals ?? []).map((g) => ({ label: g.title, value: fillWords(r.goalLine, { met: g.met, all: g.all }) })),
  ];
  return (
    <Card title={r.title} description={fillWords(r.week, { date: report.periodStart })}>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-body text-ink-2">{row.label}</dt>
            <dd className="text-body text-ink">{row.value}</dd>
          </div>
        ))}
      </dl>
      {report.note && (
        <p className="mt-4 text-body text-ink-2">
          {r.note}: {report.note}
        </p>
      )}
    </Card>
  );
}
