"use client";

import { useActionState } from "react";

import { changeMyPlan, type SubscriptionActionState } from "@/app/s/[store]/[market]/(shop)/subscription/[token]/actions";

/** Moves a running plan to another plan or billing period (D921): one button per choice on the subscription's page. */
export function PlanSwitchButton({
  store,
  market,
  token,
  variantId,
  sellingPlanId,
  labels,
}: {
  store: string;
  market: string;
  token: string;
  variantId: string;
  sellingPlanId: string;
  labels: { action: string; busy: string; failed: string; declined: string };
}) {
  const [state, action, pending] = useActionState(
    async (): Promise<SubscriptionActionState> => changeMyPlan(store, market, token, variantId, sellingPlanId),
    { failed: false },
  );
  return (
    <form action={action} className="flex flex-col items-start gap-2">
      <button type="submit" disabled={pending} className="min-h-11 rounded-button border border-foreground px-5 font-medium disabled:opacity-40">
        {pending ? labels.busy : labels.action}
      </button>
      {state.failed && (
        <p role="alert" className="text-sm">
          {state.problem === "payment" ? labels.declined : labels.failed}
        </p>
      )}
    </form>
  );
}
