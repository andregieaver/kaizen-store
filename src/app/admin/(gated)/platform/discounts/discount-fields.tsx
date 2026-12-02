import { adminDate, PLATFORM_TIME_ZONE } from "@/lib/admin-date";
import type { PlatformDiscount } from "@/lib/discounts";
import type { PlanOfferDraft } from "@/lib/plan-offers";
import { formatPriceInput } from "@/lib/product-input";
import { countWords, fillWords } from "@/lib/admin-fill";
import type { PlatformMessages } from "@/lib/admin-messages/platform.en";

const control = "min-h-10 rounded-md border border-line bg-card px-3 font-normal";
const label = "flex flex-col gap-1 text-sm font-medium";

/** What deleting a code asks first. */
export const deleteQuestion = (code: string, stores: number, w: PlatformMessages["discounts"]) =>
  fillWords(w.deleteQuestion, { code }) + (stores > 0 ? countWords(stores, w.deleteKeep) : "");

/** `YYYY-MM-DD` of a time, in Norwegian time. */
/** A platform code's days are Kaizena Flow's (`PLATFORM_TIME_ZONE`), as the server reads them back (D786). */
const osloDate = (iso: string) => adminDate(PLATFORM_TIME_ZONE, iso, "iso", "en");

/**
 * The fields of one of Kaizen's plan codes, empty for a new one or filled in to edit one (D31). A campaign (D524) has a name, a start, an
 * end and its plans instead of a code to type (its code is made and kept out of sight) and no limit on uses.
 */
export function PlatformDiscountFields({
  discount,
  currencies,
  w,
  campaign = Boolean(discount?.campaign),
  plans = [],
  draft,
  intervalWords,
}: {
  discount: PlatformDiscount | null;
  currencies: string[];
  w: PlatformMessages["discountFields"];
  campaign?: boolean;
  /** The plans a campaign may name. */
  plans?: { id: string; name: string }[];
  /** A ready offer's starting values for a new one (round 16, D650). */
  draft?: PlanOfferDraft | null;
  /** The plan editor's words for the two billing periods (D927). */
  intervalWords: Record<"month" | "year", string>;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {campaign ? (
        <label className={label}>
          {w.campaignName}
          <input name="campaignName" required maxLength={60} defaultValue={discount?.campaign?.name ?? draft?.name} className={control} />
          {discount && <input type="hidden" name="code" value={discount.code} />}
          <span className="text-xs font-normal text-muted">{w.campaignNameHint}</span>
        </label>
      ) : (
        <label className={label}>
          {w.code}
          <input
            name="code"
            required
            maxLength={40}
            autoCapitalize="characters"
            defaultValue={discount?.code ?? draft?.code}
            className={`${control} font-mono uppercase`}
          />
          <span className="text-xs font-normal text-muted">{w.codeHint}</span>
        </label>
      )}
      <label className={label}>
        {w.gives}
        <select name="kind" defaultValue={discount?.kind ?? "percent"} className={control}>
          <option value="percent">{w.percent}</option>
          <option value="fixed">{w.fixed}</option>
        </select>
      </label>
      <label className={label}>
        {w.percentOff}
        <input
          name="percent"
          type="number"
          min={1}
          max={100}
          defaultValue={discount?.kind === "percent" ? discount.percent : (draft?.percent ?? 20)}
          className={control}
        />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{w.amountOff}</legend>
        <div className="flex flex-wrap gap-2">
          {currencies.map((currency) => {
            const minor = discount?.amounts[currency.toLowerCase()];
            return (
              <label key={currency} className="flex flex-col gap-1 text-xs">
                {currency}
                <input
                  name={`amount_${currency}`}
                  inputMode="decimal"
                  defaultValue={minor ? formatPriceInput(minor, currency) : ""}
                  className={`${control} w-28`}
                />
              </label>
            );
          })}
        </div>
      </fieldset>
      <label className={label}>
        {w.howLong}
        <select name="duration" defaultValue={discount?.duration ?? draft?.duration ?? "repeating"} className={control}>
          <option value="once">{w.once}</option>
          <option value="repeating">{w.repeating}</option>
          <option value="forever">{w.forever}</option>
        </select>
      </label>
      <label className={label}>
        {w.months}
        <input name="durationMonths" type="number" min={1} max={36} defaultValue={discount?.durationMonths ?? draft?.durationMonths ?? 3} className={control} />
      </label>
      <fieldset className="flex flex-col gap-2">
        {/* Monthly or yearly plans only (D927): both ticked, as every code before, is both. */}
        <legend className="mb-1 text-sm font-medium">{w.billed}</legend>
        <div className="flex flex-wrap gap-4">
          {(["month", "year"] as const).map((interval) => (
            <label key={interval} className="flex min-h-10 items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="interval"
                value={interval}
                defaultChecked={!discount?.intervals?.length || discount.intervals.includes(interval)}
                className="size-4"
              />
              {intervalWords[interval]}
            </label>
          ))}
        </div>
      </fieldset>
      {campaign && (
        <label className={label}>
          {w.starts}
          <input name="startsAt" type="date" required defaultValue={discount?.campaign ? osloDate(discount.campaign.startsAt) : (draft?.startsAt ?? "")} className={control} />
        </label>
      )}
      <label className={label}>
        {campaign ? w.ends : w.expires}
        <input name="expiresAt" type="date" required={campaign} defaultValue={discount?.expiresAt ? osloDate(discount.expiresAt) : (draft?.expiresAt ?? "")} className={control} />
      </label>
      {campaign ? (
        plans.length > 0 && (
          <fieldset className="flex flex-col gap-2 sm:col-span-2">
            <legend className="mb-1 text-sm font-medium">{w.plans}</legend>
            <div className="flex flex-wrap gap-4">
              {plans.map((plan) => (
                <label key={plan.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="planIds" value={plan.id} defaultChecked={discount?.campaign?.planIds.includes(plan.id)} className="size-4" />
                  {plan.name}
                </label>
              ))}
            </div>
            <span className="text-xs text-muted">{w.allPlans}</span>
          </fieldset>
        )
      ) : (
        <label className={label}>
          {w.uses}
          <input
            name="maxRedemptions"
            type="number"
            min={1}
            placeholder={w.noLimit}
            defaultValue={discount?.maxRedemptions ?? ""}
            className={control}
          />
        </label>
      )}
      {discount && (
        <label className="flex items-center gap-3 text-sm font-medium sm:col-span-2">
          <input type="checkbox" name="active" defaultChecked={discount.active} className="size-4" />
          {w.on}
        </label>
      )}
    </div>
  );
}
