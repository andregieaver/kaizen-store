import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { AddedProductNote } from "@/components/admin/added-product-note";
import { BusinessDetailsFields } from "@/components/admin/business-details-fields";
import { CountriesForm } from "@/components/admin/countries-form";
import { FeatureQuestion, type QuestionWarning } from "@/components/admin/feature-question";
import { SetupFrame } from "@/components/admin/setup-frame";
import { StoreDraftsSection } from "@/components/admin/store-drafts-section";
import { AdminTextScope } from "@/components/admin/admin-text";
import { StripeAccountPanel } from "@/components/admin/stripe-account-panel";
import { ButtonLink } from "@/components/admin/ui";
import { marketPath, staffStoreHref, storeBase, storeHref } from "@/lib/paths";
import { type Membership } from "@/server/auth";
import { memberCan, requireMemberAny } from "@/server/permissions";
import { getPaymentSettings } from "@/server/settings";
import {
  getSetupProgress,
  isSetupStep,
  listStoreProducts,
  setupStepsFor,
  starterTitleOf,
  type SetupProgress,
} from "@/server/setup";
import { setupPathOf } from "@/server/setup-path";
import { addedProduct } from "@/server/quick-product";
import { featureFacts } from "@/server/store-features";
import { listCountries } from "@/server/stores";
import { storeThemePurchases } from "@/server/theme-prices";

import { answersForFeatures, QUESTION_FEATURES } from "@/lib/onboarding";
import { pathStepName, wizardDone, type PathStep } from "@/lib/setup-path";
import { nextSetupStep, stepApplies } from "@/lib/setup-steps";
import { FEATURES_BY_ID, featureOn, kindFeature, kindOffered } from "@/lib/store-features";
import { featureWarnings } from "@/lib/feature-words";
import { countWords, fillWords } from "@/lib/admin-fill";
import { adminLangOf } from "@/lib/admin-lang";
import type { SetupMessages } from "@/lib/admin-messages/setup.en";
import { formatMoney } from "@/lib/money";
import { priceText } from "@/lib/theme-prices";
import { areaTexts } from "@/lib/admin-area";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import { HOME_WORDS } from "@/lib/admin-words/home";
import { HOME_DRAFTS_WORDS } from "@/lib/admin-words/home-drafts";
import { PAYMENTS_WORDS } from "@/lib/admin-words/payments";
import { PRODUCTS_WORDS } from "@/lib/admin-words/products";
import { SETTINGS_WORDS } from "@/lib/admin-words/settings";
import { SETUP_WORDS } from "@/lib/admin-words/setup";
import {
  chooseFeaturesAction,
  openStoreAction,
  removeDemoProductsAction,
  saveCountriesAction,
  saveDetailsAction,
} from "../actions";
import { QuickForm } from "../../products/quick-form";

type Props = PageProps<"/admin/[store]/setup/[step]">;

// A fixed tab title: one read from the account would stream the metadata into the body (see the sign-in pages, D312 A1).
export const metadata: Metadata = { title: SETUP_WORDS.en.title };


