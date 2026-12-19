"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import type { FormState } from "@/components/admin/action-form";
import type { AdminLang } from "@/lib/admin-lang";
import { AUCTIONS_WORDS } from "@/lib/admin-words/auctions";
import { cancelLot, takeOutBid, type LotActSaid } from "@/server/auction-lots";
import { log } from "@/server/log";
import { storeAction } from "@/server/store-action";

/**
 * The owner's two acts on an auction (D1062): take out a bid, start a work's bidding again. `orders:write`, as the order an auction
 * makes is, while the store's account has the Showroom extension; the database decides under the lot's lock and answers in one word,
 * said here in the account's language. The bidders it touches are emailed after it stands (D1064); the act stands whether or not
 * an email went.
 */

/** Tells the bidders an act touched; a failed email is logged, never said to the owner as the act failing. */
async function tell(storeId: string, what: "taken_out" | "restarted", id: string): Promise<void> {
  try {
    const emails = await import("@/server/shopper-emails");
    await (what === "taken_out" ? emails.sendAuctionBidTakenOut(storeId, id) : emails.sendAuctionRestarted(storeId, id));
  } catch (error) {
    log("error", "auction.bidder_email", { storeId, what }, error);
  }
}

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
    const result = bid.success ? await takeOutBid(member.store.id, bid.data) : "gone";
    if (result === "done" && bid.success) await tell(member.store.id, "taken_out", bid.data);
    return said(result, lang, "takenOutSaid");
  });
}

export async function startAgainAction(storeSlug: string, _state: FormState, formData: FormData): Promise<FormState> {
  return storeAction({ store: storeSlug, key: "orders:write", action: "auction.start_again", answer, extension: "showroom" }, async (member, lang) => {
    const lot = id.safeParse(formData.get("lotId"));
    const result = lot.success ? await cancelLot(member.store.id, lot.data) : "gone";
    if (result === "done" && lot.success) await tell(member.store.id, "restarted", lot.data);
    return said(result, lang, "startedAgain");
  });
}
