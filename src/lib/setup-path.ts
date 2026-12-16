/**
 * One path from sign-up to the first sale (D939), pure. A store had two lists with overlapping names: the setup wizard's steps (What you
 * sell, Your business, Where you sell…) and Home's first week (Business, Countries, Delivery…), each with its own rule for what was done.
 * This is the one list both draw: the wizard's own steps (`setupStepsFor()`, which follow the store's features), then opening the store,
 * then what is left before a first sale (delivery prices, real payments once Kaizena Flow takes them, the plan). A step has one name and
 * one rule for done wherever it is shown, so a tick made in the wizard is a tick on Home, before the store opens and after.
 */

import { featureOn, type FeatureSource } from "./store-features";
import { setupStepsFor, type SetupStepId } from "./setup-steps";

/** The steps after the store is open, in order. */
export const AFTER_OPENING = ["shipping", "stripe", "plan"] as const;
export type AfterOpeningId = (typeof AFTER_OPENING)[number];
export type PathStepId = SetupStepId | AfterOpeningId;

/** What the path reads of a store's progress (`getSetupProgress()`). */
export type PathProgress = {
  features: boolean;
  details: boolean;
  countries: boolean;
  bookings: boolean;
  /** Checkout switched on, so shoppers can pay (test payments need no setup). */
  paymentsOn: boolean;
  /** The store's own Stripe account takes real payments. */
  payments: boolean;
  products: boolean;
  shipping: boolean;
  plan: boolean;
};

export type PathStep = {
  id: PathStepId;
  done: boolean;
  /** Where the step is done, under the store's admin (`setup/details`, `settings/shipping`). */
  href: string;
};

/**
 * The store's path. `open` is whether it has been opened, `live` whether Kaizena Flow takes real payments yet (the step is not offered
 * before), `house` Kaizena Flow's own store, which has no plan (D466).
 *
 * Done, one rule per step: what the store sells is settled once the owner has answered or the store is open (its features are in use);
 * Payments is checkout switched on, which a new store has from the start, as it has its country; real payments are their own step after
 * opening. Before the store opens every step of the wizard is done in the wizard; once it is open, checkout is switched on in Settings.
 */
export function setupPath(store: FeatureSource, progress: PathProgress, at: { open: boolean; live: boolean; house: boolean }): PathStep[] {
  const selling = featureOn(store, "shop");
  const done: Record<PathStepId, boolean> = {
    features: progress.features || at.open,
    details: progress.details,
    countries: progress.countries,
    bookings: progress.bookings,
    payments: progress.paymentsOn,
    products: progress.products,
    launch: at.open,
    shipping: progress.shipping,
    stripe: progress.payments,
    plan: progress.plan,
  };
  const href: Record<AfterOpeningId, string> = { shipping: "settings/shipping", stripe: "settings/payments", plan: "billing" };
  // Shipping is a step only while the store sends goods (D1025).
  const after: AfterOpeningId[] = AFTER_OPENING.filter((id) =>
    id === "plan" ? !at.house : selling && (id === "shipping" ? featureOn(store, "shipping") : at.live),
  );
  return [
    ...setupStepsFor(store).map(({ id }) => ({ id, done: done[id], href: id === "payments" && at.open ? "settings/payments" : `setup/${id}` })),
    ...after.map((id) => ({ id, done: done[id], href: href[id] })),
  ];
}

/** The step to do now: the first not done, or null when the path is walked. Before the store opens that is never past opening it. */
export function pathNow(path: readonly PathStep[]): PathStep | null {
  return path.find((step) => !step.done) ?? null;
}

/** Where the wizard resumes: the step to do now while it is one of the wizard's, else its last, opening the store. */
export function wizardResume(path: readonly PathStep[]): SetupStepId {
  const now = pathNow(path);
  return now && isWizardStep(now.id) ? now.id : "launch";
}

/** Whether a step of the path is one of the wizard's (the rest come after opening). */
export function isWizardStep(id: PathStepId): id is SetupStepId {
  return !(AFTER_OPENING as readonly string[]).includes(id);
}

/**
 * A step's name, from the wizard's words (`SETUP_WORDS[lang]`): its own steps by id, a website's country as its country, and the steps
 * after opening. One name wherever the step is shown.
 */
export function pathStepName(
  words: { steps: Record<SetupStepId | "countriesWebsite", string>; home: { after: Record<AfterOpeningId, string> } },
  id: PathStepId,
  selling: boolean,
): string {
  if (!isWizardStep(id)) return words.home.after[id];
  return id === "countries" && !selling ? words.steps.countriesWebsite : words.steps[id];
}

/** What each of the wizard's steps says is done, for its frame's ticks. */
export function wizardDone(path: readonly PathStep[]): Partial<Record<SetupStepId, boolean>> {
  return Object.fromEntries(path.filter((step) => isWizardStep(step.id)).map((step) => [step.id, step.done]));
}