export default async function SetupStepPage({ params, searchParams }: Props) {
  const { store: slug, step } = await params;
  if (!isSetupStep(step)) notFound();
  const member = await requireMemberAny(slug);
  const progress = await getSetupProgress(member.store);

  if (!memberCan(member, "owner")) {
    return (
      <p className="mx-auto max-w-2xl text-sm">
        {fillWords(SETUP_WORDS[adminLangOf(member.account.adminLocale)].ownerOnly, { name: member.store.name })}
      </p>
    );
  }

  // The wizard follows the store's features (D178 step 6): a step the store does not have resumes the wizard where it is.
  if (!stepApplies(step, member.store)) redirect(`/admin/${member.store.slug}/setup`);
  const selling = featureOn(member.store, "shop");
  const w = SETUP_WORDS[adminLangOf(member.account.adminLocale)];
  // The steps named in the account's language: the countries step is "Your country" for a website, as `setupStepsFor()` names it.
  const steps = setupStepsFor(member.store).map((s) => ({ ...s, title: s.id === "countries" && !selling ? w.steps.countriesWebsite : w.steps[s.id] }));
  // One path, one rule for done (D939): the frame's ticks are Home's.
  const path = setupPathOf(member.store, progress);
  const frame = { storeSlug: member.store.slug, storeName: member.store.name, steps, step, done: wizardDone(path), w: w.frame };

  switch (step) {
    case "features":
      return (
        <SetupFrame
          {...frame}
          title={w.features.title}
          intro={<><span className="sm:hidden">{w.features.phoneIntro}</span><span className="max-sm:hidden">{w.features.intro}</span></>}
        >
          <FeaturesStep member={member} answered={progress.features} w={w} />
          {/* Or let the AI build the whole store (D409): the Dream Factory, for the store's owners. */}
          {memberCan(member, "owner") && (
            <p className="mt-8 text-body">
              <Link href={`/admin/${member.store.slug}/dream-factory`} className="underline">
                {HOME_WORDS[adminLangOf(member.account.adminLocale)].dream.offer}
              </Link>
            </p>
          )}
          {/* Or let the AI draft the pages from a few sentences (D351): nothing is on the site until the owner publishes. */}
          <div className="mt-8">
            <AdminTextScope texts={areaTexts(adminLangOf(member.account.adminLocale), { homeDrafts: HOME_DRAFTS_WORDS })}>
              <Suspense fallback={null}>
                <StoreDraftsSection storeId={member.store.id} storeSlug={member.store.slug} offerStart />
              </Suspense>
            </AdminTextScope>
          </div>
        </SetupFrame>
      );
    case "details":
      return (
        <SetupFrame
          {...frame}
          title={w.details.title}
          intro={w.details.intro}
        >
          <DetailsStep member={member} w={w} />
        </SetupFrame>
      );
    case "countries":
      return (
        <SetupFrame
          {...frame}
          title={selling ? w.countries.title : w.countries.titleWebsite}
          intro={selling ? w.countries.intro : w.countries.introWebsite}
        >
          <CountriesStep member={member} w={w} />
        </SetupFrame>
      );
    case "bookings":
      return (
        <SetupFrame
          {...frame}
          title={w.bookings.title}
          intro={w.bookings.intro}
        >
          <BookingsStep member={member} progress={progress} w={w} />
        </SetupFrame>
      );
    case "payments":
      return (
        <SetupFrame
          {...frame}
          title={w.payments.title}
          intro={w.payments.intro}
        >
          <PaymentsStep member={member} w={w} />
        </SetupFrame>
      );
    case "products":
      return (
        <SetupFrame
          {...frame}
          title={w.products.title}
          // No product of the owner's own yet (D941): the step is the quick form, the demo products under it.
          intro={progress.counts.ownProducts === 0 ? (featureOn(member.store, "shipping") ? w.products.introFirst : w.products.introFirstNoStock) : w.products.intro}
        >
          <ProductsStep member={member} progress={progress} w={w} added={(await searchParams).added} />
        </SetupFrame>
      );
    case "launch":
      return (
        <SetupFrame
          {...frame}
          // Once the store is open (D937) the step says so: the moment the owner worked towards, not the checklist before it.
          title={member.store.setupCompletedAt ? (selling ? w.launch.openTitleStore : w.launch.openTitleWebsite) : w.launch.title}
          intro={member.store.setupCompletedAt ? (selling ? w.launch.openIntroStore : w.launch.openIntroWebsite) : w.launch.intro}
        >
          <LaunchStep member={member} progress={progress} path={path} w={w} />
        </SetupFrame>
      );
  }
}

const moneyIn = (locale: string) => (minor: number, currency: string) => formatMoney(minor, currency, locale);

