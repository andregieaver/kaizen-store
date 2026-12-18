"use client";

import dynamic from "next/dynamic";

import { lazyView, showChildren } from "@/components/lazy/lazy-view";

/**
 * The page builder's settings fields, the terms manager, the custom-fields form and the theme's sections, loaded where they are drawn (bloat
 * review step 2.30, `lazyView()`, D211): a route loads every client component its modules import, so the builder carried them all in its
 * first scripts (`page-builder-fields.tsx` 47 KB with the grid's tiles, `terms.tsx` 50 KB with the term forms, `fields-form.tsx` 32 KB).
 * The server still draws one that is on screen (a content grid's preview on the canvas, the page's categories, its custom fields) and
 * preloads its script; the settings panel's fields are drawn after a press, and `warmBuilderFields()` fetches them when the builder is idle
 * after its first paint, so the panel finds them there. What the canvas and the Theme tab read of the fields' module without the fields
 * (its contexts and helpers) is in `page-builder-fields-base.ts`. The `import()` stays inside `dynamic()`, as Next finds the script to
 * preload by it. The row's Modal settings and the button's modal picker (`modal-fields.tsx`, 14 KB) joined them on 10 December 2026 (D951).
 */
export const SpacingFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.SpacingFields)));
export const ImageFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.ImageFields)));
export const ImageLinkFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.ImageLinkFields)));
export const SettingsTabs = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.SettingsTabs)));
export const BackgroundFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.BackgroundFields)));
export const RowWidthChoices = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.RowWidthChoices)));
export const RowLayoutFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.RowLayoutFields)));
export const RowColumnFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.RowColumnFields)));
export const RowContentMaxField = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.RowContentMaxField)));
export const SectionStyleField = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.SectionStyleField)));
export const RowCarouselFields = lazyView(dynamic(() => import("../row-carousel-fields").then((m) => m.RowCarouselFields)));
export const ColumnHeightFields = lazyView(dynamic(() => import("../column-height-fields").then((m) => m.ColumnHeightFields)));
export const ColumnSizeFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.ColumnSizeFields)));
export const BackgroundAtSize = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.BackgroundAtSize)));
export const ColumnLinkFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.ColumnLinkFields)));
export const ShapeChoice = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.ShapeChoice)));
export const AnchorField = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.AnchorField)));
export const ClassesField = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.ClassesField)));
export const NewTabField = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.NewTabField)));
export const NumberField = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.NumberField)));
export const FrameFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.FrameFields)));
export const HeadingFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.HeadingFields)));
export const ButtonFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.ButtonFields)));
export const ButtonStyleFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.ButtonStyleFields)));
export const GridPreview = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.GridPreview)));
export const ContentGridFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.ContentGridFields)));
export const GridStyleFields = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.GridStyleFields)));
/** Generic over the part it sets, which `dynamic()` does not keep: the same component's type. */
export const ColumnsFields = lazyView(
  dynamic(() => import("../page-builder-fields").then((m) => m.ColumnsFields)),
) as typeof import("../page-builder-fields").ColumnsFields;

export const TermPicker = lazyView(dynamic(() => import("../terms").then((m) => m.TermPicker)));
export const EntityFields = lazyView(dynamic(() => import("../entity-fields").then((m) => m.EntityFields)));
export const ThemeSectionsList = lazyView(dynamic(() => import("../theme-sections-list").then((m) => m.ThemeSectionsList)));
export const ModalFields = lazyView(dynamic(() => import("../modal-fields").then((m) => m.ModalFields)));
export const ModalPicker = lazyView(dynamic(() => import("../modal-fields").then((m) => m.ModalPicker)));
// A part's Motion and Animation tabs (motion-fields.tsx, with the effects' pickers and hints) and the header's look at the top and on
// scroll (header-stage-fields.tsx, which draws a gradient's effects with them) joined on 12 December 2026 (D962).
export const MotionFields = lazyView(dynamic(() => import("../motion-fields").then((m) => m.MotionFields)));
export const AnimationFields = lazyView(dynamic(() => import("../motion-fields").then((m) => m.AnimationFields)));
export const HeaderStageFields = lazyView(dynamic(() => import("../header-stage-fields").then((m) => m.HeaderStageFields)));
// A part's interactions (interaction-fields.tsx: "When clicked" and its looks and states) joined on 13 December 2026 (D966).
export const InteractionFields = lazyView(dynamic(() => import("../interaction-fields").then((m) => m.InteractionFields)));
// A row's grid and a column's place on it (grid-row-fields.tsx) joined on 13 December 2026 (D969).
export const GridChoice = lazyView(dynamic(() => import("../grid-row-fields").then((m) => m.GridChoice)));
export const GridTrackFields = lazyView(dynamic(() => import("../grid-row-fields").then((m) => m.GridTrackFields)));
export const GridPlaceFields = lazyView(dynamic(() => import("../grid-row-fields").then((m) => m.GridPlaceFields)), showChildren);
// A picture's focal point and its pictures by screen size (picture-sizes-fields.tsx) joined on 13 December 2026 (D971).
export const PictureSizes = lazyView(dynamic(() => import("../picture-sizes-fields").then((m) => m.PictureSizes)));
// The Christmas calendar's and the Extensions block's settings (advent-fields.tsx, extensions-block-fields.tsx; their canvas stand-ins stay
// in the first scripts) joined on 13 December 2026 (D971), to keep the builder within its first-scripts budget.
export const AdventFields = lazyView(dynamic(() => import("../advent-fields").then((m) => m.AdventFields)));
export const ExtensionsFields = lazyView(dynamic(() => import("../extensions-block-fields").then((m) => m.ExtensionsFields)));
// A showroom's settings (D1047, showroom-fields.tsx), and the categories and tags it chooses its works by: a content grid's own tick boxes.
export const ShowroomFields = lazyView(dynamic(() => import("../showroom-fields").then((m) => m.ShowroomFields)));
export const TermChecks = lazyView(dynamic(() => import("../page-builder-fields").then((m) => m.TermChecks)));
// The page's *Who may read it* fields (page-reader-fields.tsx: its countries and its lock) joined on 14 December 2026 (D974), to keep the
// builder within its first-scripts budget.
export const CountriesField = lazyView(dynamic(() => import("../page-reader-fields").then((m) => m.CountriesField)));
export const PageLockField = lazyView(dynamic(() => import("../page-reader-fields").then((m) => m.PageLockField)));

let warmed: Promise<unknown> | null = null;
/**
 * Fetches the settings fields' shared chunks ahead of a press (once); a failed fetch is forgotten so the press itself asks again.
 *
 * Only `page-builder-fields` (14 December 2026, #136): Turbopack gives an `import()` written inside `dynamic()` a loader and chunks of its
 * own, so a plain `import()` of the same module here fetched a second copy that no press ever used. The built builder showed it: modal,
 * motion, interaction, grid, picture sizes, advent, extensions, vector, unlock and the page's reader fields each came twice by idle, about
 * 72 KB of script for nothing (motion-fields 19 KB alone, already inside the fields' shared chunk). `page-builder-fields` stays: its two
 * large chunks (the fields and the gradient and motion pickers) are the very ones its `dynamic()` presses load.
 */
export function warmBuilderFields(): void {
  warmed ??= import("../page-builder-fields").catch(() => {
    warmed = null;
  });
}
