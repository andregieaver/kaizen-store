import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DeleteForm } from "@/components/admin/courses/course-forms";
import { coursesViews } from "@/components/admin/courses/course-screen";
import { requireExtension } from "@/components/admin/extension-off";
import { requireFeature } from "@/components/admin/feature-off";
import { ViewSwitch } from "@/components/admin/projects/parts";
import { AdminLink, Card, Chip, EmptyState, List, ListRow, PageHeader, RowActions, RowFact, RowLead } from "@/components/admin/ui";
import { adminDate } from "@/lib/admin-date";
import { fillWords } from "@/lib/admin-fill";
import { ADMIN_LANG_FACTS, adminLangOf } from "@/lib/admin-lang";
import { COURSES_WORDS } from "@/lib/admin-words/courses";
import { formatMoney } from "@/lib/money";
import { canSeeCourseSales, courseSales, SALES_SHOWN } from "@/server/course-selling";
import { memberCan, requirePermission } from "@/server/permissions";

import { courseAction } from "../actions";

export const metadata: Metadata = { title: "Course sales" };

/**
 * Course sales (D1008, `docs/courses.md` C4.2): each order that bought a course, the latest first, with the buyer, what was paid and paid
 * back, and a test sale said so. Homer's one button per sale is *Refund*: the whole order back, which ends the buyer's access. A store's
 * order that holds goods too is refunded on its own page. A workspace has no Orders, so Courses' keys open it; a store's needs the orders'.
 */
export default async function CourseSalesPage({ params }: PageProps<"/admin/[store]/courses/sales">) {
  const slug = (await params).store;
  const member = await requirePermission(slug, "courses:read");
  const off = requireExtension(member, "courses") ?? requireFeature(member, "courses");
  if (off) return off;
  // A store's sales are its orders: without the orders' key there is no tab to this page, and no page.
  if (!canSeeCourseSales(member)) notFound();
  const { store } = member;
  const lang = adminLangOf(member.account.adminLocale);
  const w = COURSES_WORDS[lang];
  const s = w.sales;
  const seeCustomers = memberCan(member, "customers:read");
  const canRefund = canSeeCourseSales(member, true);
  const { sales, total } = await courseSales(store.id, seeCustomers);
  const locale = ADMIN_LANG_FACTS[lang].locale;
  const money = (minor: number, currency: string) => formatMoney(minor, currency, locale, { decimals: "hide_whole" });
  const base = `/admin/${store.slug}`;
  const refund = courseAction.bind(null, store.slug, "sale.refund");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={w.title} description={w.description} />
      <ViewSwitch label={s.tabs} views={coursesViews(`${base}/courses`, w)} current="sales" />
      <p className="text-body text-ink-2">{s.intro}</p>
      <Card>
        <div className="flex flex-col gap-2 p-5">
          {sales.length === 0 ? (
            <EmptyState title={s.noneTitle}>{s.none}</EmptyState>
          ) : (
            <List label={s.title}>
              {sales.map((sale) => {
                const left = sale.totalMinor - sale.refundedMinor;
                const who = sale.who ?? s.hidden;
                return (
                  <ListRow key={sale.orderId}>
                    <RowLead title={sale.course.title} href={`${base}/courses/${sale.course.id}`} sub={`${who} · ${adminDate(store, sale.at, "day", lang)}`} />
                    <RowFact sub={sale.refundedMinor > 0 && left > 0 ? fillWords(s.partly, { amount: money(sale.refundedMinor, sale.currency) }) : undefined}>
                      {money(sale.totalMinor, sale.currency)}
                    </RowFact>
                    <span className="flex shrink-0 flex-wrap gap-2">
                      {left <= 0 && <Chip>{s.refunded}</Chip>}
                      {sale.test && <Chip signal="warning">{s.test}</Chip>}
                    </span>
                    <RowActions>
                      {canRefund && left > 0 && sale.passesOnly && (
                        <DeleteForm
                          action={refund}
                          ids={{ order: sale.orderId }}
                          label={s.refund}
                          confirm={s.refund}
                          question={fillWords(s.refundQuestion, { amount: money(left, sale.currency), who: sale.who ?? s.theBuyer, course: sale.course.title })}
                        />
                      )}
                      {left > 0 && !sale.passesOnly && !store.workspace && memberCan(member, "orders:read") && (
                        <AdminLink href={`${base}/orders/${sale.orderId}`} className="text-sm font-medium text-ink underline underline-offset-4">
                          {s.onOrder}
                        </AdminLink>
                      )}
                    </RowActions>
                  </ListRow>
                );
              })}
            </List>
          )}
          {total > SALES_SHOWN && <p className="text-sm text-muted">{fillWords(s.more, { n: total - SALES_SHOWN })}</p>}
          {sales.some((sale) => sale.test) && <p className="text-sm text-muted">{s.testNote}</p>}
          {!seeCustomers && sales.length > 0 && <p className="text-sm text-muted">{s.hiddenNote}</p>}
        </div>
      </Card>
    </div>
  );
}
