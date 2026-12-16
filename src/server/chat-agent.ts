import "server-only";

import { sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { headers } from "next/headers";

import { db, readDb } from "@/db/client";
import { chatTag } from "@/lib/cache-tags";
import { cleanReply, embedTools, kaizenTools, returnFacts, SHOP_DESTINATIONS, SHOP_TOOLS, shownSoFar, storeTools, systemPrompt, type ChatAction, type ChatProduct, type ChatReply } from "@/lib/chat";
import { brandVoiceGuide } from "@/lib/brand";
import { chatAgentInput, navigateArgs, type ChatRequest } from "@/lib/chat-schema";
import { cleanAvatarStyle, type AvatarStyle } from "@/lib/chat-avatar";
import { chatDetails } from "@/lib/custom-fields";
import { extensionLife } from "@/lib/extensions";
import { featureOn } from "@/lib/store-features";
import { cardNotices, noticesFor, noticeText, type CampaignNotice, type CampaignNotices } from "@/lib/campaign-notices";
import { t } from "@/lib/i18n";
import type { Market } from "@/lib/markets";
import { formatMoney } from "@/lib/money";
import { marketPath } from "@/lib/paths";
import type { PriceView } from "@/lib/pricing";
import { priceUnitSentence } from "@/lib/unit-price-text";
import { SUPPORT_TOOLS } from "@/lib/support-tools";
import { CHIPS_MAX, type SupportCard, type SupportChip } from "@/lib/support-visitor";
import { TRANSCRIPT_DAYS_OFF, type EscalationCategory, type SupportMode } from "@/lib/support-rules";
import { z } from "zod";

import { AiError, aiFor, aiTag, canSpeak, chatWithTools, streamWithTools, type AiConnection, type ToolChatMessage, type ToolDefinition } from "./ai";
import { audit, type Account } from "./auth";
import { brandOf } from "./brand";
import { campaignNotices } from "./campaign-notices";
import { getProduct, getVariantStock, type GridProduct } from "./catalog";
import { UNLIMITED, availabilityOf, type VariantStock } from "@/lib/stock-availability";
import { searchKnowledge } from "./knowledge";
import { publishedPageNames } from "./page-reads";
import { getPlatformChrome } from "./platform-navigation";
import { queryVector } from "./query-vector";
import { recommendForChat } from "./recommend";
import { budgetVisitor } from "./request-budget";
import { searchProducts } from "./search";
import { col, typedRow } from "./typed-rows";
import { pickupFacts } from "./pickup-facts";
import { getShippingFacts } from "./seo";
import type { Store } from "./stores";
import { siteTerms } from "./taxonomy";
import { termTextFor } from "@/lib/term-texts";
import { settingsOf } from "./support";
import { owned } from "./owned";

type Row = Record<string, unknown>;

/**
 * The chat agent (D81): Kaizen's or a store's, answering visitors from the
 * site's own facts through tools, and opening pages for them. The model
 * only words the answers and chooses tools; every product, price, stock
 * level and page comes from Kaizen's own reads, and what is shown is
 * cleaned (`cleanReply`). Conversations are not kept: the visitor's
 * browser holds them and sends them with each question.
 */

export type ChatAgent = {
  storeId: string | null;
  enabled: boolean;
  name: string;
  occupation: string;
  avatar: { url: string; width: number; height: number } | null;
  /** How the picture is framed on the site (D233), null for the standard look. */
  avatarStyle: AvatarStyle | null;
  greeting: Record<string, string>;
  instructions: string;
  voice: boolean;
  dailyLimit: number;
};

export { chatTag } from "@/lib/cache-tags";

function toAgent(row: Row): ChatAgent {
  return {
    storeId: row.store_id ? String(row.store_id) : null,
    enabled: Boolean(row.enabled),
    name: String(row.name),
    occupation: String(row.occupation),
    avatar: (row.avatar as ChatAgent["avatar"]) ?? null,
    avatarStyle: cleanAvatarStyle(row.avatar_style),
    greeting: (row.greeting as Record<string, string>) ?? {},
    instructions: String(row.instructions),
    voice: Boolean(row.voice),
    dailyLimit: Number(row.daily_limit),
  };
}

/** A site's agent as saved, or null; cached for the site's pages. */
export async function getChatAgent(storeId: string | null): Promise<ChatAgent | null> {
  "use cache";
  cacheLife("tagged");
  cacheTag(chatTag(storeId));
  const [row] = await readDb().execute<Row>(sql`select * from commerce.chat_agents where ${owned(storeId)}`);
  return row ? toAgent(row) : null;
}

/** The same for the admin, per request. */
export async function getChatAgentForEdit(storeId: string | null): Promise<ChatAgent | null> {
  const [row] = await db().execute<Row>(sql`select * from commerce.chat_agents where ${owned(storeId)}`);
  return row ? toAgent(row) : null;
}

/** What the site's pages show of its chat: who answers, how it greets, whether it listens and speaks, and how the desk works (D216). */
export type ChatWidgetProfile = {
  name: string;
  occupation: string;
  /** The agent's picture, with the media library's small copy (480 px) when it has one: the widget shows it at most 48 px wide. */
  avatar: (NonNullable<ChatAgent["avatar"]> & { small: string | null }) | null;
  avatarStyle: ChatAgent["avatarStyle"];
  greeting: Record<string, string>;
  voice: boolean;
  /** Who answers the site's customers: the chat agent alone (`off`), the AI first, or people only. */
  mode: SupportMode;
  /** Whether the AI answers first here (an agent with a text model, and the desk not people only). */
  ai: boolean;
  /** How long a conversation is kept after it ends, in days, for the notice. */
  keptDays: number;
  /**
   * What an AI does with the customer's messages besides answering, said in the notice (D391): reading their tone and summarising the
   * conversation, each while the desk is on, has it switched on and has a text model to do it.
   */
  aiUse: { tone: boolean; summaries: boolean };
};

/** The desk's settings as the site's cached pages read them, with a store's extension facts, or null before its first conversation. */
async function cachedDeskSettings(storeId: string | null) {
  const [row] = await readDb().execute<Row>(
    sql`select *, (store_id is null or commerce.extension_on(store_id, 'support_desk')) as desk_on,
      case when store_id is not null then commerce.store_extension_facts(store_id) end as extension_facts
      from commerce.support_settings where ${owned(storeId)}`,
  );
  return row ? { settings: settingsOf(row), facts: row.extension_facts ?? null } : null;
}

/** The media library's small copy of a picture, by its address (unique), or null for a picture from elsewhere. */
async function smallCopy(storeId: string | null, url: string): Promise<string | null> {
  const row = await typedRow(z.object({ thumbnail_url: col.text.nullable() }), sql`select thumbnail_url from commerce.media where url = ${url} and ${owned(storeId)}`, readDb());
  return row?.thumbnail_url ?? null;
}

/**
 * The widget for a site's pages, or null when there is no chat: with support off, while its agent is off or it has no text model
 * (as before); with the AI first or people only, always (D216, step 5), the AI answering first only where it can. Cached with the
 * agent, the desk's settings (`chatTag`) and the site's AI settings.
 */
export async function chatWidgetFor(storeId: string | null): Promise<ChatWidgetProfile | null> {
  "use cache";
  // A store without a provider of its own answers with Kaizena Flow's, so its pages keep the platform's tag too.
  cacheTag(chatTag(storeId), aiTag(storeId), aiTag(null));
  const [agent, connection, desk] = await Promise.all([getChatAgent(storeId), aiFor(storeId), cachedDeskSettings(storeId)]);
  // A week, or until the desk's extension stops by date (its trial, end or grace period, which `extension_on()` reads): D1024.
  const life = extensionLife(desk?.facts, "support_desk");
  if (life) cacheLife(life);
  else cacheLife("tagged");
  const settings = desk?.settings ?? null;
  const mode = settings?.mode ?? "off";
  const ai = agent !== null && Boolean(connection?.textModel) && mode !== "people" && (mode === "ai_first" || agent.enabled);
  if (mode === "off" && !ai) return null;
  const people = mode === "people";
  const picture = people ? null : (agent?.avatar ?? null);
  return {
    name: people ? "" : (agent?.name ?? ""),
    occupation: people ? "" : (agent?.occupation ?? ""),
    avatar: picture && { ...picture, small: await smallCopy(storeId, picture.url) },
    avatarStyle: people ? null : (agent?.avatarStyle ?? null),
    greeting: people ? {} : (agent?.greeting ?? {}),
    voice: ai && agent!.voice && canSpeak(connection!),
    mode,
    ai,
    keptDays: mode === "off" || !settings ? TRANSCRIPT_DAYS_OFF : settings.transcriptDays,
    aiUse: {
      tone: mode !== "off" && Boolean(settings?.toneOn) && Boolean(connection?.textModel),
      summaries: mode !== "off" && Boolean(settings?.summariesOn) && Boolean(connection?.textModel),
    },
  };
}

export type SaveAgentResult = { ok: true } | { ok: false; problems: string[] };

export async function saveChatAgent(account: Account, storeId: string | null, raw: unknown): Promise<SaveAgentResult> {
  const parsed = chatAgentInput.safeParse(raw);
  if (!parsed.success) return { ok: false, problems: [...new Set(parsed.error.issues.map((issue) => issue.message))] };
  const agent = parsed.data;
  const greeting = Object.fromEntries(Object.entries(agent.greeting).filter(([, text]) => text));
  await db().execute(sql`
    insert into commerce.chat_agents (store_id, enabled, name, occupation, avatar, avatar_style, greeting, instructions, voice, daily_limit, updated_by)
    values (${storeId}::uuid, ${agent.enabled}, ${agent.name}, ${agent.occupation}, ${agent.avatar ? JSON.stringify(agent.avatar) : null}::jsonb,
      ${agent.avatarStyle ? JSON.stringify(agent.avatarStyle) : null}::jsonb,
      ${JSON.stringify(greeting)}::jsonb, ${agent.instructions}, ${agent.voice}, ${agent.dailyLimit}, ${account.id}::uuid)
    on conflict (store_id) do update set
      enabled = excluded.enabled, name = excluded.name, occupation = excluded.occupation, avatar = excluded.avatar, avatar_style = excluded.avatar_style,
      greeting = excluded.greeting, instructions = excluded.instructions, voice = excluded.voice,
      daily_limit = excluded.daily_limit, updated_at = now(), updated_by = excluded.updated_by
  `);
  await audit(account.id, storeId, "chat.agent_saved", { enabled: agent.enabled, name: agent.name, voice: agent.voice, dailyLimit: agent.dailyLimit });
  return { ok: true };
}

// Limits ------------------------------------------------------------------------

// A visitor's and a site's limits (D81) are `chat-turns.ts`'s, kept there so the docs guide's route (D444) counts its turns without this module.
export { VISITOR_LIMIT, pruneChatUsage, takeChatTurn, visitorKey } from "./chat-turns";

// The conversation ----------------------------------------------------------------

/** A chat widget on a site of the owner's own (D582, `support-widgets.ts`): the widget's id, the site's host and the privacy page. */
export type ChatEmbed = { id: string; host: string; privacyUrl: string | null };

/**
 * Where the agent talks: a store in one of its countries, or Kaizen's site; with `embed`, in the chat that desk shows on a site of its
 * own (D582), where only the knowledge base is searched and nothing of the shop, its pages or a customer's orders is offered.
 */
/** Kaizena Flow's own site answers in English unless `lang` says another of its languages (an email written in it, D332). */
export type ChatSite = { kind: "store"; store: Store; market: Market; embed?: ChatEmbed } | { kind: "kaizen"; embed?: ChatEmbed; lang?: string };

/** Rounds of tools before the model must answer. */
const ROUNDS = 4;

/**
 * A price as a sentence, the way the store shows it (B2B: with or without VAT, or both; with the market's decimals, D429). The owner's words
 * around the price are the cards' alone: the model is told the amount, never words it could repeat as its own.
 */
function priceText(price: PriceView, locale: string, lang: string, from: boolean): string {
  const m = t(lang);
  const amount = (minor: number) => formatMoney(minor, price.currency, locale, { decimals: price.decimals });
  const excl = Math.round(price.amountMinor / (1 + price.vat.rate));
  const shown =
    price.vat.shown === "excl"
      ? `${amount(excl)} ${m.vatExcluded}`
      : price.vat.shown === "choice"
        ? `${amount(price.amountMinor)} ${m.vatIncluded} (${amount(excl)} ${m.vatExcluded})`
        : `${amount(price.amountMinor)} ${m.vatIncluded}`;
  // The price per kg, litre or metre (D160), worked out in code from this price: the model repeats it and computes nothing.
  const unit = priceUnitSentence(price, locale, m);
  return `${from ? `${m.fromPrice} ` : ""}${shown}${unit ? ` (${unit})` : ""}`;
}

/** What the store's campaigns offer on a product, as the site words it (D115): the model repeats these and states no offer of its own. */
function offersOn(site: Extract<ChatSite, { kind: "store" }>, notices: CampaignNotices, productId: string, { gifts }: { gifts: boolean }): { card: string[]; told: string[] } {
  const { market } = site;
  const m = t(market.lang);
  const money = (minor: number) => formatMoney(minor, market.currency, market.locale, market.priceStyle);
  const mine = noticesFor(notices, productId);
  const say = (n: CampaignNotice) => `${n.name}: ${noticeText(n, m, money)}${n.signIn ? ` (${m.campaigns.signIn})` : ""}`;
  return { card: cardNotices(mine).map((n) => noticeText(n, m, money, { card: true })), told: mine.filter((n) => gifts || n.kind !== "gift").map(say) };
}

/** What the model is told of a price: the store's own sentence, or that it is given on request (D431), never the hidden price. */
const PRICE_ON_REQUEST = "Price on request: the price is not shown. The visitor can press Request a quote on the product's page, and the store emails a quote.";
const priceFor = (product: { priceOnRequest: boolean }, price: PriceView, locale: string, lang: string, from: boolean): string =>
  product.priceOnRequest ? PRICE_ON_REQUEST : priceText(price, locale, lang, from);

function card(
  site: Extract<ChatSite, { kind: "store" }>,
  product: Pick<GridProduct, "handle" | "title" | "image" | "price" | "priceOnRequest">,
  from: boolean,
  offers: string[] = [],
): ChatProduct {
  return {
    handle: product.handle,
    title: product.title,
    href: marketPath(site.store.slug, site.market.slug, `/p/${product.handle}`),
    image: product.image,
    // Price on request (D431): no price reaches the visitor's browser.
    price: product.priceOnRequest
      ? null
      : {
          amountMinor: product.price.amountMinor,
          currency: product.price.currency,
          referenceMinor: product.price.referenceMinor,
          vat: product.price.vat,
          measure: product.price.measure,
          // The market's decimals and the owner's words around the price (D429), drawn by the widget as the store's own cards draw them.
          ...(product.price.decimals && { decimals: product.price.decimals }),
          ...(product.price.words && { words: product.price.words }),
        },
    from,
    ...(offers.length > 0 && { offers }),
  };
}

const json = (value: unknown) => JSON.stringify(value).slice(0, 6000);

/**
 * A site tool's answer: JSON for the model, and what the widget draws from it (a page opened, product cards, link chips, D583). A search of
 * the knowledge with words to look for says how many passages it found (`knowledge`), for the gap list (ecosystem plan E4.3).
 */
type ToolOutcome = { result: string; action?: ChatAction; products?: ChatProduct[]; chips?: SupportChip[]; knowledge?: { found: number } };

/**
 * The visitor behind a chat turn, for the search's ceiling on the AI (bloat review step 0.21): the same key the store's search page
 * counts by (`budgetVisitor()`), so the two share a visitor's budget. The turn's own key for `takeChatTurn()` is made in the route and
 * not handed down, so it is read from the request; outside one (an email turn's job, a test) the search counts as one anonymous visitor.
 */
async function searchVisitor(): Promise<string | null> {
  try {
    return budgetVisitor(await headers());
  } catch {
    return null;
  }
}

/** The site pages a widget's search found, as chips under the answer (at most this many, the best first). */
const PAGE_CHIPS = 2;

async function storeTool(site: Extract<ChatSite, { kind: "store" }>, name: string, args: Record<string, unknown>, request: ChatRequest): Promise<ToolOutcome> {
  const { store, market } = site;
  const text = (key: string) => (typeof args[key] === "string" ? String(args[key]).trim().slice(0, 200) : "");
  // A website (D178 step 5: the online shop off) answers from its pages and knowledge only, whatever a model asks.
  const selling = featureOn(store, "shop");
  if (!selling && (SHOP_TOOLS as readonly string[]).includes(name)) return { result: json({ error: "This store does not sell online." }) };
  switch (name) {
    case "search_products": {
      const query = text("query");
      if (!query) return { result: json({ error: "Say what to look for." }) };
      const vectorFor = (storeId: string, space: string, words: string, visitor: string | null) => queryVector(storeId, space, words, "search", visitor);
      const [found, notices] = await Promise.all([searchProducts({ storeId: store.id, market }, query, vectorFor, null, 6, await searchVisitor()), campaignNotices(store.id, market)]);
      const offers = new Map(found.products.map((p) => [p.id, offersOn(site, notices, p.id, { gifts: false })] as const));
      const products = found.products.map((p) => card(site, p, p.priceVaries, offers.get(p.id)?.card));
      return {
        result: json({
          products: found.products.map((p) => {
            const told = offers.get(p.id)?.told ?? [];
            return { handle: p.handle, title: p.title, price: priceFor(p, p.price, market.locale, market.lang, p.priceVaries), ...(told.length > 0 && { offers: told }) };
          }),
          ...(found.products.length === 0 ? { note: "Nothing found. Try other words, or say so." } : {}),
        }),
        products,
      };
    }
    case "recommend_products": {
      // The store's recommendation engine (D139): the same rules as its pages, for this visitor; the model only words them.
      const handle = text("handle") || /^\/(?:[^/]+\/){0,3}p\/([a-z0-9-]+)/.exec(request.path ?? "")?.[1] || "";
      const looking = handle ? await getProduct(store.id, market, handle) : null;
      const query = text("query");
      const signals = { ...request.signals, searches: query ? [query, ...request.signals.searches].slice(0, 5) : request.signals.searches };
      const { on, picked } = await recommendForChat(store, market, { productId: looking?.id ?? null, signals });
      if (!on) return { result: json({ note: "The store's recommendations are off. Use search_products to find products instead." }) };
      if (picked.length === 0) return { result: json({ products: [], note: "Nothing to recommend right now. Say so, or search for what the visitor wants." }) };
      const notices = await campaignNotices(store.id, market);
      const offers = new Map(picked.map(({ product }) => [product.id, offersOn(site, notices, product.id, { gifts: false })] as const));
      return {
        result: json({
          products: picked.map(({ product, kind, note }) => {
            const told = offers.get(product.id)?.told ?? [];
            return {
              handle: product.handle,
              title: product.title,
              price: priceFor(product, product.price, market.locale, market.lang, product.priceVaries),
              relation: kind === "upsell" ? "a step up from what they are looking at" : kind === "complement" ? "an accessory or add-on that goes with it" : kind === "cross_sell" ? "a related product" : "similar to what they have shown interest in",
              ...(note ? { why: note } : {}),
              ...(told.length > 0 && { offers: told }),
            };
          }),
          note: "Present these, briefly, in this order. Do not add other products.",
        }),
        products: picked.map(({ product }) => card(site, product, product.priceVaries, offers.get(product.id)?.card)),
      };
    }
    case "get_product": {
      const product = await getProduct(store.id, market, text("handle"));
      if (!product) return { result: json({ error: "No such product in this store." }) };
      const [stock, notices] = await Promise.all([getVariantStock(store.id, product.variants.map((v) => v.id)), campaignNotices(store.id, market)]);
      const offers = offersOn(site, notices, product.id, { gifts: true });
      const cheapest = product.variants.reduce((low, v) => (v.price.amountMinor < low.price.amountMinor ? v : low), product.variants[0]);
      return {
        result: json({
          title: product.title,
          kind: product.kind === "goods" ? "product" : product.kind === "appointment" ? "appointment booked for a time on its page" : `${product.kind} booked for dates on its page`,
          description: product.description.slice(0, 1500),
          variants: product.variants.map((v) => ({
            options: v.options,
            price: priceFor(product, v.price, market.locale, market.lang, false),
            // Stock, policy and days are the store's own read (D172): the answer says "on backorder" only when this says so, and the days as given.
            ...stockFacts(v.delivery === "physical" ? stock.get(v.id) : UNLIMITED),
          })),
          subscriptions: product.plans.length > 0,
          // What the owner has let the chat say of the product\'s custom fields (D118), in the shopper\'s words.
          ...(chatDetails(product.fields).length > 0 ? { details: chatDetails(product.fields) } : {}),
          ...(offers.told.length > 0 ? { offers: offers.told, offersNote: "Offers are taken off in the cart." } : {}),
          ...(product.hostName ? { host: product.hostName } : {}),
        }),
        products: cheapest
          ? [
              card(
                site,
                { handle: product.handle, title: product.title, image: product.images[0] ?? null, price: cheapest.price, priceOnRequest: product.priceOnRequest },
                product.variants.length > 1,
                offers.card,
              ),
            ]
          : [],
      };
    }
    case "search_content": {
      const query = text("query");
      const passages = await searchKnowledge(store.id, query, market.locale);
      return {
        result: json({
          passages: passages.map((p) => ({ title: p.title, page: p.path, text: p.body })),
          ...(passages.length === 0 ? { note: "Nothing found in the store's pages or knowledge base." } : {}),
        }),
        ...(query ? { knowledge: { found: passages.length } } : {}),
      };
    }
    case "store_info": {
      const [shipping, pages, pickup] = await Promise.all([
        // Shipping only while the store sends goods (D1025).
        featureOn(store, "shipping") ? getShippingFacts(store.id, market) : Promise.resolve(null),
        publishedPageNames(store.id, market.locale),
        featureOn(store, "shipping") ? pickupFacts(store.id, market.code) : Promise.resolve([]),
      ]);
      const details = store.details;
      return {
        result: json({
          name: store.name,
          company: [details.legalName, details.organisationNumber && `org. ${details.organisationNumber}`].filter(Boolean).join(", ") || null,
          email: details.contactEmail,
          address: details.postalAddress,
          countries: store.markets.map((m) => m.name),
          visitorCountry: market.name,
          sellsTo: selling ? store.audience : null,
          sellsOnline: selling,
          shipping: selling && shipping
            ? {
                cost: formatMoney(shipping.amountMinor, shipping.currency, market.locale),
                freeOver: shipping.freeOverMinor === null ? null : formatMoney(shipping.freeOverMinor, shipping.currency, market.locale),
              }
            : null,
          // D237: where an order can be collected in the visitor's country, by name and town; its price and hours are shown at checkout.
          ...(pickup.length > 0 ? { collectInStore: { places: pickup, note: "Customers can choose to collect at these places at checkout, which shows the price." } } : {}),
          returns: selling ? returnFacts(store.returnPolicy, marketPath(store.slug, market.slug, "/withdraw")) : null,
          pages: [...new Map(pages.map(([, page]) => [page.slug, page.title])).entries()].slice(0, 30).map(([slug, title]) => ({ slug, title })),
        }),
      };
    }
    case "navigate":
      return navigateStore(site, args);
  }
  return { result: json({ error: `No tool called ${name}.` }) };
}

async function navigateStore(site: Extract<ChatSite, { kind: "store" }>, raw: Record<string, unknown>): Promise<ToolOutcome> {
  const { store, market } = site;
  const parsed = navigateArgs.safeParse(raw);
  if (!parsed.success) return { result: json({ error: "Say where to go." }) };
  const { to, handle = "", slug = "", query = "" } = parsed.data;
  const m = t(market.lang);
  // A website (D178 step 5: the online shop off) has no shop's places to open.
  if (!featureOn(store, "shop") && (SHOP_DESTINATIONS as readonly string[]).includes(to)) return { result: json({ error: "The agent cannot open that." }) };
  const go = (path: string, label: string): ToolOutcome => {
    const href = marketPath(store.slug, market.slug, path);
    return { result: json({ opened: href }), action: { type: "navigate", href, label } };
  };
  const missing = (what: string) => ({ result: json({ error: `No ${what} with that address. Search first.` }) });
  switch (to) {
    case "home":
      return go("", store.name);
    case "products":
      return go("/products", m.allProducts);
    case "cart":
      return go("/cart", m.cart);
    case "account":
      return go("/account", m.account.title);
    case "wishlist":
      return go("/wishlist", m.wishlist.title);
    case "blog":
      return go("/blog", m.blog);
    case "search":
      return query.trim() ? go(`/search?q=${encodeURIComponent(query.trim())}`, m.search.title) : { result: json({ error: "Say what to search for." }) };
    case "product": {
      const product = await getProduct(store.id, market, handle);
      return product ? go(`/p/${product.handle}`, product.title) : missing("product");
    }
    case "page":
    case "article": {
      const pages = new Map(await publishedPageNames(store.id, market.locale, to));
      const page = pages.get(slug);
      return page ? go(`${to === "article" ? "/blog" : ""}/${page.slug}`, page.title) : missing(to);
    }
    case "category":
    case "tag": {
      const term = (await siteTerms(store.id, "product")).find((candidate) => candidate.kind === to && candidate.slug === slug);
      return term ? go(`/${to}/${term.slug}`, termTextFor(term, market.locale).name) : missing(to);
    }
  }
  return { result: json({ error: "The agent cannot open that." }) };
}

/**
 * The chat's one tool in a widget on the owner's own websites (D582, D583): the desk's knowledge base documents and the pages of the
 * widget's own sites. A page's address goes to the model as data and, for the best few, to the visitor as a chip (made by code, never
 * written by the model).
 */
async function embedTool(site: ChatSite, name: string, args: Record<string, unknown>): Promise<ToolOutcome> {
  if (name !== "search_content" || !site.embed) return { result: json({ error: `No tool called ${name}.` }) };
  const storeId = site.kind === "store" ? site.store.id : null;
  const locale = site.kind === "store" ? site.market.locale : "en-GB";
  const query = typeof args.query === "string" ? args.query.trim().slice(0, 200) : "";
  const passages = await searchKnowledge(storeId, query, locale, 5, { widget: site.embed.id });
  const chips = [...new Map(passages.filter((p) => p.url).map((p) => [p.url!, { kind: "page" as const, label: p.title.slice(0, 80), href: p.url! }])).values()].slice(0, PAGE_CHIPS);
  return {
    result: json({ passages: passages.map((p) => ({ title: p.title, text: p.body, ...(p.url ? { page: p.url } : {}) })) }),
    ...(chips.length > 0 ? { chips } : {}),
    ...(query ? { knowledge: { found: passages.length } } : {}),
  };
}

async function kaizenTool(name: string, args: Record<string, unknown>): Promise<ToolOutcome> {
  switch (name) {
    case "search_content": {
      const query = typeof args.query === "string" ? args.query.trim().slice(0, 200) : "";
      const passages = await searchKnowledge(null, query, "en-GB");
      return { result: json({ passages: passages.map((p) => ({ title: p.title, page: p.path, text: p.body })) }), ...(query ? { knowledge: { found: passages.length } } : {}) };
    }
    case "site_info": {
      const chrome = await getPlatformChrome();
      const pages = [...chrome.pages.values()].map((page) => ({ slug: page.slug, title: page.title })).slice(0, 30);
      return { result: json({ name: "Kaizena Flow", company: chrome.business.legalName || null, email: chrome.business.contactEmail || null, pages }) };
    }
    case "navigate": {
      const parsed = navigateArgs.safeParse(args);
      if (!parsed.success) return { result: json({ error: "Say where to go." }) };
      const { to, slug = "" } = parsed.data;
      const go = (href: string, label: string): ToolOutcome => ({ result: json({ opened: href }), action: { type: "navigate", href, label } });
      if (to === "home") return go("/", "Kaizena Flow");
      if (to === "blog") return go("/blog", "Blog");
      if (to === "signUp") return go("/sign-up", "Start your store");
      if (to === "signIn") return go("/admin", "Sign in");
      if (to === "page" || to === "article") {
        const pages = new Map(await publishedPageNames(null, null, to));
        const page = pages.get(slug);
        return page ? go(`${to === "article" ? "/blog" : ""}/${page.slug}`, page.title) : { result: json({ error: `No ${to} with that address.` }) };
      }
      return { result: json({ error: "The agent cannot open that." }) };
    }
  }
  return { result: json({ error: `No tool called ${name}.` }) };
}

/**
 * Answers the visitor's last message: the model gets the rules, the
 * conversation and the site's tools, runs tools for up to a few rounds,
 * and words the answer. What the tools opened and found goes with it.
 */
/**
 * The chat's own `search_content` and `store_info` (Kaizen's `site_info`) for the silent partner (D216, step 8), as the visitor's chat
 * answers them, as JSON text. Nothing else of the chat's tools is offered there.
 */
export async function siteFactsTool(site: ChatSite, name: "search_content" | "store_info", args: Record<string, unknown>): Promise<string> {
  const request = { messages: [], signals: { views: [], searches: [] } } as unknown as ChatRequest;
  const outcome = site.kind === "store" ? await storeTool(site, name, args, request) : await kaizenTool(name === "store_info" ? "site_info" : name, args);
  return outcome.result;
}

/** The support tool that hands a conversation to a person (D216, 4.3a), as the model is given it. */
const HANDOFF = SUPPORT_TOOLS.find((tool) => tool.name === "handoff_to_human")!;
const handoffTool = { name: HANDOFF.name, description: HANDOFF.description, parameters: z.toJSONSchema(HANDOFF.input) as Record<string, unknown> };

/** A support tool's answer (D216, step 9): JSON for the model, and the chips and the card the widget draws from it. */
export type SupportToolOutcome = { result: string; chips?: SupportChip[]; card?: SupportCard; action?: string };

/** Support's own tools for one turn (D216, 4.3a): what the model is offered, and the server's handler, which checks each tool's needs itself. */
export type SupportToolSet = { definitions: ToolDefinition[]; run: (name: string, args: Record<string, unknown>) => Promise<SupportToolOutcome> };

/**
 * The agent's answer to a visitor. With `handoff` (support with the AI first, D216) it may also hand the conversation to a person:
 * the reply carries what the customer needs, and the caller moves the conversation to the queue after storing the answer. With
 * `support` (step 9) it has support's tools too: their chips and card come back with the reply.
 */
export async function runChat(
  site: ChatSite,
  agent: ChatAgent,
  request: ChatRequest,
  connection: AiConnection,
  options: {
    handoff?: boolean;
    support?: SupportToolSet;
    admin?: boolean;
    email?: boolean;
    /** By email, from the address the customer's orders were placed with (`docs/100-day-challenge.md` B1). */
    emailOrders?: boolean;
    /** By email on Kaizena Flow's own desks, from a Kaizena Flow account's address: its stores' tools (`emailAccount()`). */
    emailAccount?: boolean;
    /**
     * The answer as it is written (PSI PERF-08): its finished sentences so far, cleaned (`shownSoFar()`), each time they grow; empty
     * again when the model turns to tools after all. The reply returned is the whole answer, cleaned, as without it.
     */
    onText?: (shown: string) => void;
  } = {},
): Promise<ChatReply> {
  const lang = site.kind === "store" ? site.market.lang : (site.lang ?? "en");
  const m = t(lang);
  const messages: ToolChatMessage[] = [
    {
      role: "system",
      content: systemPrompt({
        site: site.kind === "store" ? site.store.name : "Kaizena Flow",
        kind: site.kind,
        agentName: agent.name,
        occupation: agent.occupation,
        lang,
        instructions: agent.instructions,
        path: request.path ?? null,
        today: new Date().toISOString().slice(0, 10),
        handoff: options.handoff,
        // The rules for a customer's orders belong to a store's desk; Kaizena Flow's own site has only an account's stores' tools.
        support: Boolean(options.support?.definitions.length) && !options.admin && site.kind === "store",
        admin: options.admin,
        // A brand that cannot be read leaves the tone to the agent's own guidance; the chat never fails for it.
        email: options.email,
        emailOrders: Boolean(options.email && options.emailOrders),
        emailAccount: Boolean(options.email && options.emailAccount),
        voice: brandVoiceGuide(await brandOf(site.kind === "store" ? site.store.id : null).catch(() => null)),
        embed: site.embed ? { host: site.embed.host } : null,
      }),
    },
    ...request.messages.map((message) => ({ role: message.role, content: message.content }) as ToolChatMessage),
  ];
  const siteTools: ToolDefinition[] = site.embed ? embedTools() : site.kind === "store" ? storeTools(featureOn(site.store, "shop")) : kaizenTools();
  const supportTools = options.support?.definitions ?? [];
  const supportNames = new Set(supportTools.map((tool) => tool.name));
  const tools = [...siteTools, ...(options.handoff ? [handoffTool] : []), ...supportTools];
  let handoff: string | undefined;
  let escalation: EscalationCategory | undefined;
  const chips = new Map<string, SupportChip>();
  let card: SupportCard | undefined;
  let kept: string | undefined;
  // What the answer stood on (ecosystem plan E4.3): the knowledge searches with words, the passages they found, and any other tool used.
  const knowledge = { searched: 0, found: 0, otherTools: 0 };
  const extras = () => ({
    ...(handoff ? { handoff, ...(escalation ? { escalation } : {}) } : {}),
    ...(chips.size > 0 ? { chips: [...chips.values()].slice(0, CHIPS_MAX) } : {}),
    ...(card ? { card } : {}),
    ...(kept ? { action: kept } : {}),
    ...(knowledge.searched > 0 && knowledge.found === 0 && knowledge.otherTools === 0 ? { foundNothing: true as const } : {}),
  });
  let action: ChatAction | null = null;
  const products = new Map<string, ChatProduct>();
  for (let round = 0; round <= ROUNDS; round++) {
    // The last round has no tools, so the model answers with what it has.
    const roundTools = round < ROUNDS ? tools : [];
    const step = options.onText ? await streamRound(connection, messages, roundTools, options.onText) : await chatWithTools(connection, messages, roundTools, { maxTokens: 600 });
    if (step.toolCalls.length === 0 || round === ROUNDS) {
      const reply = cleanReply(step.content ?? "", m.chat.sorry);
      return { reply, actions: action ? [action] : [], products: [...products.values()].slice(0, 6), ...extras() };
    }
    messages.push({ role: "assistant", content: step.content, tool_calls: step.toolCalls });
    const asked = step.toolCalls.slice(0, 4).map((call) => {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
      } catch {
        // Unreadable arguments: the tool says what it needs.
      }
      return { call, args };
    });
    // The site's own tools only read (search, a product, the store's facts, where to go), so the round's calls of them start together
    // (PSI PERF-08); the hand-off and the support desk's tools, which may write, go one by one below, and the answers keep the calls' order.
    const siteAnswers = new Map<string, Promise<ToolOutcome>>();
    for (const { call, args } of asked) {
      const name = call.function.name;
      if ((options.handoff && name === HANDOFF.name) || (options.support && supportNames.has(name))) continue;
      const answer = (site.embed ? embedTool(site, name, args) : site.kind === "store" ? storeTool(site, name, args, request) : kaizenTool(name, args)).catch((error: unknown): ToolOutcome => {
        if (error instanceof AiError) throw error;
        console.warn(`[chat] tool ${name} failed: ${error instanceof Error ? error.message : String(error)}`);
        return { result: json({ error: "That did not work just now." }) };
      });
      // Marked as handled at once: a support tool's error below must not leave a rejected answer unseen.
      answer.catch(() => {});
      siteAnswers.set(call.id, answer);
    }
    for (const { call, args } of asked) {
      if (!(call.function.name === "search_content" && siteAnswers.has(call.id))) knowledge.otherTools++;
      if (options.handoff && call.function.name === HANDOFF.name) {
        const parsed = HANDOFF.input.safeParse(args);
        handoff = parsed.success ? (parsed.data as { reason: string }).reason : "The customer asked for a person.";
        escalation = parsed.success ? (parsed.data as { category: EscalationCategory }).category : "asked_for_person";
        messages.push({ role: "tool", tool_call_id: call.id, content: json({ ok: true, note: "A person takes over after your reply. Tell the visitor in one short sentence." }) });
        continue;
      }
      if (options.support && supportNames.has(call.function.name)) {
        let answer: SupportToolOutcome;
        try {
          answer = await options.support.run(call.function.name, args);
        } catch (error) {
          if (error instanceof AiError) throw error;
          console.warn(`[chat] support tool ${call.function.name} failed: ${error instanceof Error ? error.message : String(error)}`);
          answer = { result: json({ error: "That did not work just now." }) };
        }
        for (const chip of answer.chips ?? []) chips.set(chip.href, chip);
        if (answer.card) card = answer.card;
        // One proposal or request per answer: the last one kept is the one the customer sees.
        if (answer.action) kept = answer.action;
        messages.push({ role: "tool", tool_call_id: call.id, content: answer.result.slice(0, 6000) });
        continue;
      }
      const outcome = await siteAnswers.get(call.id)!;
      if (outcome.knowledge) {
        knowledge.searched++;
        knowledge.found += outcome.knowledge.found;
      } else if (call.function.name === "search_content") {
        // A search without words, or one that failed: it found nothing, but nothing was looked for either.
        knowledge.otherTools++;
      }
      if (outcome.action) action = outcome.action;
      for (const product of outcome.products ?? []) products.set(product.handle, product);
      for (const chip of outcome.chips ?? []) chips.set(chip.href, chip);
      messages.push({ role: "tool", tool_call_id: call.id, content: outcome.result });
    }
    // Tool calls beyond the first four get an answer too, so the conversation stays well formed.
    for (const call of step.toolCalls.slice(4)) messages.push({ role: "tool", tool_call_id: call.id, content: json({ error: "Too many tools at once." }) });
  }
  return { reply: m.chat.sorry, actions: [], products: [], ...extras() };
}

