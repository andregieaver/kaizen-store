import Link from "next/link";
import { notFound } from "next/navigation";

import { PlanSwitchButton, SubscriptionButton, SubscriptionContentsForm } from "@/components/lazy/subscription";
import { MAX_LINE_QUANTITY } from "@/lib/cart";
import { dateIn } from "@/lib/dates";
import { t, type Messages } from "@/lib/i18n";
import type { Market } from "@/lib/markets";
import { formatMoney } from "@/lib/money";
import { marketPath } from "@/lib/paths";
import { lineUnitWords } from "@/lib/unit-price-text";
import { planChoices } from "@/server/plan-changes";
import { planPricingPath } from "@/server/store-plans";
import type { Store } from "@/server/stores";
import { allowedChanges, getSubscriptionByToken, swapChoices, type SwapChoice } from "@/server/subscriptions";

import { changeMyContents } from "./actions";

/**
 * A shopper's subscription (D25, D29): what it holds and when it renews;
 * pausing, skipping and changing what comes next; and a one-click cancel
 * that lasts to the end of the paid period (or the commitment). Reached
 * from emails, the order page and My account by a link with a secret in it,
 * so everything here renders per request. The subscription page shows it, and
 * so does a store's own page for it (D113).
 */
export function SubscriptionSection(props: { store: Store; market: Market; token: string }) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <Details {...props} />
    </div>
  );
}

