/**
 * The builder's words for who reads past a page's lock line (D974, D979, D981: the *Who may read it* card's lock field), in a file of their own so
 * `builder.en.ts` stays under the ratchet's 100 KB (code review 1.2). `builder.en.ts` spreads them, so BUILDER_WORDS still holds every group.
 */
export const builderLockEn = {
  /** Who reads past a page's lock line (D974, D979): the *Who may read it* card's lock field, handed with the settings panel's words. */
  lock: {
    legend: "Past the lock line",
    none: "Everyone reads it all",
    email: "Anyone who gives their email",
    members: "Members with a plan",
    hint: "The start stays free for everyone, search engines included. Readers type their email and the code they are sent, then read on.",
    membersHint: "Or keep it for members: they sign in with their email, and others are shown your plans.",
    line: "A dashed line on the page shows where readers stop. Move the gate row to move it; its email box has its own words.",
    anyPlan: "Any plan",
    somePlans: "Only these plans",
    accountsOff: "Readers open a lock by signing in, and your customer accounts are off.",
    accountsLink: "Switch customer accounts on",
    pass: "Readers who pay for this page",
    passHint: "Readers pay once, at your checkout, and read on. The price is saved at once; the lock shows when you publish.",
    price: "Price in {country}",
    usePrice: "Lock with this price",
    savePrice: "Save the price",
    saving: "Saving…",
    saved: "Saved",
    noPrice: "Only someone who may change products sets the page's price.",
    customise: "Customise",
    stays: "How long it stays open",
    forGood: "For good",
    forDays: "For a number of days",
    days: "Days",
    otherPrices: "Prices in other countries",
    byRule: "Your price rule",
    sameAs: "Same as {country}",
    notSold: "Not sold there",
  },
};
