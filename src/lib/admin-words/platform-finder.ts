/**
 * The page finder's words on the platform only (code review 2.1): ⌘K there finds Kaizena Flow's stores and customers too. Kept in their own
 * small module, apart from the shell area every admin screen is handed and from the platform area a store's screens reach. Server code reads
 * PLATFORM_FINDER_WORDS[lang]; never import this from a "use client" file: it holds both languages.
 */
import type { AdminLang } from "../admin-lang";

type PlatformFinderWords = { placeholder: string; hint: string; storeClosed: string; noPlan: string; groups: { store: string; account: string } };

export const PLATFORM_FINDER_WORDS: Record<AdminLang, PlatformFinderWords> = {
  en: {
    placeholder: "Search stores, customers and pages",
    hint: "Type a store, a domain, a name, an email, a page or a task.",
    storeClosed: "Closed",
    noPlan: "No plan",
    groups: { store: "Stores", account: "Customers" },
  },
  nb: {
    placeholder: "Søk etter butikker, kunder og sider",
    hint: "Skriv en butikk, et domene, et navn, en e-postadresse, en side eller en oppgave.",
    storeClosed: "Stengt",
    noPlan: "Ingen plan",
    groups: { store: "Butikker", account: "Kunder" },
  },
};