async function Details({ store, market, token }: { store: Store; market: Market; token: string }) {
  const m: Messages = t(market.lang);
  const subscription = /^[0-9a-f]{64}$/.test(token) ? await getSubscriptionByToken(store.id, token) : null;
  if (!subscription) notFound();
  const money = (minor: number) => formatMoney(minor, subscription.currency, market.locale, market.priceStyle);
  // The store's own day (D796): a renewal at 00:30 in New York falls on that day, not UTC's or Oslo's.
  const date = (iso: string) => dateIn(store, iso, "long", market.locale);
  // A plan (D912) changes as a whole to another plan or period (D921): no pausing, skipping or swapping of its contents.
  const plans = await planChoices(store.id, subscription.id);
  const isPlan = plans.length > 0;
  const running = allowedChanges(subscription);
  const allowed = isPlan ? { ...running, pause: false, skip: false, contents: false } : running;
  const choices = allowed.contents ? await swapChoices(store.id, subscription.id) : new Map<string, SwapChoice[]>();
  const current = plans.find((plan) => plan.current);
  const otherPlans = plans.filter((plan) => !plan.current && (subscription.free ? plan.free : true));
  const pricing = isPlan && subscription.free && current ? await planPricingPath(store.id, current.handle) : null;
  // Where the plan is used (D922): the store's own app it is linked to, opened from here while it gives access.
  const app = isPlan && subscription.status === "active" ? await (await import("@/server/store-apps")).appOfSubscription(store.id, subscription.id) : null;
  const every = m.planEvery(subscription.interval, subscription.intervalCount);
  const base = marketPath(store.slug, market.slug);
  const now = new Date();
  const inTrial = subscription.trialEndsAt !== null && new Date(subscription.trialEndsAt) > now;
  const button = { store: store.slug, market: market.slug, token: subscription.manageToken };
  const busy = { busy: m.savingChange, failed: m.subscriptionChangeFailed };

  return (
    <>
      <h1 className="text-3xl font-heading tracking-tight">{m.subscription}</h1>
      <div role="status" className="flex flex-col gap-1">
        <p>
          <strong>{m.subscriptionStatus[subscription.status]}</strong> · {every} · {m.orderNumber} {subscription.number}
        </p>
        {subscription.endsAt ? (
          <p>{subscription.cancelAtPeriodEnd ? m.endsOn(date(subscription.endsAt)) : m.endsAt(date(subscription.endsAt))}</p>
        ) : subscription.pausedUntil && subscription.nextChargeAt ? (
          <p>{m.pausedUntil(date(subscription.nextChargeAt))}</p>
        ) : (
          subscription.nextChargeAt && <p>{m.nextRenewal(date(subscription.nextChargeAt))}</p>
        )}
        {inTrial && subscription.trialEndsAt && !subscription.endsAt && <p>{m.trialUntil(date(subscription.trialEndsAt))}</p>}
      </div>

      {app && (
        <a href={app.url} className="inline-flex min-h-11 items-center self-start button-primary px-4 text-sm font-medium">
          {m.openApp(app.name)}
        </a>
      )}

      <section aria-label={m.subscription} className="rounded-lg border border-border p-4">
        <ul className="divide-y divide-border">
          {subscription.lines.map((line) => (
            <li key={line.id} className="flex justify-between gap-4 py-2">
              <span>
                {line.quantity} × {line.title}
                {line.delivery === "digital" && <span className="block text-sm text-muted">{m.digitalDelivery}</span>}
              </span>
              <span>{money(line.totalMinor)}</span>
            </li>
          ))}
        </ul>
        {/* A free subscription (D913) renews at nothing: it says so, and nothing about renewals' totals or VAT. */}
        {subscription.free ? (
          <p className="mt-3 border-t border-border pt-3 text-sm">{m.freeSubscription}</p>
        ) : (
        <dl className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
          {subscription.shippingMinor > 0 && (
            <div className="flex justify-between">
              <dt>
                {m.shipping} <span className="text-sm text-muted">{m.perDelivery}</span>
              </dt>
              <dd>{money(subscription.shippingMinor)}</dd>
            </div>
          )}
          <div className="flex justify-between font-semibold">
            <dt>{m.perRenewal}</dt>
            <dd>{money(subscription.totalMinor)}</dd>
          </div>
          <div className="flex justify-between text-sm text-muted">
            <dt>{m.vatAmount}</dt>
            <dd>{money(subscription.taxMinor)}</dd>
          </div>
        </dl>
        )}
      </section>

      {(allowed.pause || allowed.skip || allowed.unpause) && (
        <section aria-labelledby="pause-heading" className="flex flex-col gap-3">
          <h2 id="pause-heading" className="text-xl font-heading">
            {m.pauseTitle}
          </h2>
          <div className="flex flex-wrap gap-3">
            {allowed.unpause && (
              <SubscriptionButton {...button} change="unpause" primary labels={{ action: m.resumeNow, ...busy }} />
            )}
            {allowed.skip && <SubscriptionButton {...button} change="skip" labels={{ action: m.skipNext, ...busy }} />}
            {allowed.pause &&
              [2, 3].map((periods) => (
                <SubscriptionButton
                  key={periods}
                  {...button}
                  change="pause"
                  periods={periods}
                  labels={{ action: m.pauseFor(periods), ...busy }}
                />
              ))}
          </div>
        </section>
      )}

      {isPlan && subscription.status === "active" && subscription.pausedUntil === null && (otherPlans.length > 0 || subscription.free) && (
        <section aria-labelledby="plan-heading" className="flex flex-col gap-3">
          <h2 id="plan-heading" className="text-xl font-heading">
            {m.changePlanTitle}
          </h2>
          {subscription.free ? (
            <p className="text-sm text-muted">
              {m.freePlanUpgrade}{" "}
              {pricing && (
                <Link href={`${base}${pricing}`} className="underline">
                  {m.plansPage}
                </Link>
              )}
            </p>
          ) : (
            <p className="text-sm text-muted">{m.changePlanHelp}</p>
          )}
          <ul className="flex flex-col gap-3">
            {current && (
              <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
                <span>
                  <strong>{current.title}</strong> · {current.free ? m.freeSubscription : `${money(current.priceMinor)} ${m.planEvery(current.interval, current.intervalCount)}`}
                </span>
                <span className="text-sm text-muted">{m.currentPlan}</span>
              </li>
            )}
            {otherPlans.map((plan) => (
              <li key={`${plan.variantId}:${plan.sellingPlanId}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
                <span className="flex flex-col">
                  <span>
                    <strong>{plan.title}</strong> · {plan.free ? m.freeSubscription : `${money(plan.priceMinor)} ${m.planEvery(plan.interval, plan.intervalCount)}`}
                  </span>
                  {plan.free && subscription.currentPeriodEnd && (
                    <span className="text-sm text-muted">{m.planToFreeHelp(date(subscription.currentPeriodEnd))}</span>
                  )}
                </span>
                <PlanSwitchButton
                  {...button}
                  variantId={plan.variantId}
                  sellingPlanId={plan.sellingPlanId}
                  labels={{ action: m.switchPlan(plan.title), busy: m.savingChange, failed: m.subscriptionChangeFailed, declined: m.planDeclined }}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {allowed.contents && (
        <section aria-labelledby="change-heading" className="flex flex-col gap-3">
          <h2 id="change-heading" className="text-xl font-heading">
            {m.changeTitle}
          </h2>
          <p className="text-sm text-muted">{m.changeHelp}</p>
          <SubscriptionContentsForm
            action={changeMyContents.bind(null, store.slug, market.slug, subscription.manageToken)}
            maxQuantity={MAX_LINE_QUANTITY}
            lines={subscription.lines.map((line) => ({
              id: line.id,
              title: line.title,
              quantity: line.quantity,
              variantId: line.variantId,
              // One delivery's price over what the variant holds now, as the price beside it is (D160).
              unit: lineUnitWords({ unitPriceMinor: line.unitPriceMinor, measure: line.measure }, subscription.currency, market.locale, m),
              choices: (choices.get(line.id) ?? []).map((choice) => ({
                variantId: choice.variantId,
                label: choice.label,
                price: money(choice.unitPriceMinor),
              })),
            }))}
            labels={{
              variant: m.swapTo,
              quantity: m.quantity,
              remove: m.remove,
              save: m.saveChanges,
              saving: m.savingChange,
              saved: m.changesSaved,
              failed: m.subscriptionChangeFailed,
            }}
          />
        </section>
      )}

      {(allowed.cancel || allowed.resume) && (
        <section className="flex flex-col gap-3">
          {allowed.resume ? (
            <SubscriptionButton {...button} change="resume" primary labels={{ action: m.resumeSubscription, ...busy }} />
          ) : (
            <>
              <p className="text-sm text-muted">
                {subscription.free ? m.freeSubscription : subscription.commitmentEndsAt ? m.commitmentUntil(date(subscription.commitmentEndsAt)) : m.cancelHelp}
              </p>
              <SubscriptionButton
                {...button}
                change="cancel"
                labels={{ action: m.cancelSubscription, busy: m.cancelling, failed: m.subscriptionChangeFailed }}
              />
            </>
          )}
        </section>
      )}

      <Link href={base || "/"} className="underline">
        {m.continueShopping}
      </Link>
    </>
  );
}
