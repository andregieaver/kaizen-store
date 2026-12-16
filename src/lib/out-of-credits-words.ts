import type { AdminLang } from "./admin-lang";

/**
 * What the AI manager says when the AI provider's account is out of credits (`outOfCredits()` in `src/lib/ai-provider.ts`), by whose
 * account it is: the store's own key (its owner tops it up), Kaizena Flow's for a store (nothing to do but wait), or the platform
 * admin's own view (they top it up). Its own file, loaded with import() only when it happens, so the admin's pages never carry it.
 */
export const OUT_OF_CREDITS_WORDS = {
  en: {
    own: "Your AI provider's account is out of credits, so the AI manager can't answer. Top it up with your provider, or go back to Kaizena Flow's AI under Settings → AI.",
    kaizena: "The AI manager can't answer right now: Kaizena Flow's AI is out of credits for a moment. Try again in a little while.",
    platform: "Kaizena Flow's AI provider is out of credits, so the AI manager can't answer here or in any store on Kaizena Flow's AI. Top it up with the provider; Platform → AI shows which it is.",
  },
  nb: {
    own: "Kontoen hos KI-leverandøren din er tom for kreditt, så KI-assistenten kan ikke svare. Fyll den på hos leverandøren, eller gå tilbake til Kaizena Flows KI under Innstillinger → KI.",
    kaizena: "KI-assistenten kan ikke svare akkurat nå: Kaizena Flows KI er tom for kreditt en liten stund. Prøv igjen om litt.",
    platform: "Kaizena Flows KI-leverandør er tom for kreditt, så KI-assistenten kan ikke svare her eller i noen butikk som bruker Kaizena Flows KI. Fyll den på hos leverandøren; Plattform → AI viser hvilken det er.",
  },
} as const satisfies Record<AdminLang, Record<"own" | "kaizena" | "platform", string>>;
