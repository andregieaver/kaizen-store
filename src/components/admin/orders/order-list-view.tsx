import { AdminLink } from "../ui/link";

import { EmptyState } from "../ui/empty-state";
import { Pager } from "../ui/pager";

import { hint, primary, secondary } from "@/components/admin/data/ui";
import { fillWords } from "@/lib/admin-fill";
import type { OrdersMessages } from "@/lib/admin-messages/orders.en";
import { pageHref, stateQuery } from "@/lib/order-list-admin";
import { matchingWords } from "@/lib/order-list-words";
import { columnsOf, hasFilters, type OrderListParams } from "@/lib/order-list";

import { GuideSlot } from "../guide/guide-slots";

import { FilterBar } from "./filter-bar";
import { OrderTable, type OrderTableProps, type OrderTableRow } from "./order-table";
import { ViewBar, type ViewLink } from "./view-bar";
import { ViewTools, type ViewToolActions } from "./view-tools";

/**
 * The body of the Orders page (wave 3, D173, `docs/wave-3-orders.md` 2.2): the views, the search and filters, the filters that are on, the count, the table with its bulk bar and the
 * pages. Presentational: the page reads the list (`listOrdersPage()`) and passes it with the bound actions, so a test draws it from fixtures. The count and the paging links say
 * what the list holds; there are no page numbers (the list is paged by a cursor, so a boundary never loses or repeats an order).
 */
export function OrderListView({
  slug,
  params,
  rows,
  count,
  capped,
  hasPrevious,
  previousCursor,
  nextCursor,
  views,
  openView,
  ignoredInView,
  truncatedSearch,
  markets,
  tagSuggestions,
  canWrite,
  bulk,
  viewActions,
  words,
  statusWords,
  locale = "en",
  toSend = 0,
  first = null,
  shipping = true,
}: {
  /** The store sends goods (D1025): off, no To send tab, no sending filter and no sending in the bulk bar. */
  shipping?: boolean;
  /**
   * The store has had no order at all (D941): whether shoppers can pay, whether with test payments, and the store's address. The list then
   * shows no search, filters or saved views (there is nothing to find), and its empty state leads to the next real step.
   */
  first?: { checkout: boolean; test: boolean; storefront: string } | null;
  /** Orders waiting to be sent, for the To send tab's count (round 2, D597). */
  toSend?: number;
  slug: string;
  params: OrderListParams;
  rows: OrderTableRow[];
  count: number;
  capped: boolean;
  hasPrevious: boolean;
  previousCursor: string | null;
  nextCursor: string | null;
  views: ViewLink[];
  openView: ViewLink | null;
  /** Some of the open view's settings no longer mean anything (a market that went, a tag that is gone). */
  ignoredInView: boolean;
  truncatedSearch: boolean;
  markets: { code: string; name: string }[];
  tagSuggestions: string[];
  canWrite: boolean;
  bulk: OrderTableProps["bulk"];
  viewActions: ViewToolActions | null;
  /** The `orders` catalogue in the account's language (D312 A4), and its number format. */
  words: OrdersMessages;
  statusWords?: OrderTableProps["statusWords"];
  locale?: string;
}) {
  const w = words.list;
  const base = `/admin/${slug}/orders`;
  const filtered = hasFilters(params);
  // Nothing to search, filter or save a view of: the list as it opens, in a store that has had no order.
  const none = first !== null && rows.length === 0 && !filtered && params.show === null && params.view === null && params.q === "";
  return (
    <div className="flex flex-col gap-4">
      <ViewBar base={base} params={params} views={views} openViewId={openView?.id ?? null} toSend={toSend} shipping={shipping} words={words.views} />
      {openView && ignoredInView && (
        <p role="status" className="rounded-panel bg-sunken p-3 text-sm">
          {fillWords(words.views.ignored, { title: openView.title })}
        </p>
      )}
      {!none && <FilterBar base={base} params={params} markets={markets} tagSuggestions={tagSuggestions} words={words.filters} columnWords={words.table.columns} shipping={shipping} />}
      {truncatedSearch && <p className={hint}>{w.truncated}</p>}
      {!none && canWrite && viewActions && <ViewTools views={views} query={stateQuery(params)} actions={viewActions} words={words.saved} />}

      {!none && (
        <p className="text-sm text-muted" aria-live="polite">
          {matchingWords(count, capped, w, locale)}
          {params.archived === "all" ? w.includingArchived : ""}
        </p>
      )}

      {rows.length === 0 ? (
        <EmptyState
          title={
            params.q !== ""
              ? fillWords(w.noMatch, {
                  q: params.q,
                  filters: filtered && params.q !== "" && (params.pay.length || params.ship.length || params.tag.length || params.status.length || params.range || params.from || params.to) ? w.withFilters : "",
                })
              : params.show === "unpaid" || params.pay.includes("unpaid")
                ? w.noUnfinished
                : params.show === "waiting"
                  ? w.noWaiting
                  : params.show === "to-send"
                    ? w.noToSend
                    : params.show === "archived"
                      ? w.noArchived
                      : filtered
                        ? w.noFilterMatch
                        : w.none
          }
          action={
            filtered ? (
              <AdminLink href={base} className={secondary}>
                {w.clear}
              </AdminLink>
            ) : none && first.checkout && first.test ? (
              // The next real step (D941): buy something in the store's own shop, which test payments make free.
              <a href={first.storefront} target="_blank" rel="noreferrer" className={primary}>
                {w.placeTest} ↗
              </a>
            ) : none && !first.checkout ? (
              <AdminLink href={`/admin/${slug}/settings/payments`} className={primary}>
                {w.switchOnCheckout}
              </AdminLink>
            ) : (
              <AdminLink href={`/admin/${slug}/orders/drafts/new`} className={primary}>
                {words.page.makeDraft}
              </AdminLink>
            )
          }
        // No order at all yet: Guide says what each one will ask (D909); a store that sends nothing (D1025) has nothing to pack.
        after={!filtered && params.show === null && params.view === null && params.q === "" && shipping && <GuideSlot name="hint" place="orders" />}
      >
        {none && first.checkout && first.test ? w.testHint : none && !first.checkout ? w.checkoutOff : null}
      </EmptyState>
      ) : (
        <OrderTable
          slug={slug}
          rows={rows}
          columns={columnsOf(params)}
          matching={count}
          capped={capped}
          matchingQuery={stateQuery(params)}
          canWrite={canWrite}
          suggestions={tagSuggestions}
          bulk={bulk}
          words={words}
          statusWords={statusWords}
          locale={locale}
          shipping={shipping}
        />
      )}

      <Pager
        words={{ label: w.pages, previous: w.previous, next: w.next, first: w.first }}
        previous={hasPrevious ? pageHref(base, params, previousCursor) : null}
        first={!previousCursor}
        next={nextCursor ? pageHref(base, params, nextCursor) : null}
      />

    </div>
  );
}
