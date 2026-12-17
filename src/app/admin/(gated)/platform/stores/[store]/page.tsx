import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { CustomerBar } from "@/components/admin/customer-bar";
import { DesignProfilePanel } from "@/components/admin/design-profile-panel";
import { adminDate } from "@/lib/admin-date";
import { designPreviewPath } from "@/lib/design-presets";
import { latestDesignUse, listDesigns } from "@/server/design-presets";
import { themeLookThumbs } from "@/server/theme-store";
import { InvoiceList } from "@/components/admin/plan-invoices";
import { PlanDiscount } from "@/components/admin/plan-discount";
import { formatBps, isOnPlan, priceLabel } from "@/lib/plans";
import { mainCurrency } from "@/lib/markets";
import { billingMode, getStoreBilling, listPlans, listStoreInvoices } from "@/server/billing";
import { listStorePeople } from "@/server/platform-customers";
import { closureBlockers } from "@/lib/store-closure";
import { storeObligations, storeState } from "@/server/store-closure";
import { getStore } from "@/server/stores";
import { RegisterFactsCard } from "@/components/admin/register-facts-card";
import { isOrganisationNumber, organisationDigits } from "@/lib/brreg";
import { REGISTER_FACTS_WORDS } from "@/lib/admin-words/register-facts";
import { registerFactsNow } from "@/server/register-facts";

