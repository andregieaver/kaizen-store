/**
 * The words of Kaizena Flow's own Stripe account's status (Platform → Stripe) in both languages, a catalogue of their own so no other
 * admin page loads them. Server code reads them as PLATFORM_STRIPE_ACCOUNT_WORDS[lang]. Never import this from a "use client" file.
 */
import type { AdminLang } from "../admin-lang";
import { platformStripeAccountEn, type PlatformStripeAccountMessages } from "../admin-messages/platform-stripe-account.en";
import { platformStripeAccountNb } from "../admin-messages/platform-stripe-account.nb";

export const PLATFORM_STRIPE_ACCOUNT_WORDS: Record<AdminLang, PlatformStripeAccountMessages> = { en: platformStripeAccountEn, nb: platformStripeAccountNb };
