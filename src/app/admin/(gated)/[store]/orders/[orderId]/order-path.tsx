import { StepPath, type PathStep } from "@/components/admin/home/home-parts";

import { type OrderCards } from "./order-cards";
import { readReturns, readReceipt } from "./order-reads";

/** Round 1 (D595, step 4): the way of an order sent by post, from ordered to delivered. */
export async function OrderPath({ facts }: { facts: OrderCards }) {
  const { store, order, w, when, paid } = facts;
  const fulfilment = order.fulfilment;
  const [returns, receipt] = await Promise.all([readReturns(store.id, order.id), readReceipt(store.id, order.id)]);
  const sentState = fulfilment.state === "sent" || fulfilment.state === "closed";
  const deliveredOn = Boolean(returns?.deliveredOn || receipt);
  const pathSteps: PathStep[] | null =
    order.ships && order.deliveryMethod === "ship" && !order.copied && order.status !== "cancelled"
      ? (() => {
          const reached = [true, paid, sentState || fulfilment.state === "partly_sent", sentState, deliveredOn];
          const current = reached.findIndex((r) => !r);
          const steps: PathStep[] = [
            { label: w.path.ordered, caption: when(order.placedAt), state: "done" },
            { label: paid ? w.path.paid : w.path.notPaid, state: paid ? "done" : current === 1 ? "current" : "todo" },
            { label: w.path.pack, state: reached[2] ? "done" : current === 2 ? "current" : "todo" },
            { label: fulfilment.state === "partly_sent" ? w.path.partly : w.path.sent, caption: order.delivery?.label, state: reached[3] ? "done" : current === 3 ? "current" : "todo" },
            { label: w.path.delivered, caption: w.path.withdraw, state: reached[4] ? "done" : current === 4 ? "current" : "todo" },
          ];
          return steps.map((step) => (step.state === "current" ? { ...step, caption: w.path.here } : step));
        })()
      : null;
  return (
    <>{pathSteps && <StepPath label={w.path.label} steps={pathSteps} />}</>
  );
}
