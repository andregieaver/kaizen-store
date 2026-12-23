"use client";

import dynamic from "next/dynamic";

import { lazyView } from "@/components/lazy/lazy-view";

/**
 * A block's fields that load when its settings open (D916, `lazyView()`, D211), so the builder's first scripts do not carry them: the
 * App preview's, with its eleven kinds of part. Their own module, apart from `builder-fields.tsx`, as `block-fields.tsx` imports this
 * and the unit tests' eager stand-in for `builder-fields.tsx` imports `block-fields.tsx`. The `import()` stays inside `dynamic()`, as Next
 * finds the script to preload by it.
 */
export const AppPreviewFields = lazyView(dynamic(() => import("../app-preview-fields").then((m) => m.AppPreviewFields)));
/** Spin the product's and a shoppable picture's fields, and the picture on the canvas with its products named (D964). */
export const SpinFields = lazyView(dynamic(() => import("../spin-fields").then((m) => m.SpinFields)));
export const SpotsFields = lazyView(dynamic(() => import("../spots-fields").then((m) => m.SpotsFields)));
export const SpotsCanvas = lazyView(dynamic(() => import("../spots-fields").then((m) => m.SpotsCanvas)));
/** A Lottie's, Rive's or Spline's settings in the Animation component (D972): `animation-fields.tsx`, which `block-fields.tsx` imports, draws them. */
export const VectorFields = lazyView(dynamic(() => import("../vector-fields").then((m) => m.VectorFields)));
/**
 * A locked page's lock line and its email box's stand-in on the canvas (D974), and the Christmas calendar's stand-in (D928): drawn only on a
 * page that has one, so loaded there (14 December 2026, to keep the builder within its first-scripts budget).
 */
export const LockLine = lazyView(dynamic(() => import("../lock-canvas").then((m) => m.LockLine)));
export const UnlockStandIn = lazyView(dynamic(() => import("../lock-canvas").then((m) => m.UnlockStandIn)));
export const AdventStandIn = lazyView(dynamic(() => import("../advent-stand-in").then((m) => m.AdventStandIn)));
/** A showroom's still picture on the canvas (D1047): drawn only on a page that has one. */
export const ShowroomStandIn = lazyView(dynamic(() => import("../showroom-stand-in").then((m) => m.ShowroomStandIn)));
/** A lock's email box's settings (D974): `block-fields.tsx` names them for the unlock component. */
export const UnlockFields = lazyView(dynamic(() => import("../unlock-fields").then((m) => m.UnlockFields)));
/** A table's settings (D194), its cells as a grid of fields among them: loaded with the settings of the one part that has them (D1080). */
export const TableFields = lazyView(dynamic(() => import("../table-fields").then((m) => m.TableFields)));
export const TableStyleFields = lazyView(dynamic(() => import("../table-fields").then((m) => m.TableStyleFields)));
