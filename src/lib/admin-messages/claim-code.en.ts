import type { Widen } from "./common.en";

/**
 * A button's *Discount* in the builder (D932), in a catalogue of its own: not handed down with the builder's words, they arrive with the
 * store's codes when the field opens (`claimChoicesAction()`), so the editor's first load carries only *Discount* (`builder.panel.linkKinds`).
 */
export const claimCodeEn = {
  label: "Discount code",
  choose: "Choose a code",
  off: "{code} (switched off)",
  none: "The store has no discount codes yet. Make one under Discounts, then choose it here.",
  hint: "A press puts the code in the shopper's cart and opens the cart, which shows what it takes off.",
};

export type ClaimCodeMessages = Widen<typeof claimCodeEn>;