import { applyStoreDiscountAction, assignPlanAction, cancelPlanAction, setStoreFeeAction } from "../../actions";
import { requirePlatformReader } from "@/server/auth";
import { Card, PageHeader } from "@/components/admin/ui";
import { featureOffer } from "@/server/store-features";
import { fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { BILLING_WORDS } from "@/lib/admin-words/billing";
import { CAPACITY_WORDS } from "@/lib/admin-words/capacity";
import { CUSTOMERS_WORDS } from "@/lib/admin-words/customers";
import { PLATFORM_WORDS } from "@/lib/admin-words/platform";
import { SETTINGS_WORDS } from "@/lib/admin-words/settings";
import { STAFF_WORDS } from "@/lib/admin-words/staff";
import { LimitOverridesCard } from "@/components/admin/limit-overrides";
import { storeLimits } from "@/server/limits";
import { storeOverrides } from "@/server/limits-admin";
import { removeLimitOverrideAction, setLimitOverrideAction } from "./limit-actions";

import { applyDesignToStoreAction, restoreDesignForStoreAction } from "../../themes/actions";
import { closeStoreForPlatformAction, detachDryRunAction, reopenStoreForPlatformAction, salesOpenAction, storeSwitchAction, suspendStoreAction } from "./actions";

export const metadata: Metadata = { title: "Store plan" };

const control = "min-h-10 rounded-md border border-line bg-card px-3 font-normal";

/** One store's plan with Kaizen: start, change or cancel it, and its fee. */
export default async function PlatformStorePage({ params }: PageProps<"/admin/platform/stores/[store]">) {
  const account = await requirePlatformReader();
  const lang = adminLangOf(account.adminLocale);
  const w = PLATFORM_WORDS[lang].store;
  const t = PLATFORM_WORDS[lang];
  const billingWords = BILLING_WORDS[lang];
  const locale = ADMIN_LANG_FACTS[lang].locale;
  const roleWord = (role: string) => (STAFF_WORDS[lang].roles as Record<string, string>)[role] ?? role;
  const store = await getStore((await params).store);
  if (!store) notFound();
  const [billing, plans, people, invoices] = await Promise.all([
    getStoreBilling(store.id),
    listPlans(),
    listStorePeople(store.id),
    listStoreInvoices(store.id, 12),
  ]);
  const [state, obligations, designs, latestDesign, limits, overrides, thumbs] = await Promise.all([
    storeState(store.id),
    storeObligations(store.id),
    listDesigns(),
    latestDesignUse(store.id),
    storeLimits(store.id),
    storeOverrides(store.id),
    themeLookThumbs(),
  ]);
  const offer = await featureOffer(store.id);
  // The store's own business (D891): who Kaizena Flow's customer is, from Brønnøysund when its number is a Norwegian one.
  const rw = REGISTER_FACTS_WORDS[lang];
  const digits = organisationDigits(store.details.organisationNumber ?? "");
  const orgNumber = store.details.country === "NO" && digits && isOrganisationNumber(digits) ? digits : null;
  const register = orgNumber ? await registerFactsNow(orgNumber) : null;
  const blockers = closureBlockers(obligations, SETTINGS_WORDS[lang].close);
  const owner = people.find((p) => p.role === "owner");
  // The store's plan and invoices on the store's own day, as its billing page shows them (D786).
  const date = (iso: string) => adminDate(store, iso, "day", lang);
  if (!billing) notFound();
  const mode = billingMode();
  const onPlan = isOnPlan(billing.status);
  const offered = plans.filter((plan) => plan.active && plan.prices.some((p) => p.active));
  const currency = mainCurrency(store);
  const suggested =
    billing.priceId ??
    offered.flatMap((plan) => plan.prices).find((p) => p.active && p.currency === currency && p.interval === "month")?.id;

  return (
    <>
      <div>
        <p className="text-sm">
          <Link href="/admin/platform/stores" className="underline">
            {w.stores}
          </Link>
        </p>
        <PageHeader
          title={<>{store.name}</>}
          description={<>{billing.ownerEmail ?? w.noOwner} · {store.details.country ?? w.noCountry} ·{" "}<Link href={`/admin/${store.slug}`} className="underline">{w.openAdmin}</Link></>}
        />
        </div>

      {owner && (
        <CustomerBar
          words={CUSTOMERS_WORDS[lang]}
          customer={{
            href: `/admin/platform/customers/${owner.id}`,
            name: owner.name,
            email: owner.email,
            avatarPath: owner.avatarPath,
            account: "verified",
            badge: fillWords(w.ownerOf, { store: store.name }),
            facts: [people.length === 1 ? w.alone : fillWords(w.people, { n: people.length })],
          }}
        />
      )}

      {(() => {
        const details = store.details.legalName || store.details.organisationNumber ? (
          <dl className="grid grid-cols-[9rem_1fr] gap-x-6 gap-y-1 text-sm sm:grid-cols-[11rem_1fr]">
            {store.details.legalName ? (
              <>
                <dt className="text-muted">{rw.legalName}</dt>
                <dd>{store.details.legalName}</dd>
              </>
            ) : null}
            {store.details.organisationNumber ? (
              <>
                <dt className="text-muted">{rw.orgNumber}</dt>
                <dd>{store.details.organisationNumber}</dd>
              </>
            ) : null}
          </dl>
        ) : (
          <p className="text-sm text-muted">{rw.noBusiness}</p>
        );
        return orgNumber ? (
          <RegisterFactsCard title={rw.business} view={register} words={rw} lang={lang} lead={details} />
        ) : (
          <Card title={rw.business} compact>
            <div className="flex flex-col gap-2">
              {details}
              {store.details.organisationNumber ? <p className="text-caption text-muted">{rw.notNorwegian}</p> : null}
            </div>
          </Card>
        );
      })()}

      <Card title={w.currentPlan} className="text-sm" compact>
        {billing.planName && billing.status ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
            <dt className="text-muted">{w.plan}</dt>
            <dd>
              {billing.planName}
              {billing.price && ` · ${priceLabel(billing.price.amountMinor, billing.price.currency, billing.price.interval, billingWords.intervals)}`}
            </dd>
            <dt className="text-muted">{w.status}</dt>
            <dd>
              {billing.complimentary ? billingWords.statuses.complimentary : (billingWords.statuses[billing.status] ?? billing.status)}
              {billing.cancelAtPeriodEnd && w.endsAtPeriodEnd}
              {billing.mode === "test" && w.testMode}
            </dd>
            {billing.currentPeriodEnd && billing.status !== "canceled" && (
              <>
                <dt className="text-muted">{billing.cancelAtPeriodEnd ? w.ends : w.nextInvoice}</dt>
                <dd>{date(billing.currentPeriodEnd)}</dd>
              </>
            )}
            {billing.subscriptionId && (
              <>
                <dt className="text-muted">{w.inStripe}</dt>
                <dd>
                  <a
                    href={`https://dashboard.stripe.com/${billing.mode === "test" ? "test/" : ""}subscriptions/${billing.subscriptionId}`}
                    className="underline"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {billing.subscriptionId}
                  </a>
                </dd>
              </>
            )}
          </dl>
        ) : (
          <p>{w.noPlan}</p>
        )}
      </Card>

      {/* A complimentary account's store (D1046) is on the largest plan already: no plan to assign. */}
      {!billing.complimentary && (
        <Card title={onPlan ? w.changePlan : w.startAPlan} compact>
          {!mode ? (
            <p className="text-sm text-muted">{w.noKeys}</p>
          ) : offered.length === 0 ? (
            <p className="text-sm text-muted">
              {w.noPlans}{" "}
              <Link href="/admin/platform/plans" className="underline">
                {w.createOne}
              </Link>
              .
            </p>
          ) : (
            <ActionForm action={assignPlanAction.bind(null, store.slug)} className="flex flex-col gap-4">
              <p className="text-sm text-muted">
                {onPlan
                  ? w.changeNow
                  : !store.details.country
                    ? w.planNeedsCountry
                    : store.details.country === "NO"
                      ? w.invoiceNo
                      : w.invoiceAbroad}
                {mode === "test" && w.testNote}
              </p>
              <label className="flex flex-col gap-1 text-sm font-medium">
                {w.planAndPrice}
                <select name="priceId" required defaultValue={suggested} className={control}>
                  {offered.map((plan) => (
                    <optgroup key={plan.id} label={fillWords(w.perSale, { plan: plan.name, fee: formatBps(plan.saleFeeBps, locale) })}>
                      {plan.prices
                        .filter((price) => price.active)
                        .map((price) => (
                          <option key={price.id} value={price.id}>
                            {plan.name} · {priceLabel(price.amountMinor, price.currency, price.interval, billingWords.intervals)}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              {!onPlan && (
                <label className="flex flex-col gap-1 text-sm font-medium">
                  {w.trialDays}
                  <input name="trialDays" type="number" min={0} max={730} defaultValue={0} className={`${control} w-32`} />
                </label>
              )}
              <div>
                <SubmitButton>{onPlan ? w.changePlan : w.startPlan}</SubmitButton>
              </div>
            </ActionForm>
          )}
        </Card>
      )}

      {onPlan && !billing.complimentary && (
        <Card title={w.cancelPlan} compact>
          <ActionForm action={cancelPlanAction.bind(null, store.id)} className="flex flex-wrap gap-3">
            {billing.cancelAtPeriodEnd ? (
              <SubmitButton name="when" value="undo" variant="secondary">
                {w.keepPlan}
              </SubmitButton>
            ) : (
              <SubmitButton name="when" value="period_end" variant="secondary">
                {w.cancelAtEnd}
              </SubmitButton>
            )}
            <SubmitButton name="when" value="now" variant="secondary">
              {w.cancelNow}
            </SubmitButton>
          </ActionForm>
        </Card>
      )}

      {mode && (
        <PlanDiscount
          timeZone={store.timeZone}
          discount={billing.discount}
          apply={applyStoreDiscountAction.bind(null, store.slug)}
          remove={null}
          canEdit
          words={billingWords}
        />
      )}

      <Card title={w.fee} compact>
        <p className="mb-3 text-sm text-muted">
          {fillWords(w.feeNow, { fee: formatBps(billing.feeBps, locale) })}
          {billing.saleFeeBpsOverride !== null ? w.feeOwn : onPlan ? w.feePlan : w.feeDefault}.{" "}
          {w.feeNote}
        </p>
        <ActionForm action={setStoreFeeAction.bind(null, store.id)} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            {w.ownFee}
            <input
              name="fee"
              inputMode="decimal"
              defaultValue={billing.saleFeeBpsOverride === null ? "" : String(billing.saleFeeBpsOverride / 100)}
              className={`${control} w-32`}
            />
          </label>
          <SubmitButton>{w.saveFee}</SubmitButton>
        </ActionForm>
      </Card>
      <LimitOverridesCard
        timeZone={store.timeZone}
        limits={limits.limits}
        overrides={overrides}
        words={CAPACITY_WORDS[lang]}
        locale={locale}
        set={setLimitOverrideAction.bind(null, store.id, owner?.id ?? null)}
        remove={(id) => removeLimitOverrideAction.bind(null, store.id, id)}
      />
      <Card title={fillWords(w.storeStatus, { status: t.storeStatus[state?.status ?? store.status] })} className="flex flex-col gap-3 text-sm" compact>
        {state?.reason && <p className="text-muted">{fillWords(w.reasonOnFile, { reason: state.reason })}</p>}
        {state && state.status !== "active" ? (
          <ActionForm action={reopenStoreForPlatformAction.bind(null, store.id)} className="flex flex-col gap-2" successMessage={w.reopened}>
            <p className="text-muted">{w.reopenNote}</p>
            <div>
              <SubmitButton>{w.reopen}</SubmitButton>
            </div>
          </ActionForm>
        ) : (
          <>
            {blockers.length > 0 && (
              <ul className="list-disc pl-5 text-muted">
                {blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
            <ActionForm action={suspendStoreAction.bind(null, store.id)} className="flex flex-col gap-2" successMessage={w.suspended}>
              <label className="flex flex-col gap-1 font-medium">
                {w.suspendLabel}
                <textarea name="reason" required minLength={5} maxLength={500} rows={2} placeholder={w.whyEmailed} className={`${control} py-2`} />
              </label>
              <div>
                <SubmitButton>{w.suspend}</SubmitButton>
              </div>
            </ActionForm>
            <ActionForm action={closeStoreForPlatformAction.bind(null, store.id)} className="flex flex-col gap-2" successMessage={w.closed}>
              <label className="flex flex-col gap-1 font-medium">
                {w.closeLabel}
                <textarea name="reason" required minLength={5} maxLength={500} rows={2} placeholder={w.whyEmailed} className={`${control} py-2`} />
              </label>
              {blockers.length > 0 && (
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="force" />
                  {w.force}
                </label>
              )}
              <div>
                <SubmitButton>{w.close}</SubmitButton>
              </div>
            </ActionForm>
          </>
        )}
      </Card>
      {!(store.isTemplate || store.starter || store.sandbox || store.house) && (
        <Card title={w.demo} className="flex flex-col gap-3 text-sm" compact>
          <p>{store.demo ? w.demoOn : w.demoOff}</p>
          <div>
            <ActionForm action={storeSwitchAction.bind(null, store.id)}>
              <input type="hidden" name="switch" value="demo" />
              {!store.demo && <input type="hidden" name="on" value="on" />}
              <SubmitButton variant="secondary">{store.demo ? w.demoUnmark : w.demoMark}</SubmitButton>
            </ActionForm>
          </div>
        </Card>
      )}
      <Card title={w.deals} className="flex flex-col gap-3 text-sm" compact>
        <p>{offer.salesOpen ? w.dealsAll : offer.salesPilot ? w.dealsPilot : w.dealsClosed}</p>
        <div className="flex flex-wrap gap-3">
          {!offer.salesOpen && (
            <ActionForm action={storeSwitchAction.bind(null, store.id)}>
              {!offer.salesPilot && <input type="hidden" name="on" value="on" />}
              <SubmitButton variant="secondary">{offer.salesPilot ? w.dealsCloseStore : w.dealsOpenStore}</SubmitButton>
            </ActionForm>
          )}
          <ActionForm action={salesOpenAction}>
            {!offer.salesOpen && <input type="hidden" name="open" value="on" />}
            <SubmitButton variant="secondary">{offer.salesOpen ? w.dealsCloseAll : w.dealsOpenAll}</SubmitButton>
          </ActionForm>
        </div>
        <p className="text-muted">{w.dealsKept}</p>
      </Card>
      <Card title={w.invoices} compact>
        <InvoiceList storeSlug={store.slug} invoices={invoices} date={date} words={t.invoiceList} />
      </Card>

      {/* Design profiles (D176): a platform admin applies one to any store, a store template's included (an unpublished one only there). */}
      <DesignProfilePanel
        timeZone={store.timeZone}
        designs={designs
          .filter((d) => d.readable && (d.published || store.starter))
          .map((d) => ({ ...d, previewHref: designPreviewPath(d.id, null, true), thumbs: thumbs.get(d.id) }))}
        latest={latestDesign}
        apply={applyDesignToStoreAction.bind(null, store.slug)}
        restore={restoreDesignForStoreAction.bind(null, store.slug)}
        canChange={store.status === "active"}
        closedNote={w.closedNote}
        lang={lang}
      />

      {/* The page migration of docs/theme-store.md 4.4 (D241): a dry run only in phase 1. */}
      <Card
        title={w.migration}
        description={w.migrationNote}
        className="text-sm"
        compact
      >
        <ActionForm action={detachDryRunAction.bind(null, store.id)}>
          <SubmitButton variant="secondary">{w.count}</SubmitButton>
        </ActionForm>
      </Card>

      <Card title={w.peopleTitle} className="text-sm" compact>
        {people.length === 0 ? (
          <p className="text-muted">{w.nobody}</p>
        ) : (
          <ul className="divide-y divide-line">
            {people.map((person) => (
              <li key={person.id} className="flex flex-wrap justify-between gap-2 py-2">
                <Link href={`/admin/platform/customers/${person.id}`} className="underline">
                  {person.name || person.email}
                </Link>
                <span className="text-muted">{roleWord(person.role)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
