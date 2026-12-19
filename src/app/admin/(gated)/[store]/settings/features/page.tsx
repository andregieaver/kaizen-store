import type { Metadata } from "next";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { AdminTextScope } from "@/components/admin/admin-text";
import { AfterSaleNote } from "@/components/admin/after-sale-gate";
import { PhoneRow } from "@/components/admin/phone-row";
import { FeaturesView } from "@/components/admin/features-view";
import { countWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { formatMoney } from "@/lib/money";
import { FEATURE_GROUPS, featureCount, featureKept, featureOffered, featuresIn, type FeatureId } from "@/lib/store-features";
import { featureRows } from "@/lib/feature-words";
import { areaTexts } from "@/lib/admin-area";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import { SETTINGS_WORDS } from "@/lib/admin-words/settings";
import { SETTINGS_FEATURES_WORDS } from "@/lib/admin-words/settings-features";
import { REMINDER_HOURS, storeTimeZones } from "@/server/bookings";
import { memberCan, requirePermission } from "@/server/permissions";
import { featureFacts, featureOffer } from "@/server/store-features";
import { extensionOffer } from "@/server/extension-marker";
import { ExtensionMarker } from "@/components/admin/extension-marker";
import { AdminLink } from "@/components/admin/ui/link";
import { EXTENSION_IDS, STORE_ONLY_EXTENSIONS, storeExtensionOn } from "@/lib/extensions";

import { saveBookingSettingsAction, switchFeatureAction } from "./actions";

export const metadata: Metadata = { title: "Features" };

const control = "min-h-11 rounded-md border border-line bg-card px-3 font-normal";

/**
 * The store's features (D178, docs/store-features.md): the online shop's master switch and the features in their groups. Every member who
 * may read the settings sees it; only owners switch. The time zone and the appointment reminder live here, under the switches they serve.
 */
export default async function FeaturesPage({ params }: PageProps<"/admin/[store]/settings/features">) {
  const current = await requirePermission((await params).store, "settings:read");
  const { store } = current;
  const owner = memberCan(current, "owner");
  const lang = adminLangOf(current.account.adminLocale);
  const all = SETTINGS_WORDS[lang];
  const words = { s: all.features, c: COMMON_WORDS[lang].features };
  const w = all.features.times;
  const reminderText = (hours: number, option = false) =>
    hours === 0 ? (option ? w.sendNone : all.features.phone.noReminder) : hours < 48 ? countWords(hours, { one: w.hoursBefore, many: w.hoursBefore }) : countWords(hours / 24, { one: w.daysBefore, many: w.daysBefore });
  const locale = ADMIN_LANG_FACTS[lang].locale;
  const [facts, offer, extensions] = await Promise.all([
    featureFacts(store.id),
    featureOffer(store.id),
    // The extensions the store's account lacks and the catalogue offers (D1065), each with its line and a press to try it free.
    Promise.all(EXTENSION_IDS.filter((id) => !storeExtensionOn(store, id) && !(store.workspace && STORE_ONLY_EXTENSIONS.includes(id))).map(async (id) => ({ id, offer: await extensionOffer(store.slug, id, "settings:read") }))),
  ]);
  const offered = extensions.flatMap((e) => (e.offer ? [{ id: e.id, offer: e.offer }] : []));
  const rows = featureRows(store, facts, (minor, currency) => formatMoney(minor, currency, locale), words);
  // A feature the platform opens step by step (Deals, D464) is shown where it is offered, or already kept on.
  const shown = (id: FeatureId) => featureOffered(id, offer) || featureKept(store, id);

  return (
    <AdminTextScope texts={areaTexts(lang, { settingsFeatures: SETTINGS_FEATURES_WORDS })}>
    <div className="flex flex-col gap-6">
      {/* With the online shop off, what was sold stays reachable while it can still be withdrawn from or returned (D178 step 5). */}
      <AfterSaleNote store={store} />
      <FeaturesView
        base={`/admin/${store.slug}`}
        owner={owner}
        shop={rows.shop}
        groups={FEATURE_GROUPS.map((g) => ({ id: g.id, label: all.features.groups[g.id], rows: featuresIn(g.id).filter((f) => shown(f.id)).map((f) => rows[f.id]) }))}
        count={featureCount(store, shown)}
        onSwitch={switchFeatureAction.bind(null, store.slug)}
      />

      {offered.length > 0 && (
        <section aria-labelledby="extensions-heading" data-feature-extensions className="flex flex-col gap-3">
          <div>
            <h2 id="extensions-heading" className="text-title text-ink">
              {all.features.extensions.title}
            </h2>
            <p className="text-sm text-muted">
              {all.features.extensions.text}{" "}
              <AdminLink href="/admin/account/extensions" className="underline underline-offset-2">
                {COMMON_WORDS[lang].extensions.allExtensions}
              </AdminLink>
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {offered.map((e) => (
              <ExtensionMarker key={e.id} extension={e.id} offer={e.offer} link={false} />
            ))}
          </div>
        </section>
      )}

      {/* Round 34 (D708): on a phone the time zone and the reminder are one row saying what is set. */}
      <div className="max-sm:overflow-hidden max-sm:rounded-panel">
      <PhoneRow flat last title={w.title} sub={`${store.timeZone.replace("_", " ")} · ${reminderText(store.bookingReminderHours)}`} change={all.features.phone.change} done={all.features.phone.done}>
      <section aria-labelledby="times-heading" className="rounded-panel bg-sunken p-4">
        <h2 id="times-heading" className="mb-1 text-title text-ink">
          {w.title}
        </h2>
        <p className="mb-4 text-sm text-muted">{w.text}</p>
        <ActionForm action={saveBookingSettingsAction.bind(null, store.slug)} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-sm font-medium">
            {w.timeZone}
            <select name="timeZone" defaultValue={store.timeZone} disabled={!owner} className={control}>
              {storeTimeZones().map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replace("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            {w.reminder}
            <select name="reminderHours" defaultValue={store.bookingReminderHours} disabled={!owner} className={control}>
              {REMINDER_HOURS.map((hours) => (
                <option key={hours} value={hours}>
                  {reminderText(hours, true)}
                </option>
              ))}
            </select>
            <span className="font-normal text-muted">{w.reminderHint}</span>
          </label>
          {owner ? (
            <div>
              <SubmitButton>{all.common.save}</SubmitButton>
            </div>
          ) : (
            <p className="text-sm text-muted">{all.common.onlyOwner}</p>
          )}
        </ActionForm>
      </section>
      </PhoneRow>
      </div>
    </div>
    </AdminTextScope>
  );
}
