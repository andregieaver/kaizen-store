// The parts the seven Sell pages share (batch A of the site's rewrite in ink, 9 December 2026; docs/site-pages/site-map.md, *The pages*,
// the Sell column): the hero's way in, the end's last sentence, and the payments block that Stays and rentals and Appointments both sell
// with. The live pages repeated that block nearly word for word on each; it is written once here, and each page gives it its own framing
// (its headline and lead sentence) and its own word for when the rest is paid (check-in, the appointment).
import type { Run } from "./ink";
import type { inkSite, Item } from "./ink-rows";

type Kit = ReturnType<typeof inkSite>;

/**
 * The hero's text link on every Sell page: the closest way to try it is to start, and *Get started* shows the three ways in (build it,
 * let the AI build the first version, or have it moved) with the 14 days free (site-map.md, *Get started*).
 */
export const startLink = (k: Kit) => ({ text: k.L("Three ways to get started", "Tre måter å komme i gang på"), href: "/get-started-fast" });

/** The end's last sentence on every Sell page: sign-up makes the store at once, free for 14 days (site-map.md, *What we found*). */
export const readyRun = (k: Kit): Run => ({ text: k.L(" Your store is ready at once, and free for 14 days.", " Butikken er klar med en gang, og gratis i 14 dager.") });

/**
 * How a booking is paid and cancelled (D66, `src/lib/pay-later.ts`, `PaymentFields` in `src/components/admin/product-editor.tsx`), the
 * same for appointments, stays and rentals (`appointment_settings`): all at booking (`now`), a deposit now and the rest later (`deposit`,
 * `DEFAULT_DEPOSIT_PERCENT` 30), or everything when they come (`venue`, marked paid by staff, `markBalancePaid()`); shoppers cancel on
 * their own until `cancel_hours` before (`DEFAULT_CANCEL_HOURS` 24, `selfServiceOpen()`), getting back what Stripe took; appointments may
 * also be moved (`move_booking()`), stays and rentals are cancelled, never moved (docs/rules/admin/commerce.md, Bookings). With a
 * deposit the card is kept for a no-show fee, charged only when staff tick it (`markNoShow()`; the editor's own words, product.en.ts).
 *
 * `at` is when the rest is paid in the page's words ("at check-in", "at the appointment"); `moves` whether the customer may move it.
 */
export function bookingPayments(k: Kit, o: { title: string; lead: string; at: { en: string; nb: string }; moves: boolean }) {
  const { L } = k;
  const at = L(o.at.en, o.at.nb);
  const facts: Item[] = [
    {
      icon: "creditCard",
      name: L("All at booking", "Alt ved bestilling"),
      line: L("The whole price is paid online when they book.", "Hele prisen betales på nett når de bestiller."),
    },
    {
      icon: "wallet",
      name: L("A deposit at booking", "Depositum ved bestilling"),
      line: L(
        `A share when they book, 30 % unless you choose another, and the rest ${at}.`,
        `En del når de bestiller, 30 % om du ikke velger noe annet, og resten ${at}.`,
      ),
    },
    {
      icon: "mapPin",
      name: L(`All ${at}`, `Alt ${at}`),
      line: L("Nothing to pay online. You mark it paid when they come.", "Ingenting å betale på nett. Du markerer det som betalt når de kommer."),
    },
    {
      icon: "rotateCcw",
      name: L("Free cancelling", "Gratis avbestilling"),
      line: o.moves
        ? L(
            "They cancel or move it themselves until the hours before that you set, 24 unless you choose otherwise, and get back what they paid online.",
            "De avbestiller eller flytter selv fram til timene før som du setter, 24 om du ikke velger noe annet, og får tilbake det de betalte på nett.",
          )
        : L(
            "They cancel it themselves until the hours before that you set, 24 unless you choose otherwise, and get back what they paid online.",
            "De avbestiller selv fram til timene før som du setter, 24 om du ikke velger noe annet, og får tilbake det de betalte på nett.",
          ),
    },
  ];
  return k.band({
    title: o.title,
    under: [
      { text: o.lead, bold: true },
      {
        text: L(
          " With a deposit, their card is kept for a no-show fee, charged only when you ask.",
          " Med depositum lagres kortet for et gebyr ved uteblivelse, som bare belastes når du ber om det.",
        ),
      },
    ],
    facts,
  });
}
