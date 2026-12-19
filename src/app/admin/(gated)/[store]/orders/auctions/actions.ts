"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import type { FormState } from "@/components/admin/action-form";
import type { AdminLang } from "@/lib/admin-lang";
import { AUCTIONS_WORDS } from "@/lib/admin-words/auctions";
import { cancelLot, takeOutBid, type LotActSaid } from "@/server/auction-lots";
import { storeAction } from "@/server/store-action";

/**
 * The owner's two acts on an auction (D1062): take out a bid, start a work's bidding again. `orders:write`, as the order an auction
 * makes is, while the store's account has the Showroom extension; the database decides under the lot's lock and answers in one word,
 * said here in the account's language.
 */

const id = z.uuid();
const answer = (message: string): FormState => ({ status: "error", messages: [message] });

/** What the database said, in words; the list is drawn again either way, so a bid or lot gone shows as gone. */
function said(result: LotActSaid, lang: AdminLang, done: "takenOutSaid" | "startedAgain"): FormState {
  const w = AUCTIONS_WORDS[lang];
  refresh();
  return result === "done" ? { status: "ok", messages: [w[done]] } : answer(result === "closed" ? w.closed : w.gone);
}

export async function takeOutBidAction(storeSlug: string, _state: FormState, formData: FormData): Promise<FormState> {
  return storeAction({ store: storeSlug, key: "orders:write", action: "auction.take_out_bid", answer, extension: "showroom" }, async (member, lang) => {
    const bid = id.safeParse(formData.get("bidId"));
    return said(bid.success ? await takeOutBid(member.store.id, bid.data) : "gone", lang, "takenOutSaid");
  });
}

export async function startAgainAction(storeSlug: string, _state: FormState, formData: FormData): Promise<FormState> {
  return storeAction({ store: storeSlug, key: "orders:write", action: "auction.start_again", answer, extension: "showroom" }, async (member, lang) => {
    const lot = id.safeParse(formData.get("lotId"));
    return said(lot.success ? await cancelLot(member.store.id, lot.data) : "gone", lang, "startedAgain");
  });
}
