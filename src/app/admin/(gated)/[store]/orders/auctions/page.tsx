import type { Metadata } from "next";

import { ActionForm } from "@/components/admin/action-form";
import { requireExtension } from "@/components/admin/extension-off";
import { requireFeature } from "@/components/admin/feature-off";
import {
  AdminLink,
  Card,
  Chip,
  EmptyState,
  PageHeader,
} from "@/components/admin/ui";
import { ConfirmButton } from "@/components/admin/ui/confirm-button";
import { countWords, fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { AUCTIONS_WORDS } from "@/lib/admin-words/auctions";
import { formatMoney } from "@/lib/money";
import { submitClass } from "@/lib/submit-class";
import { listLots, type Lot, type LotStatus } from "@/server/auction-lots";
import { memberCan, requirePermission } from "@/server/permissions";

import { startAgainAction, takeOutBidAction } from "./actions";

export const metadata: Metadata = { title: "Auctions" };

type Props = PageProps<"/admin/[store]/orders/auctions">;

const SIGNAL: Record<
  LotStatus,
  "neutral" | "insight" | "positive" | "warning"
> = {
  open: "insight",
  settling: "insight",
  unpaid: "warning",
  sold: "positive",
  lapsed: "neutral",
  cancelled: "neutral",
};

/**
 * The store's auctions (D1062, `docs/showroom.md` S7.5): for Homer, each work's lot with what it stands at, when bidding ends and the
 * order its winner got; for Lisa, one fold away, who bid and when (what they offered where bidding is open), with the two acts on a lot
 * still taking bids: take out a bid, start the work's bidding again. `orders:read` to look, `orders:write` to act.
 */
export default async function AuctionsPage({ params }: Props) {
  const member = await requirePermission((await params).store, "orders:read");
  const shopOff = requireFeature(member, "shop");
  if (shopOff) return shopOff;
  // The Showroom extension's one screen (D1062): its offer while the account does not have it.
  const notInAccount = requireExtension(member, "showroom");
  if (notInAccount) return notInAccount;
  const { store } = member;
  const lang = adminLangOf(member.account.adminLocale);
  const w = AUCTIONS_WORDS[lang];
  const locale =
    lang === "en"
      ? (store.markets[0]?.locale ?? "en")
      : ADMIN_LANG_FACTS[lang].locale;
  const lots = await listLots(store.id, store.markets[0]?.locale ?? "en");
  const canWrite = memberCan(member, "orders:write");
  const when = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: store.timeZone,
  });
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: `/admin/${store.slug}/orders`, label: w.orders }}
        title={w.title}
        description={w.description}
      />
      {lots.length === 0 ? (
        <EmptyState title={w.none}>{w.noneHint}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-4" data-auction-lots="">
          {lots.map((lot) => (
            <li key={lot.id}>
              <LotCard
                lot={lot}
                slug={store.slug}
                locale={locale}
                when={when}
                canWrite={canWrite}
                w={w}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LotCard({
  lot,
  slug,
  locale,
  when,
  canWrite,
  w,
}: {
  lot: Lot;
  slug: string;
  locale: string;
  when: Intl.DateTimeFormat;
  canWrite: boolean;
  w: (typeof AUCTIONS_WORDS)["en"];
}) {
  const money = (minor: number) => formatMoney(minor, lot.currency, locale);
  const taking = lot.status === "open";
  const bidder = (name: string | null, email: string | null) =>
    name || email || w.forgotten;
  return (
    <Card>
      <div className="flex flex-col gap-3" data-auction-lot={lot.status}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-body-strong text-ink">{lot.title}</h2>
          <Chip signal={SIGNAL[lot.status]} dot>
            {w.status[lot.status]}
          </Chip>
        </div>
        <p className="text-sm text-muted">
          {[
            lot.priceMinor !== null && lot.bidCount > 0
              ? fillWords(w.standsAt, { price: money(lot.priceMinor) })
              : null,
            countWords(lot.bidCount, w.bids),
            fillWords(taking ? w.ends : w.ended, {
              date: when.format(new Date(lot.endsAt)),
            }),
            lot.open ? w.bidding.open : w.bidding.hidden,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {lot.order && (
          <AdminLink
            href={`/admin/${slug}/orders/${lot.order.id}`}
            className="self-start text-sm underline"
          >
            {fillWords(w.order, { number: lot.order.number })}
          </AdminLink>
        )}
        {lot.bids.length > 0 && (
          <details className="rounded-md border border-line">
            <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">
              {countWords(lot.bids.length, w.bids)}
            </summary>
            <div className="flex flex-col gap-2 border-t border-line p-3">
              {!lot.open && (
                <p className="text-xs text-muted">{w.hiddenLimit}</p>
              )}
              {/* One form for the lot's bids, each button naming its own: what came of it stays under the list once the bid is out. */}
              <ActionForm
                action={takeOutBidAction.bind(null, slug)}
                className="flex flex-col gap-2"
              >
                <ol className="flex flex-col divide-y divide-line text-sm">
                  {lot.bids.map((bid) => (
                    <li
                      key={bid.id}
                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2"
                      data-auction-bid={
                        bid.takenOut ? "out" : bid.leading ? "leading" : ""
                      }
                    >
                      <span
                        className={
                          bid.takenOut ? "text-muted line-through" : ""
                        }
                      >
                        {bidder(bid.name, bid.email)}
                        {bid.amountMinor !== null && (
                          <span className="ml-2 tabular-nums">
                            {money(bid.amountMinor)}
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-3 text-muted">
                        {bid.leading && (
                          <Chip signal="positive">{w.leading}</Chip>
                        )}
                        {bid.takenOut && <span>{w.takenOut}</span>}
                        <span>{when.format(new Date(bid.at))}</span>
                        {taking && canWrite && !bid.takenOut && (
                          <ConfirmButton
                            kind="none"
                            name="bidId"
                            value={bid.id}
                            className={submitClass("secondary")}
                            question={fillWords(w.takeOutQuestion, {
                              name: bidder(bid.name, bid.email),
                            })}
                            confirm={w.takeOut}
                          >
                            {w.takeOut}
                          </ConfirmButton>
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
              </ActionForm>
            </div>
          </details>
        )}
        {taking && canWrite && lot.bidCount > 0 && (
          <ActionForm
            action={startAgainAction.bind(null, slug)}
            className="flex flex-col items-start gap-2"
          >
            <input type="hidden" name="lotId" value={lot.id} />
            <ConfirmButton
              kind="none"
              className={submitClass("secondary")}
              question={fillWords(w.startAgainQuestion, { work: lot.title })}
              confirm={w.startAgain}
            >
              {w.startAgain}
            </ConfirmButton>
          </ActionForm>
        )}
      </div>
    </Card>
  );
}
