"use client";

import { useActionState, useEffect, useState, useTransition, type InputHTMLAttributes, type ReactNode } from "react";

import { checkoutAction, vatNumberAction, type CheckoutState } from "@/app/s/[store]/[market]/(shop)/cart/actions";
import { EarlyPresses } from "@/components/early-presses";
import { payHeld, type TermsDisplay } from "@/lib/checkout-terms";
import type { AnswerInput, ShownField } from "@/lib/checkout-rules";
import type { AddressChoice } from "@/lib/customer-addresses";
import type { VatNumberMessage } from "@/lib/vat-text";
import type { CheckoutProblem } from "@/server/checkout";

import { CheckoutTerms } from "./checkout-terms";
import { Dropdown } from "./dropdown";
import { termsKey, useTicked } from "./terms-choice";
import { VatNumberField, type VatNumberFieldLabels } from "./vat-number-field";

export type CheckoutLabels = {
  checkout: string;
  startingPayment: string;
  problems: Record<CheckoutProblem, string>;
};

/** What the shopper must agree to first: downloads (D24), a subscription (D25) or a booked service inside the 14 days (D407). */
export type CheckoutConsents = { digital?: string; subscription?: string; service?: string };

/**
 * The company a business buys for (B2B): asked for when the shopper buys as
 * a business (`ask`), required when the order needs it. Without `ask`, the
 * cart is for a private shopper and keeps no company.
 */
export type CheckoutCompany = {
  ask: boolean;
  required: boolean;
  name: string;
  number: string;
  labels: { legend: string; name: string; number: string; required: string; optional: string };
};

/**
 * The EU VAT number a business may give for reverse charge (D157), asked for under the company's fields where the cart
 * offers it. `initial` is the number as the cart holds it and `message` what the server says of it; `problems` are the
 * texts for what the action can refuse (`vatProblemTexts()`), `unsaved` for a number left unchecked that cannot be.
 */
export type CheckoutVat = {
  /** The field is drawn; false when only `note` is (the goods cannot take a number). */
  offered: boolean;
  initial: string;
  message: VatNumberMessage | null;
  labels: VatNumberFieldLabels;
  problems: Record<string, string>;
  /** One line when the cart's goods cannot take a number (a booking, a subscription): instead of the field. */
  note?: string | null;
};

const sameNumber = (a: string, b: string) =>
  a.replace(/[^0-9A-Za-z+*]/g, "").toUpperCase() === b.replace(/[^0-9A-Za-z+*]/g, "").toUpperCase();

/**
 * Who books, asked for when nothing is paid online (D66): Stripe asks
 * everyone else. Filled in from a signed-in customer.
 */
export type CheckoutContactFields = {
  name: string;
  email: string;
  phone: string;
  labels: { legend: string; name: string; email: string; phone: string };
};

/**
 * Who pays and where the goods go, asked when the store's checkout is Mollie's (D292), whose page asks for neither. Filled in from a signed-in customer;
 * the address only when goods are sent to the shopper, a phone number required when the store's own driver brings them.
 */
export type CheckoutPayerFields = {
  needs: { address: boolean; phone: boolean };
  name: string;
  email: string;
  phone: string;
  line1: string;
  line2: string;
  postalCode: string;
  city: string;
  labels: {
    legend: string;
    name: string;
    email: string;
    phone: string;
    phoneOptional: string;
    address: string;
    line1: string;
    line2: string;
    postalCode: string;
    city: string;
    note: string;
  };
};

/**
 * Buying on the company's payment terms (D293): offered to a signed-in owner or employee of a company with terms, as a choice beside paying now (or as
 * the only way when the store takes no payments now). Chosen, who pays is asked with the billing address the invoice needs, the store's terms of sale
 * are shown as the checkout shows them, and the button places the order with nothing paid.
 */
export type CheckoutTermsChoice = {
  onlyWay: boolean;
  /** "Fjord AS has 30 days to pay. The invoice is due on 19 November 2026." */
  note: string;
  payNow: string;
  name: string;
  email: string;
  phone: string;
  line1: string;
  line2: string;
  postalCode: string;
  city: string;
  phoneNeeded: boolean;
  labels: { choice: string; legend: string; address: string; place: string; note: string };
  payerLabels: CheckoutPayerFields["labels"];
  /** The store's terms of sale (D158), or null when it shows none. */
  display: TermsDisplay | null;
  template: string;
  newTab: string;
};

