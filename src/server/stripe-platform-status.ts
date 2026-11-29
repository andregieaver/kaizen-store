import "server-only";

import type { PaymentModeName } from "@/lib/stripe-account";

import { log } from "./log";
import { platformStripe } from "./stripe";

/**
 * Kaizena Flow's own Stripe account as Stripe sees it, per mode (Platform → Stripe): whether it may take payments and pay out, whether
 * its details are in, and what Stripe still asks for. A store's live account can only be made once this account is activated: Stripe
 * refuses with "Your account must be activated in order to create accounts" until it is, and this says what is missing. The
 * requirements are Stripe's field names (`external_account`, `representative.verification.document`), never their values.
 */
export type PlatformAccountStatus =
  | {
      ok: true;
      accountId: string;
      chargesEnabled: boolean;
      payoutsEnabled: boolean;
      detailsSubmitted: boolean;
      disabledReason: string | null;
      currentlyDue: string[];
      pastDue: string[];
      pendingVerification: string[];
    }
  | { ok: false; message: string };

/** The platform's account in a mode, asked of Stripe now; null when the mode has no keys. */
export async function platformAccountStatus(mode: PaymentModeName): Promise<PlatformAccountStatus | null> {
  const stripe = platformStripe(mode);
  if (!stripe) return null;
  try {
    const account = await stripe.accounts.retrieveCurrent();
    const requirements = account.requirements;
    const status = {
      accountId: account.id,
      chargesEnabled: account.charges_enabled === true,
      payoutsEnabled: account.payouts_enabled === true,
      detailsSubmitted: account.details_submitted === true,
      disabledReason: requirements?.disabled_reason ?? null,
      currentlyDue: requirements?.currently_due ?? [],
      pastDue: requirements?.past_due ?? [],
      pendingVerification: requirements?.pending_verification ?? [],
    };
    log("info", "stripe.platform_account", {
      mode,
      accountId: status.accountId,
      chargesEnabled: status.chargesEnabled,
      payoutsEnabled: status.payoutsEnabled,
      detailsSubmitted: status.detailsSubmitted,
      disabledReason: status.disabledReason ?? "",
      currentlyDue: status.currentlyDue.join(" "),
      pastDue: status.pastDue.join(" "),
      pendingVerification: status.pendingVerification.join(" "),
    });
    return { ok: true, ...status };
  } catch (error) {
    log("warn", "stripe.platform_account_failed", { mode }, error);
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}
