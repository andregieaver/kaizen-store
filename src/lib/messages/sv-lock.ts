import type { LockMessages } from "./en-lock";

/** E-postrutan på en låst sida (D974), skriven för hand (`en-lock.ts`). */
export const svLock: LockMessages = {
  email: "Din e-post",
  button: "Läs vidare",
  note: "Vi mejlar dig en kod. Inget lösenord.",
  code: "Koden från mejlet",
  open: "Öppna",
  otherEmail: "Använd en annan e-post",
  failed: "Det gick inte. Försök igen.",
  badge: "Gratis med e-post",
  memberLead: "Redan medlem? Logga in med din e-post.",
  signIn: "Logga in",
  noPlan: "Du är inloggad, men den här e-posten har ingen plan som öppnar sidan. Välj en ovan.",
  memberBadge: "För medlemmar",
  passLead: "Läs resten av sidan för {price}.",
  passForGood: "Din att läsa för alltid.",
  passDays: "Din att läsa i {days} dagar.",
  pay: "Betala {price}",
  passConsent: "Jag samtycker till att sidan öppnas direkt efter betalningen och förstår att ångerrätten då upphör.",
  passSignIn: "Redan betalat? Logga in med e-posten du betalade med.",
  noPass: "Du är inloggad, men den här e-posten har inte köpt sidan. Betala ovan för att läsa den.",
  notSold: "Den här sidan säljs inte i ditt land.",
  passBadge: "Betala för att läsa",
  readPage: "Läs sidan",
  readPageNote: "Om sidan frågar, logga in med {email}.",
};