/**
 * One round streamed: the finished sentences go to `onText` as they grow, and the whole answer when it is done; a round that ends in
 * tools takes back what it showed.
 */
async function streamRound(connection: AiConnection, messages: ToolChatMessage[], tools: ToolDefinition[], onText: (shown: string) => void) {
  let raw = "";
  let shown = "";
  const step = await streamWithTools(
    connection,
    messages,
    tools,
    (delta) => {
      raw += delta;
      const next = shownSoFar(raw);
      if (next !== shown) {
        shown = next;
        onText(shown);
      }
    },
    { maxTokens: 600 },
  );
  if (step.toolCalls.length > 0) {
    if (shown) onText("");
  } else {
    // The last sentence, which no space follows: the answer whole, as the reply keeps it.
    const whole = cleanReply(raw, "");
    if (whole && whole !== shown) onText(whole);
  }
  return step;
}

/**
 * What the chat may say of one variant's stock, from the store's own read: whether it can be bought, and for a variant that keeps
 * selling at zero, that it is on backorder and the days the store states. The words never come from the model.
 */
function stockFacts(stock: VariantStock | undefined): {
  available: boolean;
  availability: "in stock" | "on backorder" | "on pre-order" | "sold out";
  backorderShipsWithinDays?: number;
  expectedToShipFrom?: string;
} {
  if (!stock || stock === UNLIMITED) return { available: stock === UNLIMITED, availability: stock === UNLIMITED ? "in stock" : "sold out" };
  const kind = availabilityOf(stock);
  // A pre-order (D396): bought now, sent from its release date, which the store states.
  if (kind === "preorder" && stock.preorderUntil) return { available: true, availability: "on pre-order", expectedToShipFrom: stock.preorderUntil };
  if (kind === "in_stock") return { available: true, availability: "in stock" };
  if (kind === "backorder" && stock.backorderDays !== null) return { available: true, availability: "on backorder", backorderShipsWithinDays: stock.backorderDays };
  return { available: false, availability: "sold out" };
}
