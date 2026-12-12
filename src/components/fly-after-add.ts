"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Into the cart (D964): once an add succeeds, the product flies from `from` into the header's bag (`fly-to-cart.ts`, loaded then). Not
 * where the slide-out cart opens instead (`useOpenCartAfterAdd()`: phones, the store's `open_cart_on_add`; wide screens match the
 * drawer's `DESKTOP`). Its own module, used by the add buttons beside a product's picture only: the shared after-add hook stays as it
 * was, so a page that carries it for another reason (an order's booking changes) names no flight.
 */
export function useFlyAfterAdd(outcome: { outcome: string }, from: RefObject<HTMLElement | null>, cartOpens: boolean) {
  const seen = useRef(outcome);
  useEffect(() => {
    if (seen.current === outcome) return;
    seen.current = outcome;
    const button = from.current;
    if (!button || outcome.outcome !== "added" || (cartOpens && !window.matchMedia("(min-width: 768px)").matches)) return;
    void import("./fly-to-cart").then((m) => m.flyToCart(button), () => {});
  }, [outcome, from, cartOpens]);
}
