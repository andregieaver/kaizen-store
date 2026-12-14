import type { LockMessages } from "./en-lock";

/** E-mail-boksen på en låst side (D974), skrevet i hånden (`en-lock.ts`). */
export const daLock: LockMessages = {
  email: "Din e-mail",
  button: "Læs videre",
  note: "Vi sender dig en kode på e-mail. Ingen adgangskode.",
  code: "Koden fra e-mailen",
  open: "Åbn",
  otherEmail: "Brug en anden e-mail",
  failed: "Det lykkedes ikke. Prøv igen.",
  badge: "Gratis med e-mail",
  memberLead: "Allerede medlem? Log ind med din e-mail.",
  signIn: "Log ind",
  noPlan: "Du er logget ind, men denne e-mail har ingen plan, der åbner siden. Vælg en ovenfor.",
  memberBadge: "For medlemmer",
  passLead: "Læs resten af siden for {price}.",
  passForGood: "Din at læse for altid.",
  passDays: "Din at læse i {days} dage.",
  pay: "Betal {price}",
  passConsent: "Jeg giver samtykke til, at siden åbner straks efter betalingen, og er indforstået med, at fortrydelsesretten dermed bortfalder.",
  passSignIn: "Allerede betalt? Log ind med den e-mail, du betalte med.",
  noPass: "Du er logget ind, men denne e-mail har ikke købt siden. Betal ovenfor for at læse den.",
  notSold: "Denne side sælges ikke i dit land.",
  passBadge: "Betal for at læse",
  readPage: "Læs siden",
  readPageNote: "Hvis siden spørger, så log ind med {email}.",
};
