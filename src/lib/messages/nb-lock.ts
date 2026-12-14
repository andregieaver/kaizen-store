import type { LockMessages } from "./en-lock";

/** E-postboksen på en låst side (D974), skrevet for hånd (`en-lock.ts`). */
export const nbLock: LockMessages = {
  email: "E-posten din",
  button: "Les videre",
  note: "Vi sender deg en kode på e-post. Ingen passord.",
  code: "Koden fra e-posten",
  open: "Åpne",
  otherEmail: "Bruk en annen e-post",
  failed: "Det gikk ikke. Prøv igjen.",
  badge: "Gratis med e-post",
  memberLead: "Allerede medlem? Logg inn med e-posten din.",
  signIn: "Logg inn",
  noPlan: "Du er logget inn, men denne e-posten har ingen plan som åpner siden. Velg en ovenfor.",
  memberBadge: "For medlemmer",
  passLead: "Les resten av siden for {price}.",
  passForGood: "Din å lese for alltid.",
  passDays: "Din å lese i {days} dager.",
  pay: "Betal {price}",
  passConsent: "Jeg samtykker i at siden åpner seg straks etter betaling, og forstår at angreretten da faller bort.",
  passSignIn: "Allerede betalt? Logg inn med e-posten du betalte med.",
  noPass: "Du er logget inn, men denne e-posten har ikke kjøpt siden. Betal ovenfor for å lese den.",
  notSold: "Denne siden selges ikke i landet ditt.",
  passBadge: "Betal for å lese",
  readPage: "Les siden",
  readPageNote: "Hvis siden spør, logg inn med {email}.",
};
