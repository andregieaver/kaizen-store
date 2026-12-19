import type { AuctionMessages } from "./en-auction";

export const svAuction: AuctionMessages = {
  title: "Budgivning",
  accountCard: "Ditt kort och din adress för butikens auktioner.",
  intro: "För att lägga bud i butikens auktioner sparar du en leveransadress och ett kort här. När ett bud från dig vinner debiteras kortet, och verket skickas till den här adressen.",
  ready: "Du är redo att lägga bud.",
  setUp: "Din adress och ditt kort",
  consent: "Jag godkänner att det här kortet debiteras priset för ett verk jag vinner, plus leverans, när auktionen är slut.",
  submit: "Fortsätt för att spara kortet",
  cardHeading: "Ditt kort",
  cardOld: "Butiken har ändrat hur den tar betalt. Spara kortet igen för att lägga bud.",
  cardSaved: "Ditt kort är sparat. Du kan lägga bud nu.",
  change: "Byt kort",
  remove: "Ta bort kortet",
  removeAsk: "Vill du ta bort kortet? Du kan inte lägga bud förrän du sparar ett nytt.",
  removed: "Ditt kort är borttaget.",
  removeBidding: "Kortet ligger kvar medan ett bud från dig gäller. Du kan ta bort det när auktionen är avslutad.",
  removeTryAgain: "Kortet kunde inte tas bort just nu. Försök igen om en stund.",
  addressHeading: "Hit skickas ett verk du vinner",
};
