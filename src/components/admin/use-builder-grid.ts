"use client";

import { useMemo } from "react";

import type { PageType } from "@/lib/page-content";
import type { Term } from "@/lib/taxonomy";

import type { GridContext } from "./page-builder";
import type { PageOwnerContext } from "./page-context";

/**
 * What the builder's components may show and choose from, by who owns the page: the same object from one keystroke to the next, as every
 * component of the canvas is handed it and is drawn again for a new one (code review FB2).
 */
export function useBuilderGrid({ context, pageId, terms, gridTerms, shape }: { context: PageOwnerContext; pageId: string | null; terms: Term[]; gridTerms: Partial<Record<PageType, Term[]>>; shape: PageType }): GridContext {
  return useMemo<GridContext>(
    () => ({
      pageId,
      owner: context.owner,
      pageTerms: context.type === "page" ? terms : (gridTerms.page ?? []),
      pageChoices: context.parents ?? [],
      articleTerms: context.type === "article" ? terms : (gridTerms.article ?? []),
      stores: context.gridStores,
      menus: context.menus,
      menusHref: context.menusHref,
      plans: context.plans,
      ownPlans: context.ownPlans,
      planGroups: context.planGroups ?? [],
      showroom: context.showroom === true,
      showroomOffer: context.showroomOffer ?? null,
      adventLocked: context.adventLocked === true,
      adventOffer: context.adventOffer ?? null,
      showroomWords: context.panelWords ?? null,
      timeZone: context.timeZone,
      extensionChoices: context.extensionChoices ?? null,
      themeStore: context.themeStore ?? null,
      features: context.features ?? null,
      shape,
      contentTypes: context.contentTypes ?? [],
      actions: context.actions,
    }),
    [context, pageId, terms, gridTerms, shape],
  );
}
