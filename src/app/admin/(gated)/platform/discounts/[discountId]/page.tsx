import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { DeleteDiscountButton } from "@/components/admin/delete-discount-button";
import { listPlans, planCurrencies } from "@/server/billing";
import { listPlatformDiscounts } from "@/server/platform-discounts";

import { deletePlatformDiscountAction, updatePlatformDiscountAction } from "../../actions";
import { deleteQuestion, PlatformDiscountFields } from "../discount-fields";
import { requirePlatformReader } from "@/server/auth";
import { CARD_CLASS, PageHeader } from "@/components/admin/ui";
import { countWords } from "@/lib/admin-fill";
import { adminLangOf } from "@/lib/admin-lang";
import { DISCOUNTS_WORDS } from "@/lib/admin-words/discounts";
import { PLATFORM_WORDS } from "@/lib/admin-words/platform";
import { AdminAreas } from "@/components/admin/admin-areas";

export const metadata: Metadata = { title: "Discount code" };

/** Changes one of Kaizen's plan codes (D31). */
export default async function PlatformDiscountPage({ params }: PageProps<"/admin/platform/discounts/[discountId]">) {
  const account = await requirePlatformReader();
  const t = PLATFORM_WORDS[adminLangOf(account.adminLocale)];
  const w = t.discounts;
  const { discountId } = await params;
  if (!z.uuid().safeParse(discountId).success) notFound();
  const [discounts, currencies, plans] = await Promise.all([listPlatformDiscounts(), planCurrencies(), listPlans()]);
  const discount = discounts.find((d) => d.id === discountId);
  if (!discount) notFound();

  return (
    <AdminAreas areas={{ discounts: DISCOUNTS_WORDS }}>
    <div className="flex flex-col gap-6">
      <PageHeader
        back={{ href: "/admin/platform/discounts", label: w.back }}
        title={discount.campaign ? discount.campaign.name : <span className="font-mono">{discount.code}</span>}
        description={<>{countWords(discount.stores, w.onPlans)} {w.editNote}</>}
      />
      <section aria-label={w.code} className={`p-5 ${CARD_CLASS}`}>
        <ActionForm action={updatePlatformDiscountAction.bind(null, discount.id)} className="flex flex-col gap-4">
          <PlatformDiscountFields
            discount={discount}
            currencies={currencies}
            w={t.discountFields}
            intervalWords={{ month: t.plans.perMonth, year: t.plans.perYear }}
            plans={plans.filter((plan) => plan.active).map((plan) => ({ id: plan.id, name: plan.name }))}
          />
          <SubmitButton>{w.save}</SubmitButton>
        </ActionForm>
      </section>
      <DeleteDiscountButton
        action={deletePlatformDiscountAction.bind(null, discount.id)}
        code={discount.code}
        question={deleteQuestion(discount.campaign?.name ?? discount.code, discount.stores, w)}
      />
    </div>
    </AdminAreas>
  );
}
