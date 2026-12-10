// Batch D's shared part (docs/life-pages/site-map.md, *Part 2*: Training, Contacts, Community, Podcast Studio): what the four pages' windows
// and touches have in common, which the Life kit (life.ts) leaves to each page.
//
// - `menu(first)`: the window's side, the app's own menu (`components/app-shell/nav-defs.tsx`, labels from `messages/en/common.json`: Today,
//   Calendar, Planning, Life, Health, Cash Flow) with the page's own place first, as a person who put it there sees it (the menu can be
//   rearranged, and the renderer chooses the first item). Training is reached from *Health* (`/app/body`), the others from *More*.
// - `inView`: the window's motion as Home's (fades in once it is in view, `data-fx-in`; settles as it scrolls), so a touch plays only then.
// - `planLink(k, which)`: the plan a part needs (`k.plan`, site-map.md *Links between pages*) as a small link under the first list's
//   headline, where it stays in view beside the list.
// - `inTurn(...)`: CSS that brings a window's lines in one after another once it is in view, never with reduced motion; without it the
//   window reads whole.
import { margin } from "../site-pages/parts";
import { t, type LifeKit } from "./life";

/** The app's own menu with the page's place first. */
export const menu = (first: string): string[] => [first, ...["Today", "Calendar", "Planning", "Life", "Health", "Cash Flow"].filter((m) => m !== first)].map((m) => t(m));

/** The plan a part needs, linked to the plans, under a list's headline. */
export const planLink = (k: LifeKit, which: "free" | "plus") => {
  const plan = k.plan(which);
  return k.smallLink(plan.text, plan.href, { style: margin(12, 0, 0, 0) });
};

/** Home's motion for a window that carries a touch: it fades in once in view, and settles as the page scrolls. */
export const inView = { motion: { enter: { effect: "fade", trigger: "view", speed: "fast" }, scroll: { effect: "scale-down", intensity: "subtle" } } };

/**
 * Lines of a window that arrive one after another once it is in view: `part` is the part's place in the window (1 for the first), `lines`
 * the lines' places in it, `from` when the first starts and `step` the seconds between them. Each fades and rises into place; before its
 * turn it is not drawn. Only with motion (`prefers-reduced-motion:no-preference`), and only once `data-fx-in` marks the window in view.
 */
export function inTurn(scope: string, o: { part: number; lines: number[]; from: number; step: number; name?: string }): string {
  const name = o.name ?? "kl-turn";
  const sel = (n: number) => `${scope} [data-fx-in] .grid.min-w-0>div:nth-child(${o.part}) li:nth-child(${n})`;
  return o.lines.map((n, i) => `${sel(n)}{animation:${name} .6s ease ${(o.from + i * o.step).toFixed(2)}s both}`).join("");
}

/** The keyframes `inTurn` uses: from below and unseen to in place. */
export const TURN_KEYS = "@keyframes kl-turn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}";
