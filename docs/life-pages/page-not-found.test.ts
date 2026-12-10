// Kaizena Life's 404 page (`/page-not-found`, the store's *not found* page, D112), made in ink on 10 December 2026. The page it replaces
// sent every visitor's *Go to the home page* to `/no`, the Norwegian store, whatever market they were in (found while reading the site,
// docs/life-pages/site-map.md). Here the button goes to `/`, which each market writes as its own front page (`/` on the international
// market, `/no` in Norway, `/se` in Sweden), and four pages people come for are one step away. No Start free: a visitor who missed a page
// wants their way back first.
import { expect, it } from "vitest";

import { inkCss, inkPageDoc, lifeChecks, lifePage, quiet, t, type LifeKit } from "./life";

const hero = (k: LifeKit) =>
  k.hero({
    title: t(`This page is not here. ${quiet("The rest of Kaizena Life is.")}`),
    lead: [
      { text: t("The address may be old, or have a typo in it."), bold: true },
      { text: t(" Start again from the front page, or go straight to what you came for.") },
    ],
    action: { label: t("Go to the home page"), href: "/" },
    link: { text: t("See every feature"), href: "/features" },
  });

const ways = (k: LifeKit) =>
  k.list({
    title: t(`Where people usually go. ${quiet("One step away.")}`),
    under: [{ text: t("Each of these is in the menu at the top of every page, too.") }],
    items: [
      { icon: "listChecks", name: t("Every feature"), line: t("Today, tasks, the family, money, training and the rest, each with its own page."), href: "/features", link: t("See every feature") },
      { icon: "wallet", name: t("Plans and prices"), line: t("What Free and Plus include, and what Plus costs where you live."), href: "/plans", link: t("See the plans") },
      { icon: "users", name: t("For families"), line: t("One calendar for everyone, a screen for the hallway and a shared shopping list."), href: "/families", link: t("See Kaizena Life for families") },
      { icon: "messageCircle", name: t("Support"), line: t("Getting started, changing your plan, deleting your account and how to reach us."), href: "/support", link: t("Go to support") },
    ],
  });

function build(k: LifeKit) {
  return inkPageDoc({
    title: t("Page not found"),
    slug: "page-not-found",
    seo: {
      title: t("Page not found · Kaizena Life"),
      description: t("This page is not here. Go back to Kaizena Life's front page, or straight to the features, the plans, families or support."),
    },
    rows: [hero(k), ways(k)],
    css: inkCss(),
  });
}

export const notFoundPage = () => lifePage("page-not-found", build);

lifeChecks("page-not-found", notFoundPage);

it("sends every visitor to their own market's front page, never to one market", () => {
  const page = JSON.stringify(notFoundPage());
  expect(page).toContain('"href":"/"');
  expect(page).not.toMatch(/"href":"\/(no|se|xi)"/);
  for (const href of ["/features", "/plans", "/families", "/support"]) expect(page).toContain(`"href":"${href}"`);
});
