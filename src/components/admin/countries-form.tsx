import type { ReactNode } from "react";

import { ActionForm, SubmitButton, type FormState } from "@/components/admin/action-form";
import type { SetupMessages } from "@/lib/admin-messages/setup.en";

type CountryOption = { code: string; name: string; currency: string };

/**
 * The countries a store sells to (D178), as the setup wizard and the Countries settings ask them: any number while Several countries is on,
 * else the one country the store sells in. Saved by `setMarkets()`, which keeps a country's prices and settings when it leaves the list.
 * The store's own countries are what it shows; the others are one press away (D939: the step asks where you sell, not to read 28 choices).
 */
export function CountriesForm({
  action,
  countries,
  chosen,
  several,
  submitLabel,
  disabled = false,
  note,
  w,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  countries: readonly CountryOption[];
  /** The store's countries now (its active markets), its own first. */
  chosen: readonly string[];
  /** Several countries is on: any number; else one. */
  several: boolean;
  submitLabel: string;
  /** Read-only, for a member who may not change it. */
  disabled?: boolean;
  note?: ReactNode;
  /** The form's words in the account's language (`SETUP_WORDS[lang].countriesForm`). */
  w: SetupMessages["countriesForm"];
}) {
  const on = new Set(several ? chosen : chosen.slice(0, 1));
  // The store's own first, in its order; with none chosen yet every country is shown.
  const mine = [...on].flatMap((code) => countries.find((country) => country.code === code) ?? []);
  const others = countries.filter((country) => !on.has(country.code));
  const list = (shown: readonly CountryOption[], className = "") => (
    <ul className={`grid gap-2 sm:grid-cols-2 ${className}`}>
      {shown.map((country) => (
        <li key={country.code}>
          <label className="flex min-h-10 items-center gap-3 rounded-md border border-line px-3 text-sm has-[:checked]:border-brand">
            <input type={several ? "checkbox" : "radio"} name="country" value={country.code} defaultChecked={on.has(country.code)} className="size-4" />
            <span className="flex-1">{country.name}</span>
            <span className="text-muted">{country.currency}</span>
          </label>
        </li>
      ))}
    </ul>
  );
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <fieldset disabled={disabled}>
        <legend className="mb-3 text-sm font-medium">{several ? w.several : w.one}</legend>
        {mine.length === 0 ? (
          list(countries)
        ) : (
          <>
            {list(mine)}
            {!disabled && others.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer py-2 text-sm text-ink-2 hover:text-ink">{several ? w.addAnother : w.another}</summary>
                {list(others, "mt-2")}
              </details>
            )}
          </>
        )}
      </fieldset>
      {note}
      {!disabled && (
        <div>
          <SubmitButton>{submitLabel}</SubmitButton>
        </div>
      )}
    </ActionForm>
  );
}
