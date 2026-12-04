import type { ClaimCodeMessages } from "./claim-code.en";

/** Norwegian (bokmål), written by hand: a button's *Discount* in the builder (D932). */
export const claimCodeNb: ClaimCodeMessages = {
  label: "Rabattkode",
  choose: "Velg en kode",
  off: "{code} (slått av)",
  none: "Butikken har ingen rabattkoder ennå. Lag en under Rabatter, og velg den her.",
  hint: "Et trykk legger koden i kundens handlekurv og åpner handlekurven, som viser hva den trekker fra.",
  planNone: "Kaizena Flow har ingen rabattkoder for abonnementer ennå. Lag en i plattformadministrasjonen under Rabatter, og velg den her.",
  planHint: "Et trykk åpner registreringen med koden, som lagres til den nye nettbutikkens første abonnement.",
};
