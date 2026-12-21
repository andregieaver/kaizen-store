import type { SiteBoxMessages } from "./site-box.en";

/** Norwegian (bokmål), written by hand: the boxed site's settings (D1051). */
export const siteBoxNb: SiteBoxMessages = {
  legend: "Boksoppsett",
  boxed: "Legg hele nettstedet i en boks",
  boxedHint: "Toppen, sidene og bunnen står i en boks midt i vinduet, med en farge rundt. Ingen rad blir bredere enn boksen, heller ikke rader i full bredde.",
  width: "Boksens bredde",
  outside: "Farge rundt boksen",
  outsideHint: "Tom: en nyanse av sidens bakgrunn.",
  exceptions: "Unntak",
  exceptionsHint: "Legg noen sider i boks, eller ta dem ut. Sidens eget valg vinner, så en kategoris eller et stikkords, så en sidetypes, så hele nettstedets.",
  where: "Hvor",
  kinds: { page: "Sider", article: "Artikler", product: "Produkter", listing: "Kategori-, stikkord- og bloggsider" },
  category: "Kategori: {name}",
  tag: "Stikkord: {name}",
  boxedChoice: "I boks",
  fullChoice: "Full bredde",
  siteWidth: "Nettstedets bredde",
  add: "Legg til et unntak",
  remove: "Fjern",
  page: "Oppsett",
  pageChoices: { site: "Som nettstedet", boxed: "I boks", full: "Full bredde" },
  pageHint: "I boks legger denne siden, toppen og bunnen dens i en boks midt i vinduet.",
  arrowStep: "Kolonner en pil flytter",
};
