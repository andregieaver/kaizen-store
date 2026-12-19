import { daAuction } from "./messages/da-auction";
import { enAuction, type AuctionMessages } from "./messages/en-auction";
import { nbAuction } from "./messages/nb-auction";
import { svAuction } from "./messages/sv-auction";
import { overlayMessages } from "./ui-catalog";
import { registeredTexts } from "./ui-registry";

/**
 * Bidding's words (D1059), apart from `t()` as a showroom's are (`showroomText()`), so only a page about bidding loads them. A language
 * translated by AI takes its `ui:auction.*` texts, laid over the English; else English.
 */
const HAND: Partial<Record<string, AuctionMessages>> = { nb: nbAuction, sv: svAuction, da: daAuction, en: enAuction };

export function auctionText(lang: string): AuctionMessages {
  if (Object.hasOwn(HAND, lang)) return HAND[lang]!;
  const texts = registeredTexts(lang);
  return texts ? overlayMessages("ui", { auction: enAuction }, texts, lang).auction : enAuction;
}
