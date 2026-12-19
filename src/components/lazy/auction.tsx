"use client";

import dynamic from "next/dynamic";

import { lazyView } from "./lazy-view";

/** The bid form of a work on auction (D1060), loaded only where it is drawn (D211, `lazyView()`). */
export const AuctionBidForm = lazyView(dynamic(() => import("@/components/auction-bid-form").then((m) => m.AuctionBidForm)));
