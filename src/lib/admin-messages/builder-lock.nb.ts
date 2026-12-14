import type { builderLockEn } from "./builder-lock.en";

/** Norwegian (bokmål), written by hand: the builder's words for locked content (D974, D979, D981). */
export const builderLockNb: typeof builderLockEn = {
  /** Who reads past a page's lock line (D974, D979): the *Who may read it* card's lock field, handed with the settings panel's words. */
  lock: {
    legend: "Etter låselinjen",
    none: "Alle leser alt",
    email: "Alle som oppgir e-posten sin",
    members: "Medlemmer med en plan",
    hint: "Starten er gratis for alle, også søkemotorer. Leserne skriver e-posten sin og koden de får tilsendt, og leser videre.",
    membersHint: "Eller hold den for medlemmer: de logger inn med e-posten sin, og andre får se planene dine.",
    line: "En stiplet linje på siden viser hvor leserne stopper. Flytt porten for å flytte den; e-postboksen i den har egne ord.",
    anyPlan: "Hvilken som helst plan",
    somePlans: "Bare disse planene",
    accountsOff: "Leserne åpner en lås ved å logge inn, og kundekontoene dine er slått av.",
    accountsLink: "Slå på kundekontoer",
    pass: "Lesere som betaler for siden",
    passHint: "Leserne betaler én gang i kassen din og leser videre. Prisen lagres med en gang; låsen vises når du publiserer.",
    price: "Pris i {country}",
    usePrice: "Lås med denne prisen",
    savePrice: "Lagre prisen",
    saving: "Lagrer …",
    saved: "Lagret",
    noPrice: "Bare noen som kan endre produkter, setter prisen på siden.",
    customise: "Tilpass",
    stays: "Hvor lenge den er åpen",
    forGood: "For alltid",
    forDays: "Et antall dager",
    days: "Dager",
    otherPrices: "Priser i andre land",
    byRule: "Prisregelen din",
    sameAs: "Som i {country}",
    notSold: "Selges ikke der",
  },
};