/**
 * Sends the shopper to payment; stays put and explains if that is not
 * possible. With `consents`, the shopper first ticks each one: that
 * downloads start at once and end the right of withdrawal, and the terms of
 * a subscription.
 */
export function CheckoutButton({
  store,
  market,
  disabled,
  labels,
  consents = {},
  company,
  contact,
  payer,
  vat,
  terms,
  cardsPayAll,
  savedAddresses,
  questions,
}: {
  store: string;
  market: string;
  disabled: boolean;
  labels: CheckoutLabels;
  consents?: CheckoutConsents;
  /** On the cart page (B2B); the checkout page keeps what the cart has. */
  company?: CheckoutCompany;
  /** When the order is paid entirely at the venue (D66). */
  contact?: CheckoutContactFields;
  /** When the store's checkout is Mollie's (D292). */
  payer?: CheckoutPayerFields;
  /** Where the cart offers a business's EU VAT number (D157); only with `company.ask`. */
  vat?: CheckoutVat;
  /** Where the signed-in buyer's company may buy on payment terms (D293). */
  terms?: CheckoutTermsChoice;
  /** Gift cards pay it all (D300 F3): no payment page follows, so the store's terms of sale are shown here and the button places the order. */
  cardsPayAll?: { display: TermsDisplay | null; template: string; newTab: string; place: string };
  /** A signed-in customer's saved addresses in the market's country (D304): choosing one fills the address fields, which stay editable. */
  savedAddresses?: { choices: AddressChoice[]; label: string; typeNew: string };
  /** The store's own questions (D357), in the shopper's language, with what the cart holds of the answers. */
  questions?: { fields: ShownField[]; answers: Record<string, AnswerInput>; legend: string; required: string; consent: string; consentChosen: string; choose: string };
}) {
  const [way, setWay] = useState<"now" | "terms">(terms?.onlyWay ? "terms" : "now");
  const onTerms = Boolean(terms) && way === "terms";
  // On terms, who pays is asked with the billing address, whatever the store's provider would have asked.
  const shownPayer: CheckoutPayerFields | undefined =
    onTerms && terms
      ? {
          needs: { address: true, phone: terms.phoneNeeded },
          name: terms.name,
          email: terms.email,
          phone: terms.phone,
          line1: terms.line1,
          line2: terms.line2,
          postalCode: terms.postalCode,
          city: terms.city,
          labels: { ...terms.payerLabels, legend: terms.labels.legend, address: terms.labels.address, note: terms.labels.note },
        }
      : payer;
  const ticked = useTicked(termsKey(store, market));
  // Kept as typed: a form action resets its fields, and a mistyped number should not be lost.
  const [companyName, setCompanyName] = useState(company?.name ?? "");
  const [companyNumber, setCompanyNumber] = useState(company?.number ?? "");
  const [vatNumber, setVatNumber] = useState(vat?.initial ?? "");
  const [vatChecked, setVatChecked] = useState(vat?.initial ?? "");
  const [vatProblem, setVatProblem] = useState<string | null>(null);
  const [checkingVat, startVatCheck] = useTransition();
  const offersVat = Boolean(vat?.offered && company?.ask);

  /** Asks the server about the typed number (the company typed beside it is kept first); false when it could not be kept. */
  async function checkVat(): Promise<boolean> {
    if (!vat) return true;
    const result = await vatNumberAction(store, market, vatNumber, { name: companyName, number: companyNumber });
    const problem = vat.problems[result.outcome] ?? null;
    setVatProblem(problem);
    if (!problem) setVatChecked(vatNumber);
    return problem === null;
  }

  const [state, action, pending] = useActionState(
    async (_: CheckoutState, form: FormData): Promise<CheckoutState> => {
      // A number typed and not checked is checked first, so pressing pay never leaves it out. VIES being down is not a
      // problem here (VAT is charged and the sale goes on); only a number that cannot be asked about stops it.
      if (offersVat && !sameNumber(vatNumber, vatChecked) && !(await checkVat())) return { problem: null };
      return checkoutAction(
        store,
        market,
        {
          digital: form.get("digitalConsent") === "on",
          subscription: form.get("subscriptionConsent") === "on",
          service: form.get("serviceConsent") === "on",
        },
        company === undefined
          ? undefined
          : company.ask
            ? { name: String(form.get("companyName") ?? ""), number: String(form.get("organisationNumber") ?? "") }
            : null,
        contact
          ? {
              name: String(form.get("contactName") ?? ""),
              email: String(form.get("contactEmail") ?? ""),
              phone: String(form.get("contactPhone") ?? ""),
            }
          : null,
        shownPayer
          ? {
              name: String(form.get("payerName") ?? ""),
              email: String(form.get("payerEmail") ?? ""),
              phone: String(form.get("payerPhone") ?? ""),
              line1: String(form.get("payerLine1") ?? ""),
              line2: String(form.get("payerLine2") ?? ""),
              postalCode: String(form.get("payerPostalCode") ?? ""),
              city: String(form.get("payerCity") ?? ""),
            }
          : null,
        onTerms ? { termsTicked: ticked } : null,
        cardsPayAll && !onTerms ? { termsTicked: ticked } : null,
        questions
          ? Object.fromEntries(
              questions.fields.map((f): [string, AnswerInput] => [
                f.id,
                f.kind === "checkbox"
                  ? form.get(`question_${f.id}`) === "on"
                  : f.kind === "checklist" || f.kind === "select" || f.kind === "radio"
                    ? { options: form.getAll(`question_${f.id}`).map(String).filter(Boolean), consent: form.get(`question_${f.id}_consent`) === "on" }
                    : String(form.get(`question_${f.id}`) ?? ""),
              ]),
            )
          : null,
      );
    },
    { problem: null },
  );
  // On to payment with a full page load (wave 1, 1e): nothing a page added earlier may be in the document where a card is typed.
  const to = state.to;
  useEffect(() => {
    if (to) window.location.assign(to);
  }, [to]);
  const [who, setWho] = useState({ name: contact?.name ?? "", email: contact?.email ?? "", phone: contact?.phone ?? "" });
  // Kept as typed: a form action resets its fields.
  const filled = payer ?? terms;
  const [pays, setPays] = useState({
    name: filled?.name ?? "",
    email: filled?.email ?? "",
    phone: filled?.phone ?? "",
    line1: filled?.line1 ?? "",
    line2: filled?.line2 ?? "",
    postalCode: filled?.postalCode ?? "",
    city: filled?.city ?? "",
  });
  const field = "min-h-11 w-full rounded-md border border-border bg-background px-3";
  return (
    <form action={action} className="flex flex-col gap-3">
      <EarlyPresses />
      {terms && !terms.onlyWay && (
        <fieldset className="flex min-w-0 flex-col gap-2 text-sm">
          <legend className="sr-only">{terms.labels.choice}</legend>
          <label className="flex items-start gap-2">
            <input type="radio" name="way" value="now" checked={way === "now"} onChange={() => setWay("now")} className="mt-0.5 size-4 shrink-0" />
            {terms.payNow}
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="way" value="terms" checked={way === "terms"} onChange={() => setWay("terms")} className="mt-0.5 size-4 shrink-0" />
            <span>
              <span className="font-medium">{terms.labels.choice}</span>
              <span className="block text-muted">{terms.note}</span>
            </span>
          </label>
        </fieldset>
      )}
      {terms?.onlyWay && (
        <p className="text-sm">
          <span className="font-medium">{terms.labels.choice}</span>
          <span className="block text-muted">{terms.note}</span>
        </p>
      )}
      {questions && questions.fields.length > 0 && <Questions questions={questions} field={field} />}
      {company?.ask && (
        <fieldset className="flex min-w-0 flex-col gap-2 text-sm">
          <legend className="mb-1 font-medium">{company.labels.legend}</legend>
          <p className="text-muted">{company.required ? company.labels.required : company.labels.optional}</p>
          <label className="flex flex-col gap-1">
            {company.labels.name}
            <input
              name="companyName"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              required={company.required}
              maxLength={120}
              autoComplete="organization"
              className={field}
            />
          </label>
          <label className="flex flex-col gap-1">
            {company.labels.number}
            <input
              name="organisationNumber"
              value={companyNumber}
              onChange={(e) => setCompanyNumber(e.target.value)}
              required={company.required}
              maxLength={40}
              className={field}
            />
          </label>
          {offersVat && vat && (
            <VatNumberField
              value={vatNumber}
              onChange={(value) => {
                setVatNumber(value);
                setVatProblem(null);
              }}
              onCheck={() => startVatCheck(async () => void (await checkVat()))}
              checking={checkingVat}
              message={sameNumber(vatNumber, vat.initial) ? vat.message : null}
              problem={vatProblem}
              labels={vat.labels}
            />
          )}
          {company?.ask && vat?.note && <p className="text-muted">{vat.note}</p>}
        </fieldset>
      )}
      {contact && (
        <fieldset className="flex min-w-0 flex-col gap-2 text-sm">
          <legend className="mb-1 font-medium">{contact.labels.legend}</legend>
          {(
            [
              ["name", "contactName", contact.labels.name, "text", "name"],
              ["email", "contactEmail", contact.labels.email, "email", "email"],
              ["phone", "contactPhone", contact.labels.phone, "tel", "tel"],
            ] as const
          ).map(([key, name, text, type, autoComplete]) => (
            <label key={key} className="flex flex-col gap-1">
              {text}
              <input
                name={name}
                type={type}
                value={who[key]}
                onChange={(e) => setWho({ ...who, [key]: e.target.value })}
                required
                maxLength={key === "name" ? 120 : 200}
                autoComplete={autoComplete}
                className={field}
              />
            </label>
          ))}
        </fieldset>
      )}
      {shownPayer && (
        <fieldset className="flex min-w-0 flex-col gap-2 text-sm">
          <legend className="mb-1 font-medium">{shownPayer.labels.legend}</legend>
          {(
            [
              ["name", "payerName", shownPayer.labels.name, "text", "name", true, 120],
              ["email", "payerEmail", shownPayer.labels.email, "email", "email", true, 200],
              ["phone", "payerPhone", shownPayer.needs.phone ? shownPayer.labels.phone : shownPayer.labels.phoneOptional, "tel", "tel", shownPayer.needs.phone, 40],
            ] as const
          ).map(([key, name, text, type, autoComplete, required, max]) => (
            <label key={key} className="flex flex-col gap-1">
              {text}
              <input
                name={name}
                type={type}
                value={pays[key]}
                onChange={(e) => setPays({ ...pays, [key]: e.target.value })}
                required={required}
                maxLength={max}
                autoComplete={autoComplete}
                className={field}
              />
            </label>
          ))}
          {shownPayer.needs.address && (
            <>
              <p className="mt-2 font-medium">{shownPayer.labels.address}</p>
              {savedAddresses && (
                <Dropdown
                  label={savedAddresses.label}
                  value={savedAddresses.choices.find((c) => c.line1 === pays.line1 && c.postalCode === pays.postalCode && c.city === pays.city && c.line2 === pays.line2)?.id ?? ""}
                  options={[...savedAddresses.choices.map((c) => ({ value: c.id, label: c.label })), { value: "", label: savedAddresses.typeNew }]}
                  onChange={(id) => {
                    const chosen = savedAddresses.choices.find((c) => c.id === id);
                    setPays({ ...pays, ...(chosen ? { line1: chosen.line1, line2: chosen.line2, postalCode: chosen.postalCode, city: chosen.city } : { line1: "", line2: "", postalCode: "", city: "" }) });
                  }}
                />
              )}
              {(
                [
                  ["line1", "payerLine1", shownPayer.labels.line1, "address-line1", true, 200],
                  ["line2", "payerLine2", shownPayer.labels.line2, "address-line2", false, 200],
                  ["postalCode", "payerPostalCode", shownPayer.labels.postalCode, "postal-code", true, 20],
                  ["city", "payerCity", shownPayer.labels.city, "address-level2", true, 100],
                ] as const
              ).map(([key, name, text, autoComplete, required, max]) => (
                <label key={key} className="flex flex-col gap-1">
                  {text}
                  <input
                    name={name}
                    value={pays[key]}
                    onChange={(e) => setPays({ ...pays, [key]: e.target.value })}
                    required={required}
                    maxLength={max}
                    autoComplete={autoComplete}
                    className={field}
                  />
                </label>
              ))}
            </>
          )}
          <p className="text-muted">{shownPayer.labels.note}</p>
        </fieldset>
      )}
      {(["subscription", "digital", "service"] as const).map(
        (kind) =>
          consents[kind] && (
            <label key={kind} className="flex items-start gap-2 text-sm">
              <input type="checkbox" name={`${kind}Consent`} required className="mt-0.5 size-4 shrink-0" />
              {consents[kind]}
            </label>
          ),
      )}
      {onTerms && terms?.display && <CheckoutTerms store={store} market={market} display={terms.display} template={terms.template} newTab={terms.newTab} />}
      {!onTerms && cardsPayAll?.display && (
        <CheckoutTerms store={store} market={market} display={cardsPayAll.display} template={cardsPayAll.template} newTab={cardsPayAll.newTab} />
      )}
      <button
        type="submit"
        disabled={
          disabled ||
          pending ||
          Boolean(to) ||
          (onTerms && payHeld(terms?.display ?? null, ticked)) ||
          (!onTerms && Boolean(cardsPayAll) && payHeld(cardsPayAll?.display ?? null, ticked))
        }
        className="min-h-12 button-primary px-4 font-medium disabled:opacity-40"
      >
        {pending || to ? labels.startingPayment : onTerms && terms ? terms.labels.place : cardsPayAll ? cardsPayAll.place : labels.checkout}
      </button>
      <p role="status" aria-live="polite" className="text-sm">
        {state.problem && labels.problems[state.problem]}
      </p>
    </form>
  );
}

