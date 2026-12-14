"use server";

import { z } from "zod";

import type { AdminLang } from "@/lib/admin-lang";
import { BUILDER_PANEL_WORDS } from "@/lib/admin-words/builder-panel";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import type { PageType } from "@/lib/page-content";
import { giftDays } from "@/lib/page-gifts";
import { pageTypeKey } from "@/lib/permissions";
import type { PermissionKey } from "@/lib/permission-keys";
import { memberCan } from "@/server/permissions";
import { platformAction, storeAction } from "@/server/store-action";

import type { Account } from "@/server/auth";
import type { PageLockAnswer } from "@/components/admin/page-context";

const pageId = z.uuid();
const lockRequest = z.union([
  z.object({ read: pageId.nullable() }),
  z.object({
    save: z.object({
      productId: pageId.nullable(),
      title: z.string().max(400),
      locale: z.string().min(2).max(20),
      prices: z.record(z.string().regex(/^[A-Z]{2}$/), z.number().int().nullable()),
      days: z.number().int().nullable(),
    }),
  }),
  z.object({ gifts: pageId }),
  z.object({ give: z.object({ page: pageId, days: z.number().int() }) }),
  z.object({ stop: z.object({ page: pageId, gift: pageId }) }),
]);
type GiftRequest = { gifts: string } | { give: { page: string; days: number } } | { stop: { page: string; gift: string } };

/**
 * A page's lock in the builder, one action bound by the pages' context, so the pages' routes carry one server action, not several (the
 * route budget): a paid page's pass, read or saved (D981, `src/server/page-pass.ts`), on a store's pages; and its gift links (D992,
 * `src/server/page-gifts.ts`), listed, made and stopped, on a store's pages and, with `storeSlug` null, Kaizena Flow's own (the platform's
 * website area). A store asks the builder's `website:write` for the pass, and saving it sets a product's prices, so `products:write` as well;
 * gifts ask who may change that kind of page. A new gift's address is in the answer this once and never again.
 */
export async function pageLockAction(storeSlug: string | null, type: PageType, request: unknown): Promise<PageLockAnswer> {
  const parsed = lockRequest.safeParse(request);
  const refused = (problem: string): PageLockAnswer => ({ ok: false, problem });
  const gift = parsed.success && !("read" in parsed.data) && !("save" in parsed.data) ? (parsed.data as GiftRequest) : null;
  if (storeSlug === null) {
    return platformAction({ area: "website", action: "page.lock", answer: refused }, async (account, lang) => {
      if (!gift || (type !== "page" && type !== "article")) return refused(COMMON_WORDS[lang].action.failed);
      return giftStep(account, null, null, type, gift, lang);
    });
  }
  const key: PermissionKey = (gift && pageTypeKey(type, "write")) || "website:write";
  return storeAction({ store: storeSlug, key, action: "page.lock", answer: refused }, async (member, lang) => {
    if (!parsed.success) return refused(COMMON_WORDS[lang].action.failed);
    if (gift) {
      if (type !== "page" && type !== "article") return refused(COMMON_WORDS[lang].action.failed);
      return giftStep(member.account, member.store.id, member.store.slug, type, gift, lang);
    }
    const canPrice = memberCan(member, "products:write");
    const pass = await import("@/server/page-pass");
    const ruled = await pass.ruledMarkets(member.store.id);
    if ("save" in parsed.data) {
      if (!canPrice) return refused("Only someone who may change products sets the page's price.");
      const saved = await pass.savePagePass(member.store, parsed.data.save, member.account);
      return saved.ok ? { ok: true, pass: saved.pass, ruled, canPrice } : saved;
    }
    const productId = "read" in parsed.data ? parsed.data.read : null;
    return { ok: true, pass: productId ? await pass.readPagePass(member.store.id, productId) : null, ruled, canPrice };
  });
}

/** A gift step for a store's page (`storeId`) or Kaizena Flow's own (null): list, make or stop, answered with the page's gifts as they are now. */
async function giftStep(account: Account, storeId: string | null, storeSlug: string | null, type: "page" | "article", request: GiftRequest, lang: AdminLang): Promise<PageLockAnswer> {
  const gifts = await import("@/server/page-gifts");
  if ("gifts" in request) return { ok: true, gifts: await gifts.listGifts(storeId, request.gifts), url: null };
  if ("stop" in request) {
    await gifts.stopGift(account, storeId, request.stop.page, request.stop.gift);
    return { ok: true, gifts: await gifts.listGifts(storeId, request.stop.page), url: null };
  }
  const made = await gifts.makeGift(account, storeId, { id: request.give.page, type }, giftDays(request.give.days));
  const w = BUILDER_PANEL_WORDS[lang].lock.gift;
  if (!made.ok) return { ok: false, problem: made.problem === "too_many" ? w.tooMany : w.saveFirst };
  return { ok: true, gifts: await gifts.listGifts(storeId, request.give.page), url: await gifts.giftLinkUrl(storeSlug, made.token) };
}
