"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";

import type { MovingPartProps } from "../moving-parts";

import { lazyView, showChildren, whenIdle } from "./lazy-view";

/**
 * The interactive parts of page components (a Before and after's slider, a gallery's lightbox and fade, a logo carousel, tabs, a table that scrolls, videos,
 * embedded HTML, a modal, the recommended grid and search), each loaded only on a page that draws it (D211, `lazyView()`).
 * Those wrapping the server's content show it while their script loads. A form is not here, nor a listing's filter button: what
 * a visitor types or presses before its script runs would be lost, so they are in the page's first scripts.
 */
export const GalleryLightbox = lazyView(dynamic(() => import("../gallery-lightbox").then((m) => m.GalleryLightbox)), showChildren);
export const BeforeAfterSlider = lazyView(dynamic(() => import("../before-after-slider").then((m) => m.BeforeAfterSlider)), showChildren);
export const GalleryFade = lazyView(dynamic(() => import("../gallery-fade").then((m) => m.GalleryFade)));
export const BrandsCarousel = lazyView(dynamic(() => import("../brands-carousel").then((m) => m.BrandsCarousel)));
export const TabsView = lazyView(dynamic(() => import("../tabs-view").then((m) => m.TabsView)));
export const TableScroll = lazyView(dynamic(() => import("../table-scroll").then((m) => m.TableScroll)), showChildren);
export const UploadedVideo = lazyView(dynamic(() => import("../video-view").then((m) => m.UploadedVideo)));
export const AnimationPlayer = lazyView(dynamic(() => import("../animation-view").then((m) => m.AnimationPlayer)));
export const EmbeddedVideo = lazyView(dynamic(() => import("../video-view").then((m) => m.EmbeddedVideo)));
export const BackgroundVideo = lazyView(dynamic(() => import("../background-video").then((m) => m.BackgroundVideo)));
/** A marbled background's lines (`marble-ink.tsx`): their mathematics loads only on a page that has one. */
export const MarbleInk = lazyView(dynamic(() => import("../marble-ink").then((m) => m.MarbleInk)));
export const HtmlFrame = lazyView(dynamic(() => import("../html-frame").then((m) => m.HtmlFrame)));
export const PageModal = lazyView(dynamic(() => import("../page-modal").then((m) => m.PageModal)));
export const RecommendedGrid = lazyView(dynamic(() => import("../recommended-grid").then((m) => m.RecommendedGrid)), showChildren);
export const SearchBox = lazyView(dynamic(() => import("../search-box").then((m) => m.SearchBox)));
export const DomainSearchBox = lazyView(dynamic(() => import("../domain-search-box").then((m) => m.DomainSearchBox)));
/** A product tile's stock and Add to cart (D557): loaded only on a page whose grids show them; nothing is drawn until the facts arrive. */
export const TileShop = lazyView(dynamic(() => import("../tile-shop").then((m) => m.TileShop)));
/** A Christmas calendar (D928): its frame and numbered doors are in the server's HTML; what is behind them is asked once its script runs. */
export const AdventCalendar = lazyView(dynamic(() => import("../advent-calendar").then((m) => m.AdventCalendar)));
/**
 * A showroom's door (D1047): the still picture, the heading and Enter are in the server's HTML. The 3D room is not here: the door fetches
 * it on a press, and Three.js with it.
 */
export const ShowroomDoor = lazyView(dynamic(() => import("../showroom-door").then((m) => m.ShowroomDoor)));
/** A countdown to a fixed moment (D561): drawn in the browser only, gone at zero. */
export const CountdownView = lazyView(dynamic(() => import("../countdown-view").then((m) => m.CountdownView)));
/** Cards' filter chips (D916): every card is in the server's HTML, shown, until the chips are here. */
export const CardsFilter = lazyView(dynamic(() => import("../cards-filter").then((m) => m.CardsFilter)));
/** Figures that count up as they come into view (D561); the server's HTML holds them as typed. */
export const StatsView = lazyView(dynamic(() => import("../stats-view").then((m) => m.StatsView)));
/**
 * A ticker band, a scroll story, a heading's words that take turns (D963), spin the product or a shoppable picture (D964), from
 * `moving-parts.tsx`: drawn by the server, their CSS and words loaded only on a page that has one; one stand-in for them all. Words taking
 * turns show the first while it loads.
 */
export const MovingPart = lazyView(
  dynamic(() => import("../moving-parts").then((m) => m.MovingPart)),
  (props: MovingPartProps) => props.kind === "turns" && props.words[0],
);
/** The theme store's preview stage (D247): drawn only on the theme pages. */
export const ThemePreviewStage = lazyView(dynamic(() => import("../theme-preview-stage").then((m) => m.ThemePreviewStage)));
/** The language switch (D479, D312): drawn only where a site offers more than one language. */
export const LanguageSwitch = lazyView(dynamic(() => import("../language-switch").then((m) => m.LanguageSwitch)));
/** A carousel's controls (D155): the frame (`carousel.tsx`) draws the row and the arrows as the server does until they are here. */
export const CarouselControls = lazyView(
  dynamic(() => import("../carousel-controls").then((m) => m.CarouselControls)),
  ({ still }: { still?: ReactNode }) => still,
);
/** The marker of an A/B test's page goal (D148 phase 20): only on a page a running test names, once the browser is idle; it draws nothing. */
export const AbPageGoal = whenIdle(lazyView(dynamic(() => import("../ab/ab-page-goal").then((m) => m.AbPageGoal))));
/**
 * An A/B test's page marker and the store's assignment script (D148): loaded only on a page under a running test, or a store with one, so no
 * other page carries them (or the A/B vocabulary they read) in its first scripts.
 */
export const AbMarker = lazyView(dynamic(() => import("../ab/ab-marker").then((m) => m.AbMarker)));
export const AbAssign = lazyView(dynamic(() => import("../ab/ab-assign").then((m) => m.AbAssign)));
/**
 * A lock's email box (D974): drawn by the server and its script preloaded with the page's own, so it is ready as the page wakes up. Its
 * address box keeps what was typed before (it is read from the box when sent), and without a script it posts nowhere in the address bar.
 */
export const UnlockBox = lazyView(dynamic(() => import("../unlock-form").then((m) => m.UnlockForm)));
/** Free pages a month (D990): keeps a page the reader opened free, under it; drawn only on such a page, once the browser is idle. */
export const FreeReadKeeper = whenIdle(lazyView(dynamic(() => import("../free-read-keeper").then((m) => m.FreeReadKeeper))));
