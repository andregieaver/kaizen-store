import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { holdsDomains } from "@/server/domain-account";

import { storesOf, workspacesOf } from "@/components/admin/admin-shell-parts";
import { Attention, Section, Stat, StatGrid } from "@/components/admin/overview-parts";
import { StoreCard } from "@/components/admin/store-card";
import { ButtonLink, Card, Chip, EmptyState, List, ListRow, PageHeader, RowAmount, RowDate, RowId, RowText } from "@/components/admin/ui";
import { adminDate } from "@/lib/admin-date";
import { fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { attentionFor, changeText, money, totalSales } from "@/lib/control-center";
import { onlyStore } from "@/lib/one-store";
import { isLegalReviewer, platformRoleOf } from "@/lib/platform-access";
import { platformPath } from "@/lib/platform-lang";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import { HOME_WORDS } from "@/lib/admin-words/home";
import { requireAccount } from "@/server/auth";
import { controlCenter } from "@/server/control-center";
import { listHostings } from "@/server/hosts";

export const metadata: Metadata = { title: "Control center" };

/**
 * The store owner's control center (D107): every store they run at a glance,
 * what needs them first, the week's figures and the latest orders. Where
 * someone has no stores of their own to run, the way in is the place they
 * work: their store, the platform, or their hosting; and the owner of one
 * store with nowhere else to go is sent to it, their one level (D938).
 */
export default async function ControlCenterPage() {
  const account = await requireAccount();
  const lang = adminLangOf(account.adminLocale);
  const locale = ADMIN_LANG_FACTS[lang].locale;
  const words = HOME_WORDS[lang];
  const { common: c, center: w } = words;
  const statuses = COMMON_WORDS[lang].orderStatus;
  const [stores, hostings] = await Promise.all([storesOf(account), listHostings(account)]);
  const owner = stores.some((store) => store.role === "owner");
  if (!owner) {
    // Someone whose account has no store, only a workspace (D748 E7), works there: it is their Home.
    // A lawyer on the platform's team (D892) has one place: Legal reviews.
    if (isLegalReviewer(account)) redirect("/admin/legal");
    const workspaces = stores.length === 0 && hostings.length === 0 && !account.platformAdmin ? await workspacesOf(account) : [];
    if (workspaces.length > 0) redirect(`/admin/${workspaces[0].slug}`);
    if (stores.length === 1 && hostings.length === 0 && !account.platformAdmin) redirect(`/admin/${stores[0].slug}`);
    if (stores.length > 0) redirect("/admin/stores");
    if (hostings.length > 0) redirect("/admin/hosting");
    if (account.platformAdmin) redirect("/admin/platform");
    // Someone who holds domains and no store (D317) lands on their domains.
    if (await holdsDomains(account.id)) redirect("/admin/account/domains");
    // Nothing to run yet (code review 2.9, D845): how to be let into a store, and one press to start one (the sign-up takes an account that exists).
    return (
      <div className="flex flex-col gap-8">
        <PageHeader title={w.title} />
        <EmptyState
          title={w.noAccess}
          action={
            <ButtonLink kind="main" href={platformPath(lang, "/sign-up")}>
              {w.startStore}
            </ButtonLink>
          }
        >
          {fillWords(w.noAccessText, { email: account.email })}
        </EmptyState>
      </div>
    );
  }

  // One store and nowhere else to go (D938): there is nothing to oversee, so the store is the person's one level and its Home their Home,
  // before it opens (D937) and after. The day they have a second place, this page is theirs.
  const only = stores.length === 1 && onlyStore(stores, { workspaces: (await workspacesOf(account)).length, hostings: hostings.length, team: platformRoleOf(account) !== null });
  if (only) redirect(`/admin/${only.slug}`);

  const center = await controlCenter(account);
  const attention = attentionFor(center.stores, undefined, words.attention);
  const sales = totalSales(center.stores);
  const orders = sales.reduce((sum, f) => sum + f.orders, 0);
  const priorOrders = sales.reduce((sum, f) => sum + f.priorOrders, 0);
  // The totals count real stores only (D1045): a demo store's card still shows its own.
  const real = center.stores.filter((s) => !s.demo);
  const toSend = real.reduce((sum, s) => sum + s.toSend, 0);
  const low = real.reduce((sum, s) => sum + s.lowStock + s.belowLevel, 0);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow={c.eyebrow}
        title={w.title}
        meta={[center.stores.length === 1 ? w.oneStore : fillWords(w.allStores, { count: center.stores.length })]}
        actions={
          <ButtonLink href="/admin/stores" size="header">
            {w.manage}
          </ButtonLink>
        }
      />

      <Attention items={attention} empty={w.nothing} words={words.attention} />

      <Section id="week-heading" title={c.week}>
        <StatGrid>
          {sales.length === 0 ? <Stat label={c.sales} value="–" sub={c.noSales} /> : sales.slice(0, 2).map((f) => <Stat key={f.currency} label={fillWords(c.salesIn, { currency: f.currency })} value={money(f.week, f.currency, locale)} sub={changeText(f.week, f.prior, c)} />)}
          <Stat label={c.orders} value={orders} sub={changeText(orders, priorOrders, c)} />
          <Stat label={c.waitingToBeSent} value={toSend} sub={toSend > 0 ? w.acrossStores : w.allSent} />
          {sales.length < 2 && <Stat label={c.runningLow} value={low} sub={low > 0 ? w.lowSub : w.stockFine} />}
          {center.ai.requests > 0 && sales.length < 2 && <Stat label={w.aiRequests} value={center.ai.requests} sub={center.ai.failed > 0 ? fillWords(w.failed, { n: center.ai.failed }) : undefined} href="/admin/account/usage" />}
        </StatGrid>
      </Section>

      <Section id="stores-heading" title={w.yourStores} action={<ButtonLink kind="link" href="/admin/stores">{w.allStoresLink}</ButtonLink>}>
        <div className="grid gap-4 xl:grid-cols-2">
          {center.stores.map((store) => (
            <StoreCard key={store.slug} store={store} words={words} locale={locale} />
          ))}
        </div>
      </Section>

      {center.latest.length > 0 && (
        <Card title={c.latestOrders}>
          <List label={c.latestOrders}>
            {center.latest.map((order) => (
              <ListRow key={order.id} href={`/admin/${order.storeSlug}/orders/${order.id}`}>
                <RowId>#{order.number}</RowId>
                <RowText>
                  {order.storeName}
                  {order.name ? ` · ${order.name}` : ""}
                </RowText>
                <Chip>{statuses[order.status as keyof typeof statuses] ?? order.status}</Chip>
                <RowDate>
                  {/* Each order on its own store's day (D786): the control center spans stores, and their zones. */}
                  <time dateTime={order.placedAt}>{adminDate(order, order.placedAt, "day", lang)}</time>
                </RowDate>
                <RowAmount>{money(order.totalMinor, order.currency, locale)}</RowAmount>
              </ListRow>
            ))}
          </List>
        </Card>
      )}

      {hostings.length > 0 && (
        <Card title={c.hosting}>
          <List label={c.hosting}>
            {hostings.map((h) => (
              <ListRow key={h.slug} href={`/admin/hosting/${h.slug}`}>
                <RowId>{h.name}</RowId>
                <RowText>{fillWords(c.asHost, { name: h.hostName })}</RowText>
              </ListRow>
            ))}
          </List>
        </Card>
      )}
    </div>
  );
}
