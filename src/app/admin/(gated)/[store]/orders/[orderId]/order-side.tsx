import { SourceTasks } from "@/components/admin/projects/source-tasks";
import { projectsAction } from "@/app/admin/(gated)/[store]/projects/actions";
import { TagsCard } from "@/components/admin/orders/order-ops";
import { formatMoney } from "@/lib/money";
import { dueWords } from "@/lib/payment-facts";
import { PaymentCard } from "@/components/admin/orders/payment-card";
import { ProfitCard } from "@/components/admin/orders/profit-card";
import { orderPaymentFacts } from "@/server/payment-disputes";
import { orderProfitFor } from "@/server/order-profit";
import { memberCan } from "@/server/permissions";
import { sourceTasks } from "@/server/projects-sources";
import { STORE_DELIVERED_WORDS } from "@/lib/admin-words/store-delivered";
import { StoreDeliveredList } from "@/components/admin/orders/store-delivered";
import { digitalDelivery, getOrderDownloads } from "@/server/orders";
import { tagSuggestions } from "@/server/order-tags";
import { changeTagsAction } from "../ops-actions";
import { storeDeliveredAction } from "../handover-actions";
import { fillWords } from "@/lib/admin-fill";
import { projectsOn } from "@/lib/extensions";
import { PROJECT_SOURCES_WORDS } from "@/lib/admin-words/project-sources";

import { cardClass as card, type OrderCards } from "./order-cards";

/** How it was paid, Stripe's risk outcome and its disputes (D288): stored rows, no Stripe call. Paid outside with nothing else to tell: the line under the total says it (round 21). */
export async function OrderPayment({ facts }: { facts: OrderCards }) {
  const { store, order, words, locale } = facts;
  const paymentFacts = await orderPaymentFacts(store.id, order.id);
  return (
    <>
      {!(order.paidOutside && paymentFacts.disputes.length === 0 && paymentFacts.payments.every((p) => p.provider !== "stripe")) && (
      <PaymentCard
        payments={paymentFacts.payments}
        disputes={paymentFacts.disputes}
        money={(minor, currency) => formatMoney(minor, currency, locale)}
        due={(iso) => dueWords(new Date(iso), store.timeZone)}
        evidenceHref={(disputeId) => `/admin/${store.slug}/orders/${order.id}/dispute/${disputeId}`}
        words={words.payment}
      />
      )}
    </>
  );
}

/** What the order left the store (D415), for who may see the store's figures: it shows cost prices and fees. */
export async function OrderProfit({ facts }: { facts: OrderCards }) {
  const { store, member, order, words, locale } = facts;
  const profit = memberCan(member, "analytics:read") ? await orderProfitFor(store, order.id) : null;
  return (
    <>
      {profit && (
        <ProfitCard
          profit={profit}
          money={(minor) => formatMoney(minor, profit.currency, locale)}
          percent={(share) => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(share)}
          words={words.profit}
          costsHref={`/admin/${store.slug}/products`}
          settingsHref={`/admin/${store.slug}/analytics/settings`}
        />
      )}
    </>
  );
}

/** Its tasks (D904 P8.3a): only while the store has Projects, for people who may read projects. */
export async function OrderTasks({ facts }: { facts: OrderCards }) {
  const { store, member, order, lang } = facts;
  const tasksHere = projectsOn(store) && memberCan(member, "projects:read") ? await sourceTasks(store.id, { kind: "order", id: order.id }) : null;
  return (
    <>
      {tasksHere && (
        <SourceTasks
          base={`/admin/${store.slug}`}
          source={{ kind: "order", id: order.id }}
          label={order.number}
          tasks={tasksHere.tasks}
          lists={tasksHere.lists}
          canChange={memberCan(member, "projects:write")}
          words={PROJECT_SOURCES_WORDS[lang]}
          act={projectsAction.bind(null, store.slug)}
        />
      )}
    </>
  );
}

/** Tags folded (round 6, D620): open by themselves when the order has some. The store's tags in use are suggestions. */
export async function OrderTags({ facts }: { facts: OrderCards }) {
  const { store, order, canWrite } = facts;
  const tagChoices = await tagSuggestions(store.id);
  return (
    <TagsCard folded tags={order.tags} suggestions={tagChoices.map((t) => t.label)} canWrite={canWrite} change={changeTagsAction.bind(null, store.slug, order.id)} />
  );
}

/** What it holds that is digital: the files and what the store delivers itself. */
export async function OrderDownloads({ facts }: { facts: OrderCards }) {
  const { store, order, lang, w, when, canWrite } = facts;
  const [downloads, delivery] = await Promise.all([getOrderDownloads(store.id, order.id), digitalDelivery(store.id, order.id)]);
  return (
    <>
      {order.digitalConsentAt && (
        <section aria-labelledby="downloads" className={`${card} text-sm`}>
          <h2 id="downloads" className="mb-2 text-title text-ink">{delivery.lines.length > 0 ? STORE_DELIVERED_WORDS[lang].title : w.downloads}</h2>
          {/* Each kind's own consent: a download's took the right at once, the store's own delivery ends it (D1075). */}
          {(delivery.files || delivery.lines.length === 0) && <p className="mb-2 text-muted">{fillWords(w.consent, { when: when(order.digitalConsentAt) })}</p>}
          {delivery.lines.length > 0 && <p className="mb-2 text-muted">{fillWords(STORE_DELIVERED_WORDS[lang].consent, { when: when(order.digitalConsentAt) })}</p>}
          {/* What has no file (D1073) is the store's to deliver, and to mark as delivered (D1075). */}
          <StoreDeliveredList
            delivery={delivery}
            canWrite={canWrite}
            when={when}
            act={(lineId, delivered) => storeDeliveredAction.bind(null, store.slug, order.id, lineId, delivered)}
            words={STORE_DELIVERED_WORDS[lang]}
          />
          {downloads.length === 0 ? (
            delivery.files && <p className="text-muted">{w.linksLater}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {downloads.map((file) => (
                <li key={file.token}>
                  {file.name}:{" "}
                  <span className="text-muted">
                    {file.used === 0 ? w.notDownloaded : fillWords(w.downloaded, { n: file.used })}
                    {file.left !== null && fillWords(w.left, { n: file.left })}
                    {file.gone && w.linkGone}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
