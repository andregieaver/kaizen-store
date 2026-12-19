"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

export type BidFormState = { ok: boolean; text: string } | null;

function Submit({ label, pending }: { label: string; pending: string }) {
  const { pending: busy } = useFormStatus();
  return (
    <button type="submit" disabled={busy} className="min-h-11 button-primary px-5 text-sm font-medium disabled:opacity-50">
      {busy ? pending : label}
    </button>
  );
}

/**
 * The bid on a work sold by auction (D1060): one amount, the most the bidder would pay, and one button. The server says what came of it
 * in a sentence; every word arrives as a plain string (D212), and nothing about the lot is worked out here.
 */
export function AuctionBidForm({
  action,
  labels,
}: {
  action: (state: BidFormState, form: FormData) => Promise<BidFormState>;
  labels: { limit: string; least: string; help: string; binding: string; place: string; placing: string };
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className="flex flex-col gap-3" data-auction-bid="">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">{labels.limit}</span>
        <input name="amount" inputMode="decimal" autoComplete="off" required aria-describedby="auction-bid-help" className="min-h-11 rounded-button border border-border bg-background px-3 text-base" />
        {labels.least && <span className="text-muted">{labels.least}</span>}
      </label>
      <p id="auction-bid-help" className="text-sm text-muted">
        {labels.help}
      </p>
      <p className="text-sm">{labels.binding}</p>
      {state && (
        <p role={state.ok ? "status" : "alert"} className={state.ok ? "rounded-lg bg-accent px-4 py-3 text-accent-foreground" : "text-sm text-red-700 dark:text-red-400"} data-auction-said={state.ok ? "taken" : "refused"}>
          {state.text}
        </p>
      )}
      <div>
        <Submit label={labels.place} pending={labels.placing} />
      </div>
    </form>
  );
}