/**
 * A tick list (task 3): one box per option, the `none` option clearing the others (and ticking another clears it), and for a sensitive list
 * (GDPR article 9, such as allergies) a consent box the shopper must tick once an option other than `none` is ticked. The server checks it all
 * again (`cleanAnswers()`).
 */
function Checklist({
  field,
  answer,
  consentWords,
  label,
  span,
}: {
  field: ShownField;
  answer: AnswerInput | undefined;
  consentWords: string;
  label: ReactNode;
  span: string;
}) {
  const kept = answer && typeof answer === "object" ? answer : { options: [], consent: false };
  const [ticked, setTicked] = useState<string[]>(kept.options);
  const noneId = field.options.find((o) => o.none)?.id;
  const needsConsent = field.sensitive && ticked.some((id) => id !== noneId);
  const toggle = (id: string, on: boolean) =>
    setTicked((was) => (!on ? was.filter((x) => x !== id) : id === noneId ? [id] : [...was.filter((x) => x !== noneId), id]));
  return (
    <fieldset data-width={field.width} className={`flex min-w-0 flex-col gap-1 ${span}`}>
      <legend className="mb-1">{label}</legend>
      {field.help && <p className="text-muted">{field.help}</p>}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {field.options.map((o) => (
          <label key={o.id} className="flex items-start gap-2">
            <input
              type="checkbox"
              name={`question_${field.id}`}
              value={o.id}
              checked={ticked.includes(o.id)}
              onChange={(e) => toggle(o.id, e.target.checked)}
              className="mt-0.5 size-4 shrink-0"
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {needsConsent && (
        <label className="mt-1 flex items-start gap-2">
          <input type="checkbox" name={`question_${field.id}_consent`} defaultChecked={kept.consent} required className="mt-0.5 size-4 shrink-0" />
          <span>{consentWords}</span>
        </label>
      )}
    </fieldset>
  );
}

/**
 * A typed question's three rows (its words, its box, its help) on the grid's own rows from a tablet's width up (CSS subgrid), so two halves next
 * to each other keep their words, boxes and help lines level, whichever has a longer label or a help line (task 2; a help line under one half
 * pushed the other's box down when each half was its own column).
 */
const ROWS = "sm:row-span-3 sm:grid sm:grid-rows-subgrid sm:gap-y-1";

/**
 * How the cart's input asks each kind typed in one line (task 4): the browser's own number, date, email and phone inputs, which the server
 * checks again (`cleanAnswers()`); a number's lowest and highest and a date's earliest and latest day come as `min` and `max`.
 */
const INPUT_OF: Partial<Record<ShownField["kind"], InputHTMLAttributes<HTMLInputElement>>> & { text: InputHTMLAttributes<HTMLInputElement> } = {
  text: { type: "text", maxLength: 500 },
  number: { type: "number", inputMode: "numeric", step: 1 },
  date: { type: "date" },
  email: { type: "email", maxLength: 254, autoComplete: "off" },
  phone: { type: "tel", inputMode: "tel", maxLength: 32, autoComplete: "off" },
};

/**
 * A select or radio buttons (task 4): one option. A select is the storefront's `Dropdown` (D82), never a native select, with its choice in a
 * hidden field; it starts on Choose, which is no answer. A sensitive one shows its consent box once an option is chosen, as a tick list does.
 */
function Choice({
  field,
  answer,
  consentWords,
  chooseWord,
  label,
  span,
}: {
  field: ShownField;
  answer: AnswerInput | undefined;
  consentWords: string;
  chooseWord: string;
  label: ReactNode;
  span: string;
}) {
  const kept = answer && typeof answer === "object" ? answer : { options: [], consent: false };
  const [chosen, setChosen] = useState<string>(kept.options[0] ?? "");
  const consent = field.sensitive && chosen !== "" && (
    <label className="mt-1 flex items-start gap-2">
      <input type="checkbox" name={`question_${field.id}_consent`} defaultChecked={kept.consent} required className="mt-0.5 size-4 shrink-0" />
      <span>{consentWords}</span>
    </label>
  );
  if (field.kind === "select") {
    return (
      <div data-width={field.width} className={`flex min-w-0 flex-col gap-1 ${span} ${ROWS}`}>
        <span className="flex flex-1 items-end">
          <span>{label}</span>
        </span>
        <Dropdown
          label={field.label}
          hideLabel
          value={chosen}
          options={[{ value: "", label: chooseWord }, ...field.options.map((o) => ({ value: o.id, label: o.label }))]}
          onChange={setChosen}
        />
        <input type="hidden" name={`question_${field.id}`} value={chosen} />
        {field.help && <span className="text-muted">{field.help}</span>}
        {consent}
      </div>
    );
  }
  return (
    <fieldset data-width={field.width} className={`flex min-w-0 flex-col gap-1 ${span}`}>
      <legend className="mb-1">{label}</legend>
      {field.help && <p className="text-muted">{field.help}</p>}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {field.options.map((o) => (
          <label key={o.id} className="flex items-start gap-2">
            <input
              type="radio"
              name={`question_${field.id}`}
              value={o.id}
              checked={chosen === o.id}
              onChange={() => setChosen(o.id)}
              required={field.required}
              className="mt-0.5 size-4 shrink-0"
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {consent}
    </fieldset>
  );
}

/**
 * The store's own questions (D357): a text or a box each, kept as typed while the form is sent (`defaultValue` from the cart). Two half-width
 * questions next to each other share a line and one alone takes its left half (task 2): a two-column grid, a full one spanning both, from a
 * tablet's width up. On a phone every question is full width. (Not a container query: the cart's summary column is narrower on a desktop
 * than the whole page on a phone, which drew halves on the phone and none on the desktop.)
 */
function Questions({ questions, field }: { questions: NonNullable<Parameters<typeof CheckoutButton>[0]["questions"]>; field: string }) {
  return (
    <fieldset className="min-w-0 text-sm" data-checkout-questions>
      <legend className="mb-3 font-medium">{questions.legend}</legend>
      <div className="grid grid-cols-1 gap-x-3 gap-y-2 sm:grid-cols-2">
        {questions.fields.map((f) => {
          const answer = questions.answers[f.id];
          const label = (
            <>
              {f.label}
              {f.required && <span className="text-muted"> ({questions.required})</span>}
            </>
          );
          const span = f.width === "half" ? "" : "sm:col-span-2";
          if (f.kind === "checklist") return <Checklist key={f.id} field={f} answer={answer} consentWords={questions.consent} label={label} span={span} />;
          if (f.kind === "select" || f.kind === "radio")
            return <Choice key={f.id} field={f} answer={answer} consentWords={questions.consentChosen} chooseWord={questions.choose} label={label} span={span} />;
          return f.kind === "checkbox" ? (
            <label key={f.id} data-width={f.width} className={`flex items-start gap-2 ${span}`}>
              <input type="checkbox" name={`question_${f.id}`} defaultChecked={answer === true} required={f.required} className="mt-0.5 size-4 shrink-0" />
              <span>
                {label}
                {f.help && <span className="block text-muted">{f.help}</span>}
              </span>
            </label>
          ) : (
            <label key={f.id} data-width={f.width} className={`flex min-w-0 flex-col gap-1 ${span} ${ROWS}`}>
              {/* The words take the spare height, so two halves' boxes line up when one label wraps. */}
              <span className="flex flex-1 items-end">
                <span>{label}</span>
              </span>
              {f.kind === "textarea" ? (
                <textarea
                  name={`question_${f.id}`}
                  defaultValue={typeof answer === "string" ? answer : ""}
                  required={f.required}
                  maxLength={2000 /* FIELD_LONG_ANSWER_MAX: a type-only import keeps the rules out of the cart's scripts */}
                  rows={3}
                  className="w-full rounded-md border border-border bg-background px-3 py-2"
                />
              ) : (
                <input
                  name={`question_${f.id}`}
                  defaultValue={typeof answer === "string" ? answer : ""}
                  required={f.required}
                  {...(INPUT_OF[f.kind] ?? INPUT_OF.text)}
                  min={f.min ?? undefined}
                  max={f.max ?? undefined}
                  className={field}
                />
              )}
              {f.help && <span className="text-muted">{f.help}</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
