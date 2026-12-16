import { describe, expect, it } from "vitest";

import { isWizardStep, pathNow, setupPath, wizardDone, wizardResume, type PathProgress } from "./setup-path";

const NEW: PathProgress = { features: false, details: false, countries: true, bookings: true, paymentsOn: true, payments: false, products: false, shipping: false, plan: true };
const closed = { open: false, live: false, house: false };
const opened = { ...closed, open: true };
const ids = (path: ReturnType<typeof setupPath>) => path.map((step) => step.id);

describe("one path from sign-up to the first sale (D939)", () => {
  it("is the wizard's steps, opening the store, then what is left before a sale", () => {
    expect(ids(setupPath(["shop", "shipping"], NEW, closed))).toEqual(["features", "details", "countries", "payments", "products", "launch", "shipping", "plan"]);
    // Real payments are a step once Kaizena Flow takes them; bookings while a booking feature is on.
    expect(ids(setupPath(["shop", "shipping", "appointments"], NEW, { ...closed, live: true }))).toEqual([
      "features",
      "details",
      "countries",
      "bookings",
      "payments",
      "products",
      "launch",
      "shipping",
      "stripe",
      "plan",
    ]);
  });

  it("gives a website no selling steps, and Kaizena Flow's own store no plan", () => {
    expect(ids(setupPath([], NEW, closed))).toEqual(["features", "details", "countries", "launch", "plan"]);
    // A shop that sends nothing (D1025) has no shipping step.
    expect(ids(setupPath(["shop"], NEW, closed))).toEqual(["features", "details", "countries", "payments", "products", "launch", "plan"]);
    expect(ids(setupPath(["shop", "shipping"], NEW, { ...closed, house: true }))).toEqual(["features", "details", "countries", "payments", "products", "launch", "shipping"]);
  });

  it("ticks a step by one rule wherever it is shown: a new store's country, checkout and trial are in place", () => {
    const path = setupPath(["shop", "shipping"], NEW, closed);
    expect(path.filter((step) => step.done).map((step) => step.id)).toEqual(["countries", "payments", "plan"]);
    expect(wizardDone(path)).toEqual({ features: false, details: false, countries: true, payments: true, products: false, launch: false });
  });

  it("does the first step not done now, and never passes opening before the store is open", () => {
    expect(pathNow(setupPath(["shop", "shipping"], NEW, closed))?.id).toBe("features");
    const walked = { ...NEW, features: true, details: true, products: true };
    expect(pathNow(setupPath(["shop", "shipping"], walked, closed))?.id).toBe("launch");
    expect(pathNow(setupPath(["shop", "shipping"], walked, opened))?.id).toBe("shipping");
    expect(pathNow(setupPath(["shop", "shipping"], { ...walked, shipping: true }, opened))).toBeNull();
  });

  it("keeps the ticks when the store opens: what was skipped is still to do, and what the store sells is settled", () => {
    const skipped = setupPath(["shop", "shipping"], NEW, opened);
    expect(skipped.find((step) => step.id === "features")?.done).toBe(true);
    expect(skipped.find((step) => step.id === "launch")?.done).toBe(true);
    expect(pathNow(skipped)?.id).toBe("details");
  });

  it("does each step in the wizard before opening, and checkout in Settings after", () => {
    const where = (at: typeof closed) => Object.fromEntries(setupPath(["shop", "shipping"], NEW, at).map((step) => [step.id, step.href]));
    expect(where(closed)).toMatchObject({ details: "setup/details", payments: "setup/payments", products: "setup/products", shipping: "settings/shipping", plan: "billing" });
    expect(where(opened)).toMatchObject({ details: "setup/details", payments: "settings/payments" });
    expect(where({ ...opened, live: true }).stripe).toBe("settings/payments");
  });

  it("resumes the wizard at the step to do now, or at opening once its own are done", () => {
    expect(wizardResume(setupPath(["shop", "shipping"], NEW, closed))).toBe("features");
    expect(wizardResume(setupPath(["shop", "shipping"], { ...NEW, features: true }, closed))).toBe("details");
    // A step the store does not have is never where it resumes; one it has and has not done is.
    expect(wizardResume(setupPath(["shop", "bookings"], { ...NEW, features: true, details: true, bookings: false }, closed))).toBe("bookings");
    expect(wizardResume(setupPath([], { ...NEW, features: true, details: true, bookings: false }, closed))).toBe("launch");
    expect(wizardResume(setupPath(["shop", "shipping"], { ...NEW, features: true, details: true, products: true }, opened))).toBe("launch");
    expect(isWizardStep("launch")).toBe(true);
    expect(isWizardStep("shipping")).toBe(false);
  });
});