async function FeaturesStep({ member, answered, w }: { member: Membership; answered: boolean; w: SetupMessages }) {
  const { store } = member;
  const [facts, starter] = await Promise.all([featureFacts(store.id), starterTitleOf(store)]);
  // What switching off a feature that is on now would mean, for the form's tick (the Features page's confirmation, D178).
  const locale = store.markets[0]?.locale ?? "en";
  const lang = adminLangOf(member.account.adminLocale);
  const featureWords = { s: SETTINGS_WORDS[lang].features, c: COMMON_WORDS[lang].features };
  // The line that says which features stop with it is left out: the question asks about each of them on its own.
  const asleep = featureWords.s.warnings.asleep;
  const sleeping = (line: string) => [asleep.one, asleep.many].some((template) => line.endsWith(template.split("{labels}")[1] ?? template));
  const warnings: QuestionWarning[] = QUESTION_FEATURES.filter((id) => featureOn(store, id)).flatMap((id) => {
    const lines = featureWarnings(id, facts, store, moneyIn(locale), featureWords).filter((line) => !sleeping(line));
    return lines.length > 0 ? [{ label: featureWords.c.labels[id] ?? FEATURES_BY_ID[id].label, lines }] : [];
  });
  return (
    <FeatureQuestion
      action={chooseFeaturesAction.bind(null, store.slug)}
      answers={answersForFeatures(store)}
      warnings={warnings}
      w={w}
      note={starter && !answered ? fillWords(w.features.fromStarter, { name: starter }) : answered ? w.features.answered : null}
    />
  );
}

async function DetailsStep({ member, w }: { member: Membership; w: SetupMessages }) {
  const { store } = member;
  const countries = await listCountries();
  const d = store.details;
  return (
    <ActionForm action={saveDetailsAction.bind(null, store.slug)} className="flex flex-col gap-4">
      <BusinessDetailsFields name={store.name} details={d} countries={countries} fallbackEmail={member.account.email} w={w.businessFields} />
      <div>
        <SubmitButton>{w.saveAndContinue}</SubmitButton>
      </div>
    </ActionForm>
  );
}

async function CountriesStep({ member, w }: { member: Membership; w: SetupMessages }) {
  const { store } = member;
  const countries = await listCountries();
  const several = featureOn(store, "countries");
  return (
    <CountriesForm
      action={saveCountriesAction.bind(null, store.slug)}
      countries={countries}
      chosen={store.keptMarkets.map((m) => m.code)}
      several={several}
      submitLabel={w.saveAndContinue}
      w={w.countriesForm}
      note={
        <p className="text-sm text-muted">
          {featureOn(store, "shop") && w.countries.priceNote}
          {!several && ` ${w.countries.severalNote}`}
        </p>
      }
    />
  );
}

async function PaymentsStep({ member, w }: { member: Membership; w: SetupMessages }) {
  const { store } = member;
  const settings = await getPaymentSettings(store);
  return (
    <div className="flex flex-col gap-4">
      {settings.modes.includes("test") ? (
        <p role="status" className="rounded-md border border-line p-3 text-sm">
          {w.payments.testOn}
        </p>
      ) : (
        <p role="status" className="rounded-md border border-line p-3 text-sm">
          {w.payments.notYet}
        </p>
      )}
      {settings.modes.includes("live") && (
        <AdminTextScope texts={areaTexts(adminLangOf(member.account.adminLocale), { payments: PAYMENTS_WORDS })}>
          <StripeAccountPanel
            storeSlug={store.slug}
            mode="live"
            account={settings.accounts.live}
            isOwner={memberCan(member, "owner")}
            title={w.payments.realTitle}
            words={PAYMENTS_WORDS[adminLangOf(member.account.adminLocale)].stripe}
          />
        </AdminTextScope>
      )}
      <p className="text-sm text-muted">
        {w.payments.settingsBefore}{" "}
        <Link href={`/admin/${store.slug}/settings/payments`} className="underline">
          {w.payments.settingsLink}
        </Link>
        .
      </p>
      <div>
        <Link
          href={`/admin/${store.slug}/setup/products`}
          className="inline-flex min-h-10 items-center rounded-pill bg-brand px-4 text-sm font-medium text-brand-ink"
        >
          {w.continue}
        </Link>
      </div>
    </div>
  );
}

function BookingsStep({ member, progress, w }: { member: Membership; progress: SetupProgress; w: SetupMessages }) {
  const { store } = member;
  const base = `/admin/${store.slug}`;
  const rows = [
    ...(featureOn(store, "appointments")
      ? [{ done: progress.counts.staff > 0, label: fillWords(w.bookings.staff, { count: progress.counts.staff }), href: `${base}/bookings/staff` }]
      : []),
    ...(featureOn(store, "bookings")
      ? [{ done: progress.counts.units > 0, label: fillWords(w.bookings.units, { count: progress.counts.units }), href: `${base}/bookings/units` }]
      : []),
  ];
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-2 text-sm">
        {rows.map((row) => (
          <li key={row.href} className="flex items-baseline gap-2">
            <span aria-hidden="true">{row.done ? "✓" : "○"}</span>
            <span className="flex-1">
              <span className="sr-only">{row.done ? w.done : w.notDone}</span>
              {row.label}
            </span>
            <Link href={row.href} className="underline">
              {row.done ? w.bookings.change : w.bookings.setUp}
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">
        {fillWords(w.bookings.timeZone, { zone: store.timeZone })}{" "}
        <Link href={`${base}/settings/features`} className="underline">
          {w.bookings.features}
        </Link>
        .
      </p>
      <div>
        <Link
          href={`${base}/setup/${nextSetupStep("bookings", store)}`}
          className="inline-flex min-h-10 items-center rounded-pill bg-brand px-4 text-sm font-medium text-brand-ink"
        >
          {w.continue}
        </Link>
      </div>
    </div>
  );
}

async function ProductsStep({ member, progress, w, added: addedId }: { member: Membership; progress: SetupProgress; w: SetupMessages; added: string | string[] | undefined }) {
  const { store } = member;
  const lang = adminLangOf(member.account.adminLocale);
  const [products, added] = await Promise.all([listStoreProducts(store), typeof addedId === "string" ? addedProduct(store, addedId) : null]);
  // A first product in four fields (D941), while the store has none of its own: the step's one main action.
  const first = progress.counts.ownProducts === 0;
  const list =
    products.length === 0 ? (
      <p className="text-sm">{w.products.none}</p>
    ) : (
      <ul className="divide-y divide-line rounded-md border border-line text-sm">
        {products.map((product) => (
          <li key={product.handle} className="flex justify-between gap-4 px-3 py-2">
            <span>{product.title}</span>
            <span className="text-muted">
              {product.status !== "active"
                ? w.products.draft
                : kindOffered(store, product.kind)
                  ? w.products.published
                  : fillWords(w.products.notShown, { feature: COMMON_WORDS[lang].features.labels[kindFeature(product.kind)!] ?? FEATURES_BY_ID[kindFeature(product.kind)!].label })}
            </span>
          </li>
        ))}
      </ul>
    );
  const onward = "inline-flex min-h-10 items-center rounded-pill px-4 text-sm font-medium";
  return (
    <div className="flex flex-col gap-4">
      {added && (
        <AddedProductNote
          added={added}
          slug={store.slug}
          storefront={store.markets[0] ? staffStoreHref(store, `${storeHref(store.slug, marketPath(store.slug, store.markets[0].slug))}/p/${added.handle}`) : null}
          w={PRODUCTS_WORDS[lang].quick}
        />
      )}
      {first && <QuickForm member={member} demoProducts={progress.counts.untouchedDemo} from="setup" />}
      {first && progress.counts.demoProducts > 0 && (
        <div className="mt-4 flex flex-col gap-1 border-t border-line pt-6">
          <h2 className="text-body-strong text-ink">{w.products.demoTitle}</h2>
          <p className="text-sm text-muted">{w.products.intro}</p>
        </div>
      )}
      {list}
      {!first && (
        <p className="text-sm">
          <Link href={`/admin/${store.slug}/products/new`} className="underline">
            {w.products.addOwn}
          </Link>{" "}
          {w.products.addOwnAfter}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Link href={`/admin/${store.slug}/setup/launch`} className={`${onward} ${first ? "border border-line bg-card" : "bg-brand text-brand-ink"}`}>
          {progress.counts.demoProducts > 0 ? w.products.keep : w.continue}
        </Link>
        {progress.counts.demoProducts > 0 && (
          <ActionForm action={removeDemoProductsAction.bind(null, store.slug)}>
            <SubmitButton variant="secondary">
              {countWords(progress.counts.demoProducts, w.products.remove)}
            </SubmitButton>
          </ActionForm>
        )}
      </div>
    </div>
  );
}

async function LaunchStep({ member, progress, path, w }: { member: Membership; progress: SetupProgress; path: PathStep[]; w: SetupMessages }) {
  // A premium theme live before opening is paid when the store opens (D286): said before the button that opens it.
  const owed = (await storeThemePurchases(member.store.id)).filter((purchase) => purchase.status === "owed");
  const { store } = member;
  // A website (the online shop off, D178) has no checkout or products to set up: it opens with its details and country.
  const selling = featureOn(store, "shop");
  const items = [
    { done: progress.features, label: w.launch.whatYouSell, href: "setup/features", required: false },
    { done: progress.details, label: w.launch.details, href: "setup/details", required: true },
    { done: progress.countries, label: selling ? w.launch.oneCountry : w.launch.yourCountry, href: "setup/countries", required: true },
    ...(stepApplies("bookings", store) ? [{ done: progress.bookings, label: w.launch.bookings, href: "setup/bookings", required: false }] : []),
    ...(selling
      ? [
          { done: progress.paymentsOn, label: w.launch.checkout, href: "setup/payments", required: false },
          {
            done: progress.products,
            label: progress.counts.demoProducts > 0 ? w.launch.demoReplaced : w.launch.products,
            href: "setup/products",
            required: false,
          },
        ]
      : []),
  ];
  const checklist = (list: { done: boolean; label: string; href: string; required: boolean }[]) => (
    <ul className="flex flex-col gap-2 text-sm">
      {list.map((item) => (
        <li key={item.label} className="flex items-baseline gap-2">
          <span aria-hidden="true">{item.done ? "✓" : "○"}</span>
          <span className="flex-1">
            <span className="sr-only">{item.done ? w.done : w.notDone}</span>
            {item.label}
            {!item.required && !item.done && <span className="text-muted">{w.launch.canWait}</span>}
          </span>
          {!item.done && (
            <Link href={`/admin/${store.slug}/${item.href}`} className="underline">
              {w.launch.finish}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
  const address = storeHref(store.slug, storeBase(store.slug));
  // What is left once the store is open is the path's (D939): the wizard's steps that were skipped and the ones after opening, by the
  // names and the rule Home shows them with.
  const left = path
    .filter((item) => !item.done && item.id !== "launch")
    .map((item) => ({ done: false, label: pathStepName(w, item.id, selling), href: item.href, required: true }));
  // Open (D937): the address to share and the two places to go, then only what is left; the checklist of what is done has had its use.
  if (store.setupCompletedAt) {
    return (
      <div className="flex flex-col gap-6">
        <div role="status" className="flex flex-col gap-4 rounded-card bg-brand-soft p-5 sm:p-6">
          <p className="flex items-center gap-3">
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-brand text-brand-ink">
              <Check className="size-5" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="sr-only">{selling ? w.launch.openStore : w.launch.openWebsite}</span>
              <span className="text-caption text-ink-2">{w.launch.address}</span>
              <a href={address} target="_blank" rel="noreferrer" className="truncate text-body-strong text-ink underline underline-offset-2">
                {address.replace(/^https?:\/\//, "")}
              </a>
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink kind="main" size="header" href={address} target="_blank" prefetch={false}>
              {w.launch.viewStore}
            </ButtonLink>
            <ButtonLink kind="secondary" size="header" href={`/admin/${store.slug}`}>
              {w.launch.overview}
            </ButtonLink>
          </div>
        </div>
        {left.length > 0 && (
          <div className="flex flex-col gap-2">
            <h2 className="text-body-strong text-ink">{w.launch.stillToDo}</h2>
            {checklist(left)}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      {checklist(items)}
      {(
        <ActionForm action={openStoreAction.bind(null, store.slug)} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton disabled={!progress.readyToOpen}>{selling ? w.launch.openMyStore : w.launch.openMyWebsite}</SubmitButton>
            <Link href={storeHref(store.slug, storeBase(store.slug))} className="text-sm underline" target="_blank">
              {selling ? w.launch.previewStore : w.launch.previewWebsite}
            </Link>
          </div>
          {!progress.readyToOpen && (
            <p className="text-sm text-muted">{selling ? w.launch.notReadyStore : w.launch.notReadyWebsite}</p>
          )}
          {owed.map((purchase) => (
            <p key={purchase.id} className="text-sm" data-theme-price="">
              {fillWords(w.launch.themeCharge, { theme: purchase.title, price: priceText(purchase.price) })}
            </p>
          ))}
        </ActionForm>
      )}
    </div>
  );
}
