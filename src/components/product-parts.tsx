import { FreeShippingNote, ProductSavedNote } from "./shop-notes";
import { drawsCartNote, productSaving } from "@/lib/shop-notes";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";

import { AppointmentPicker } from "@/components/lazy/product-pickers";
import { SwitchToBusiness } from "@/components/buyer";
import { CampaignNotices } from "@/components/campaign-notice";
import { CustomFieldGroups, CustomFieldView } from "@/components/custom-fields-view";
import { GiftCardBuy } from "@/components/lazy/product-pickers";
import { JsonLdScript } from "@/components/json-ld";
import { PageArticle } from "@/components/page-article";
import { Price, VatAmount } from "@/components/price";
import { PriceBreakTable } from "@/components/price-breaks";
import { ProductBar } from "@/components/product-bar";
import { ProductGallery } from "@/components/product-gallery";
import { ProductGrid } from "@/components/product-listing";
import { PlanAmount, PlanPrice, PurchaseOptions } from "@/components/purchase-options";
import { RangePicker } from "@/components/lazy/product-pickers";
import { VariantChoice, VariantPurchase } from "@/components/variant-choice";
import { passportPath } from "@/lib/product-passport";
import { siteUrl } from "@/lib/site";
import { OPTIONS_FROM } from "@/lib/variant-options";
import type { ShopTrack } from "@/components/shop-track";
import { toolCategories } from "@/lib/cookie-consent";
import { majorAmount } from "@/lib/shop-events";
import { VariantFields } from "@/components/variant-fields";
import { WishlistHeart } from "@/components/wishlist-heart";
import { noticesFor, type CampaignNotices as Notices } from "@/lib/campaign-notices";
import { percentText } from "@/lib/customer-tiers";
import { pickerLabels, rangePickerLabels } from "@/lib/booking-labels";
import { seasonName, seasonPrice } from "@/lib/booking-prices";
import { rangeCalendar } from "@/lib/booking-ranges";
import { slotWeek } from "@/lib/booking-slots";
import { structuredProperties } from "@/lib/custom-fields";
import { bindPage } from "@/lib/field-binding";
import { FieldLoopView } from "@/components/field-loop-view";
import { loopHeading, loopOf, loopShows, productLoopConfig } from "@/lib/field-loop";
import { fieldHeading, fieldToShow, groupHeading, groupsToShow } from "@/lib/field-parts";
import { optionLabel, t, type Messages } from "@/lib/i18n";
import type { BreakStep } from "@/lib/price-breaks";
import { lineMax, ruleWords, type QuantityRule } from "@/lib/quantity-rules";
import { pickerFor, type QuantityPicker } from "@/lib/quantity-stepper";
import { inView, shown, type Market } from "@/lib/markets";
import { formatMoney } from "@/lib/money";
import { todayIn } from "@/lib/analytics-period";
import { browserText } from "@/lib/browser-text";
import { pageBlocks, type PageContent, type ProductBlock } from "@/lib/page-content";
import { localizePage } from "@/lib/page-translation";
import { marketPath, marketUrl, storeSiteUrl } from "@/lib/paths";
import type { VariantStock } from "@/lib/stock-availability";
import { canOffer, stockNote } from "@/lib/stock-words";
import { productJsonLd } from "@/lib/structured-data";
import { lowestPlanPrice, planPrice } from "@/lib/subscriptions";
import { checkoutConsents } from "@/lib/checkout-consents";
import { unitLabelsOf } from "@/lib/unit-price-text";
import { db } from "@/db/client";
import { memberDiscountFor } from "@/server/customer-tiers";
import { getCustomer } from "@/server/customers";
import { appointmentSlots, getAppointmentOffer } from "@/server/appointments";
import { datesSentence, getBuyingDates, getVariantStock, maybeOnAuction, withinDates, type EconomicOperator, type ProductDetail } from "@/server/catalog";
import { relatedProducts } from "@/server/listing";
import { priceBreaksFor } from "@/server/price-breaks";
import { expressAreaFor, klarnaMessaging } from "@/server/express-checkout";
import type { BuyFacts } from "@/server/buy-facts";
import { blockedSchemes } from "@/server/producer-registrations";
import { buyerRulesFor, listPricesFor } from "@/server/price-lists";
import { getRangeOffer, getRangePricing, rangeDates } from "@/server/ranges";
import { getShippingFacts, storeFacts } from "@/server/seo";
import type { ReviewFacts } from "@/server/review-facts";
import { backInStockOn } from "@/server/stock-requests";
import { perRequest } from "@/server/request-memo";
import type { Store } from "@/server/stores";
import { partFeatureOn } from "@/lib/part-features";
import { stripeLocale } from "@/lib/checkout";
import { featureOn, type FeatureSource } from "@/lib/store-features";
import { themeLayersOf } from "@/lib/section-styles";

import { ProductRating, ProductReviews } from "./product-reviews";
import { ProductQuestion } from "./product-question";
import { QuoteRequest } from "@/components/lazy/product-pickers";
import { questionForm, questionKindOf, quoteFieldsOf } from "@/lib/product-question";
import { quoteFor } from "@/lib/quotes";
import { quotePrefill, quotesOfferedHere } from "@/server/quote-requests";

/**
 * The parts of a product's page (D79), each drawn where a product layout
 * places its product component: the back link, pictures, title (with the
 * wishlist heart), price, the business-only notice, the host, the buy
 * section (variants with stock for goods, times for appointments, dates for
 * stays and rentals), the description, the right of withdrawal, product
 * safety, related products and the store's custom fields (D118). The text parts are the page's cached shell;
 * what depends on the request (stock, free times and dates) streams in
 * inside the buy section's own `<Suspense>`, so the details stay plain HTML
 * (a finished boundary moves out of line once the page passes ~12 kB).
 */

export type ProductPageContext = {
  store: Store;
  market: Market;
  product: ProductDetail;
  m: Messages;
  /** The store's All products page (D83), which the back link returns to; else the market's front page. */
  back?: { href: string; title: string } | null;
  /** The store's campaigns (D115), announced on the page and on its related products' cards. */
  campaigns?: Notices;
  /** The product's published reviews (D301), while the store has reviews on; null or absent draws no review part. */
  reviews?: ReviewFacts | null;
  /** What the owner set about buying (bloat review step 2.13), read with the page's cached reads; absent in the admin's layout preview, where the parts read as before. */
  buy?: BuyFacts;
  /** The layout holds a basket note (the free-shipping part), so an add redraws the page; else it answers the count (bloat review step 2.4). */
  redraw?: boolean;
};

export function ProductPartView({ block, ctx }: { block: ProductBlock; ctx: ProductPageContext }) {
  const { store, market, product, m } = ctx;
  const base = marketPath(store.slug, market.slug);
  const headingId = `${block.id}-heading`;
  const heading = (fallback: string) =>
    block.showHeading === false ? null : (
      <h2 id={headingId} className="mb-2 font-medium">
        {block.heading || fallback}
      </h2>
    );
  const labelledBy = block.showHeading === false ? undefined : headingId;
  const forBusiness = product.audience === "businesses" ? "for-business" : undefined;

  switch (block.part) {
    case "back": {
      // The trail (code review FF7): Home, the product's first category (else the All products page, D83, where the store has one), the
      // product. Kept small: the product page's <main> has a byte budget (e2e/performance.spec.ts).
      const up = product.category
        ? { href: marketPath(store.slug, market.slug, `/category/${product.category.slug}`), name: product.category.name }
        : ctx.back
          ? { href: ctx.back.href, name: ctx.back.title }
          : null;
      return (
        <nav aria-label={m.youAreHere}>
          <ol className="flex flex-wrap gap-x-1.5 text-sm">
            {[{ href: base, name: m.home }, ...(up ? [up] : [])].map((step) => (
              <li key={step.href}>
                <Link href={step.href} className="underline">
                  {step.name}
                </Link>
                {" /"}
              </li>
            ))}
            <li aria-current="page">{product.title}</li>
          </ol>
        </nav>
      );
    }
    case "gallery": {
      const images = galleryImages(product);
      return (
        <ProductGallery
          images={images}
          productId={product.id}
          title={product.title}
          thumbnails={block.thumbnails !== false}
          labels={{
            label: m.galleryLabel,
            previous: m.galleryPrevious,
            next: m.galleryNext,
            show: images.map((image, i) =>
              image.kind === "video" ? m.productMedia.showVideo(i + 1) : image.kind === "model" ? m.productMedia.showModel(i + 1) : m.galleryShow(i + 1),
            ),
            slide: images.map((_, i) => m.gallerySlide(i + 1, images.length)),
            media: {
              video: m.productMedia.video,
              model: m.productMedia.model,
              view3d: m.productMedia.view3d,
              loading3d: m.productMedia.loading3d,
              controls3d: m.productMedia.controls3d,
              play: m.productMedia.play,
              playsFrom: { youtube: m.productMedia.playsFrom("YouTube"), vimeo: m.productMedia.playsFrom("Vimeo") },
            },
          }}
        />
      );
    }
    case "title":
      return (
        <div className="flex items-start justify-between gap-4">
          <h1 className="flex-1 font-heading text-3xl tracking-tight">{product.title}</h1>
          {block.wishlist !== false && (
            <WishlistHeart
              store={store.slug}
              market={market.slug}
              storeId={store.id}
              productId={product.id}
              placement="page"
              labels={{ save: m.wishlist.save(product.title), saved: m.wishlist.saved, removed: m.wishlist.removed }}
            />
          )}
        </div>
      );
    case "price":
      // Price on request (D431): the words, never the price.
      if (product.priceOnRequest) return <p className={block.large !== false ? "text-2xl font-semibold" : "font-semibold"}>{m.quotes.priceOnRequest}</p>;
      return (
        <Price
          price={headlinePrice(product)}
          locale={market.locale}
          m={m}
          from={product.subscriptionOnly || new Set(product.variants.map((v) => v.price.amountMinor)).size > 1}
          large={block.large !== false}
        />
      );
    // The basket's notes (D558): how far the shopper's cart is from free shipping (per request), and what this product saves today.
    case "free_shipping":
      return (
        <Suspense fallback={null}>
          <FreeShippingNote store={store} market={market} m={m} />
        </Suspense>
      );
    case "you_saved":
      return product.priceOnRequest ? null : <ProductSavedNote price={headlinePrice(product)} market={market} m={m} />;
    case "campaigns":
      return <CampaignNotices notices={noticesFor(ctx.campaigns, product.id)} market={market} timeZone={store.timeZone} m={m} />;
    case "rating":
      return ctx.reviews ? <ProductRating facts={ctx.reviews} m={m} locale={market.locale} anchor={`reviews-${product.id}`} /> : null;
    case "reviews":
      return ctx.reviews ? (
        <ProductReviews
          facts={ctx.reviews}
          m={m}
          locale={market.locale}
          store={store.name}
          endpoint={`/api/reviews?store=${encodeURIComponent(store.slug)}&market=${encodeURIComponent(market.slug)}&product=${product.id}`}
          id={`reviews-${product.id}`}
          heading={block.showHeading === false ? null : block.heading || null}
        />
      ) : null;
    case "notice":
      // Sold only to businesses (B2B): a private shopper is told so, and can switch.
      if (product.audience !== "businesses") return null;
      return (
        <div className="for-private flex flex-col items-start gap-3 rounded-lg border border-border p-4">
          <p>{m.buyer.businessOnly}</p>
          <SwitchToBusiness storeId={store.id} label={m.buyer.switchToBusiness} />
        </div>
      );
    case "host":
      return product.hostName ? <p className="text-sm">{m.stay.hostedBy(product.hostName)}</p> : null;
    case "buy": {
      // Its combined listing (D566): the other products, chosen like an option, above whatever buys this one.
      const chooser = product.group ? <GroupChooser group={product.group} base={base} m={m} /> : null;
      const part = (() => {
      if (product.kind === "appointment") {
        // Booked for a time (D65): free times are read per request, like stock.
        return (
          <section aria-label={m.booking.chooseTime} className={forBusiness}>
            <Suspense fallback={<p className="text-sm text-muted">{m.booking.loading}</p>}>
              <MemberNotice store={store} m={m} />
              <AppointmentBooking store={store} product={product} market={market} m={m} redraw={ctx.redraw} />
            </Suspense>
          </section>
        );
      }
      if (product.kind === "stay" || product.kind === "rental") {
        // Booked for nights or days (D67): which are free is read per request, like stock.
        return (
          <section aria-label={m.stay.chooseDates} className={forBusiness}>
            <Suspense fallback={<p className="text-sm text-muted">{m.booking.loading}</p>}>
              <MemberNotice store={store} m={m} />
              <RangeBooking store={store} product={product} market={market} m={m} redraw={ctx.redraw} />
            </Suspense>
          </section>
        );
      }
      if (product.kind === "gift_card") {
        // A gift card (D300): its amounts are its variants, priced in this market; no stock, and a day it is sent on read for this request.
        return (
          <section aria-label={product.title} className={forBusiness}>
            <Suspense fallback={null}>
              <GiftCardPurchase store={store} product={product} market={market} m={m} redraw={ctx.redraw} />
            </Suspense>
          </section>
        );
      }
      // Price on request (D431): no price and no cart, only Request a quote, whatever the store's quote setting.
      if (product.priceOnRequest) {
        return (
          <section aria-label={product.title} className={forBusiness}>
            <Suspense fallback={null}>
              <QuoteBuy store={store} product={product} market={market} m={m} only />
            </Suspense>
          </section>
        );
      }
      // A product of one variant has nothing to choose: no Variants heading or box, only its stock, price and Add to cart, in a
      // region named for the product (named for its button, a screen reader would say "Add to cart" twice).
      if (product.variants.length === 1) {
        return (
          <section aria-label={product.title} className={forBusiness}>
            <Suspense fallback={<p className="text-sm text-muted">{m.checkingStock}</p>}>
              <MemberNotice store={store} m={m} />
              <VariantsWithStock store={store} product={product} market={market} m={m} optionsFrom={block.optionsFrom} quantity={block.quantity} quote={block.quote} buy={ctx.buy} redraw={ctx.redraw} />
            </Suspense>
          </section>
        );
      }
      return (
        <section aria-labelledby={headingId} className={forBusiness}>
          <h2 id={headingId} className="mb-2 font-medium">
            {m.variants}
          </h2>
          <Suspense fallback={<p className="text-sm text-muted">{m.checkingStock}</p>}>
            <MemberNotice store={store} m={m} />
            <VariantsWithStock store={store} product={product} market={market} m={m} optionsFrom={block.optionsFrom} quantity={block.quantity} quote={block.quote} buy={ctx.buy} redraw={ctx.redraw} />
          </Suspense>
        </section>
      );
      })();
      return chooser ? (
        <>
          {chooser}
          {part}
        </>
      ) : (
        part
      );
    }
    case "question": {
      // The product question (D431): a question to the store's inbox, or a request for a quote of this product.
      const kind = questionKindOf(block);
      const words = m.quotes;
      const title = block.showHeading === false ? null : block.heading || (kind === "quote" ? words.heading : words.question.heading);
      if (kind === "quote") {
        return (
          <Suspense fallback={null}>
            <QuoteQuestion block={block} store={store} product={product} market={market} m={m} heading={title} buy={ctx.buy} />
          </Suspense>
        );
      }
      const form = questionForm(block, { company: words.company, message: words.question.message, button: words.question.button, sent: words.question.sent });
      return (
        <section aria-labelledby={title ? headingId : undefined} aria-label={title ? undefined : words.question.heading} className="flex flex-col gap-3">
          {title && (
            <h2 id={headingId} className="font-medium">
              {title}
            </h2>
          )}
          {block.intro && <p className="text-sm text-muted">{block.intro}</p>}
          <ProductQuestion form={form} storeId={store.id} market={market.slug} productId={product.id} initialVariant={product.variants[0]?.id ?? null} lang={market.lang} />
        </section>
      );
    }
    case "description":
      if (!product.description && product.bundleItems.length === 0) return null;
      return (
        <>
          {/* What a bundle holds (D322), from the catalogue's cached read: above the description, in every layout that has one. */}
          {product.bundleItems.length > 0 && (
            <section aria-labelledby={`${block.id}-inside`} className="mb-4">
              <h2 id={`${block.id}-inside`} className="mb-2 font-medium">
                {m.bundleInside}
              </h2>
              <ul className="list-disc pl-5">
                {product.bundleItems.map((item, i) => (
                  <li key={`${i}-${item.title}`}>
                    {item.quantity} × {item.handle ? <Link href={`${base}/p/${item.handle}`} className="underline">{item.title}</Link> : item.title}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {product.description && (
            <section aria-labelledby={labelledBy}>
              {heading(m.description)}
              <p>{product.description}</p>
            </section>
          )}
        </>
      );
    case "withdrawal": {
      if (product.variants.some((v) => v.storeDelivers)) return <StoreDeliversWithdrawal product={product} m={m} lang={ctx.market.lang} />;
      const text = withdrawalText(product, m);
      return text ? <p className="text-sm">{text}</p> : null;
    }
    case "safety":
      if (!safetyShows(product)) return null;
      return (
        <section aria-labelledby={labelledBy} className="text-sm">
          {heading(m.safety)}
          {product.safetyInformation && <p className="mb-3">{product.safetyInformation}</p>}
          {product.passportId && (
            <p className="mb-3">
              <a href={`${siteUrl()}${passportPath(product.passportId)}`} className="underline underline-offset-2">
                {m.productPassport}
              </a>
            </p>
          )}
          <dl className="grid gap-3">
            {product.manufacturer && <Operator label={m.manufacturer} operator={product.manufacturer} />}
            {product.responsiblePerson && <Operator label={m.euResponsiblePerson} operator={product.responsiblePerson} />}
            {/* Producer responsibility (D342): the numbers the owner chose to show in this country, where the scheme asks for them. */}
            {product.producerNumbers.map((r) => (
              <div key={r.scheme}>
                <dt className="font-medium">
                  {m.producer.registrations}: {m.producer.schemes[r.scheme]}
                </dt>
                <dd>
                  {r.number} ({m.producer.registeredWith} {r.authority})
                </dd>
              </div>
            ))}
          </dl>
        </section>
      );
    case "related":
      return <Related block={block} ctx={ctx} />;
    case "fields": {
      // The store's own fields (D120): the same on every product, and no variant has any.
      if (block.source === "store") {
        return (
          <CustomFieldGroups
            groups={groupsToShow(product.storeFields, block.groupId)}
            display={block.display}
            showLabel={block.showLabel !== false}
            idPrefix={block.id}
            headingFor={(group) => groupHeading(block, group, Boolean(block.groupId))}
          />
        );
      }
      // The store's public custom fields (D118): the group chosen, else every group that applies, each under its name;
      // then the chosen variant's own (they follow the picker).
      const groups = groupsToShow(product.fields, block.groupId);
      return (
        <>
          <CustomFieldGroups
            groups={groups}
            display={block.display}
            showLabel={block.showLabel !== false}
            idPrefix={block.id}
            headingFor={(group) => groupHeading(block, group, Boolean(block.groupId))}
          />
          <VariantFieldsPart
            product={product}
            panel={(fields, id) => (
              <CustomFieldGroups
                groups={groupsToShow(fields, block.groupId)}
                display={block.display}
                showLabel={block.showLabel !== false}
                idPrefix={`${block.id}-${id}`}
                headingFor={(group) => groupHeading(block, group, Boolean(block.groupId))}
              />
            )}
            has={(fields) => groupsToShow(fields, block.groupId).length > 0}
          />
        </>
      );
    }
    case "field": {
      if (block.source === "store") {
        const own = fieldToShow(product.storeFields, block.fieldId);
        return own ? (
          <CustomFieldView field={own} display={block.display} showLabel={block.showLabel !== false} heading={fieldHeading(block)} id={headingId} />
        ) : null;
      }
      const field = fieldToShow(product.fields, block.fieldId);
      const own = field ? (
        <CustomFieldView field={field} display={block.display} showLabel={block.showLabel !== false} heading={fieldHeading(block)} id={headingId} />
      ) : null;
      return (
        <>
          {own}
          <VariantFieldsPart
            product={product}
            panel={(fields, id) => {
              const chosen = fieldToShow(fields, block.fieldId);
              return chosen ? (
                <CustomFieldView field={chosen} display={block.display} showLabel={block.showLabel !== false} heading={fieldHeading(block)} id={`${headingId}-${id}`} />
              ) : null;
            }}
            has={(fields) => fieldToShow(fields, block.fieldId) !== null}
          />
        </>
      );
    }
    case "loop": {
      // A repeater's rows of the product, each as a card, list line or column (D120).
      const config = productLoopConfig(block);
      return (
        <FieldLoopView
          rows={loopOf(product.fields, config)}
          layout={config.layout}
          columns={config.columns}
          linkWholeCard={config.linkWholeCard}
          heading={loopHeading(config)}
          id={headingId}
        />
      );
    }
  }
}

/**
 * The variants' own fields (D118, phase 2) for a component that shows fields:
 * each variant's drawn by the server, the chosen one shown in the browser.
 * Draws nothing when no variant has anything for the component.
 */
function VariantFieldsPart({
  product,
  panel,
  has,
}: {
  product: ProductDetail;
  panel: (fields: ProductDetail["fields"], variantId: string) => ReactNode;
  has: (fields: ProductDetail["fields"]) => boolean;
}) {
  const withFields = product.variants.filter((variant) => has(product.variantFields[variant.id] ?? []));
  if (withFields.length === 0) return null;
  return (
    <VariantFields
      productId={product.id}
      initial={(withFields.find((variant) => variant.id === product.variants[0].id) ?? product.variants[0]).id}
      panels={Object.fromEntries(withFields.map((variant) => [variant.id, panel(product.variantFields[variant.id], variant.id)]))}
    />
  );
}

/** The product's pictures, or its variants' own (D82) when it has none. */
function galleryImages(product: ProductDetail): ProductDetail["images"] {
  if (product.images.length > 0) return product.images;
  const pictures = product.variants.flatMap((variant) =>
    variant.image ? [{ ...variant.image, alt: "", kind: "image" as const, source: null, mediaUrl: null }] : [],
  );
  return pictures.filter((picture, i) => pictures.findIndex((p) => p.url === picture.url) === i);
}

/** Whether a part has anything to show for this product; one that has not is left out, space and all. */
export function productPartShows(
  block: ProductBlock,
  product: ProductDetail,
  campaigns?: Notices,
  features?: FeatureSource,
  reviews?: ReviewFacts | null,
): boolean {
  // A part of a store feature that is off draws nothing (D178).
  if (!partFeatureOn(block, features)) return false;
  switch (block.part) {
    case "campaigns":
      return noticesFor(campaigns, product.id).length > 0;
    case "rating":
    case "reviews":
      // Drawn only with a published review (D301): no empty stars, and never a word of one not published.
      return (reviews?.summary.count ?? 0) > 0;
    case "gallery":
      return galleryImages(product).length > 0;
    case "notice":
      return product.audience === "businesses";
    case "host":
      return Boolean(product.hostName);
    case "description":
      return Boolean(product.description) || product.bundleItems.length > 0;
    case "withdrawal":
      return withdrawalText(product, t("en")) !== null;
    case "safety":
      return safetyShows(product);
    case "fields":
      if (block.source === "store") return groupsToShow(product.storeFields, block.groupId).length > 0;
      return (
        groupsToShow(product.fields, block.groupId).length > 0 ||
        Object.values(product.variantFields).some((groups) => groupsToShow(groups, block.groupId).length > 0)
      );
    case "field":
      if (block.source === "store") return fieldToShow(product.storeFields, block.fieldId) !== null;
      return (
        fieldToShow(product.fields, block.fieldId) !== null ||
        Object.values(product.variantFields).some((groups) => fieldToShow(groups, block.fieldId) !== null)
      );
    case "loop":
      return loopShows(product.fields, productLoopConfig(block));
    case "you_saved":
      return !product.priceOnRequest && productSaving(headlinePrice(product)) > 0;
    case "question":
      // A request for a quote only of goods a draft can sell (D431); a question of anything.
      return questionKindOf(block) === "question" || quotable(product);
    default:
      return true;
  }
}

/** Whether a quote can be asked for the product (D431): goods sent by post and bought once, never a bundle, as a draft sells them (D173). */
const quotable = (product: ProductDetail): boolean =>
  product.kind === "goods" && product.bundleItems.length === 0 && !product.subscriptionOnly && product.plans.length === 0 && product.variants.some((v) => v.delivery === "physical");

/** The variants a quote can be asked of: those sent by post, named as the buy part names them. */
const quoteVariants = (product: ProductDetail, m: Messages) =>
  product.variants.filter((v) => v.delivery === "physical").map((v) => ({ id: v.id, label: optionLabel(m, v.options) || product.title }));

/**
 * Request a quote in the buy part (D431), read per request: a product priced on request's only way (`only`), or the store's offer to this
 * shopper beside or instead of Add to cart. The form starts with a signed-in customer's own details (D365).
 */
async function QuoteBuy({ store, product, market, m, only = false, primary = only }: { store: Store; product: ProductDetail; market: Market; m: Messages; only?: boolean; primary?: boolean }) {
  await connection();
  if (!quotable(product)) return only ? <p className="text-sm">{m.unavailable}</p> : null;
  const variants = quoteVariants(product, m);
  const prefill = await quotePrefill(store.id);
  return (
    <div className="flex flex-col gap-2">
      {only && <p className="text-sm text-muted">{m.quotes.intro}</p>}
      <QuoteRequest
        store={store.slug}
        market={market.slug}
        source={{ kind: "product", productId: product.id, variants, initial: variants[0].id }}
        prefill={prefill}
        labels={m.quotes}
        primary={primary}
      />
    </div>
  );
}

/** The question part set to a quote (D431): the form in place, with the part's own fields and words, where this shopper may ask. */
async function QuoteQuestion({ block, store, product, market, m, heading, buy }: { block: ProductBlock; store: Store; product: ProductDetail; market: Market; m: Messages; heading: string | null; buy?: BuyFacts }) {
  await connection();
  if (!quotable(product) || !(product.priceOnRequest || (await quotesOfferedHere(store, buy?.quoteMode)))) return null;
  const variants = quoteVariants(product, m);
  const prefill = await quotePrefill(store.id);
  return (
    <QuoteRequest
      store={store.slug}
      market={market.slug}
      source={{ kind: "product", productId: product.id, variants, initial: variants[0].id }}
      prefill={prefill}
      fields={quoteFieldsOf(block)}
      labels={m.quotes}
      display="inline"
      block={block.id}
      texts={{ heading, intro: block.intro, sent: block.successMessage, button: block.buttonLabel }}
    />
  );
}

/** A gift card's amounts and *Send it to someone* (D300), with the store's day for the earliest send, read per request. */
async function GiftCardPurchase({ store, product, market, m, redraw }: { store: Store; product: ProductDetail; market: Market; m: Messages; redraw?: boolean }) {
  await connection();
  return (
    <GiftCardBuy
      store={store.slug}
      market={market.slug}
      cartHref={marketPath(store.slug, market.slug, "/cart")}
      redraw={redraw}
      openCart={store.openCartOnAdd}
      amounts={product.variants.map((variant) => ({
        variantId: variant.id,
        label: formatMoney(variant.price.amountMinor, variant.price.currency, market.locale, market.priceStyle),
      }))}
      today={todayIn(new Date(), store.timeZone)}
      labels={browserText(market.lang).giftCard}
      cartLabels={{
        addToCart: m.addToCart,
        adding: m.adding,
        added: m.added,
        capped: m.capped,
        unavailable: m.unavailable,
        planConflict: m.planConflict,
        tryAgain: m.tryAgain,
        goToCart: m.goToCart,
      }}
    />
  );
}

/** Whether the product safety part has anything to say: safety words, an operator, or a producer registration number to show (D342). */
const safetyShows = (product: ProductDetail): boolean =>
  Boolean(product.safetyInformation || product.manufacturer || product.responsiblePerson || product.passportId) || product.producerNumbers.length > 0;

/** The line on the right of withdrawal: none for ordinary goods, which can be sent back. */
function withdrawalText(product: ProductDetail, m: Messages): string | null {
  if (product.kind === "gift_card") return m.giftCardLine.withdrawal;
  // A booked service keeps the right unless the owner marked it one the law exempts on a set date (D407).
  if (product.kind === "appointment" || product.kind === "stay" || product.kind === "rental") {
    if (product.withdrawalExclusion !== "dated_service") return m.serviceWithdrawal;
    return product.kind === "appointment" ? m.booking.noWithdrawal : m.stay.noWithdrawal(product.kind === "stay");
  }
  return product.variants.some((v) => v.delivery === "digital")
    ? m.digitalWithdrawal
    : product.withdrawalExclusion === "sealed_hygiene" || product.withdrawalExclusion === "sealed_media"
      ? m.sealedWithdrawal
      : product.withdrawalExclusion !== "none"
        ? m.noWithdrawal
        : null;
}

/** The same for what the store delivers itself (D1075), after the downloads' line when the product has both. */
async function StoreDeliversWithdrawal({ product, m, lang }: { product: ProductDetail; m: Messages; lang: string }) {
  const downloads = product.variants.some((v) => v.delivery === "digital" && !v.storeDelivers);
  const { storeDeliversWithdrawal } = await import("@/lib/digital-delivery-text");
  return <p className="text-sm">{storeDeliversWithdrawal(downloads ? m.digitalWithdrawal : null, lang)}</p>;
}

/** Products like this one (D79), as the store's product cards. */
async function Related({ block, ctx }: { block: ProductBlock; ctx: ProductPageContext }) {
  const { store, market, product, m } = ctx;
  const products = await relatedProducts(store.id, market, product.id, block.limit ?? 4);
  if (products.length === 0) return null;
  const headingId = `${block.id}-heading`;
  return (
    <section aria-labelledby={block.showHeading === false ? undefined : headingId} aria-label={block.showHeading === false ? m.related : undefined}>
      {block.showHeading !== false && (
        <h2 id={headingId} className="mb-4 text-xl font-heading">
          {block.heading || m.related}
        </h2>
      )}
      <ProductGrid
        products={products}
        market={market}
        m={m}
        store={store.slug}
        storeId={store.id}
        base={marketPath(store.slug, market.slug)}
        sizedColumns
        notices={ctx.campaigns}
      />
    </section>
  );
}

/** Stock is read for the request, once for a product's variants whichever parts ask: never cached across requests (bloat review step 0.22). */
const stockOnce = (storeId: string, ids: string[]) =>
  perRequest(`stock:${storeId}:${[...ids].sort().join(",")}`, () => getVariantStock(storeId, ids));

/** The page's structured data (JSON-LD), with stock, per request: drawn once, whatever the layout holds. */
export async function ProductJsonLdSection({ store, market, product, reviews }: Omit<ProductPageContext, "m">) {
  if (product.kind !== "goods") return <ProductJsonLd store={store} market={market} product={product} availability={new Map()} bookable reviews={reviews} />;
  await connection();
  const ids = product.variants.map((v) => v.id);
  const [availability, dates] = await Promise.all([stockOnce(store.id, ids), getBuyingDates(store.id, ids)]);
  // Outside the dates its showroom says it can be bought between (D1053) it is offered to no one, and a search engine is told so too.
  const held = !withinDates(dates.get(ids[0]));
  return <ProductJsonLd store={store} market={market} product={product} availability={held ? new Map() : availability} reviews={reviews} />;
}

/** The price beside the title: the cheapest, or the best subscriber's price when only subscriptions are sold. */
export function headlinePrice(product: ProductDetail) {
  const cheapest = product.variants[0].price;
  if (!product.subscriptionOnly) return cheapest;
  // Each variant at the best option it can be bought with (D911): monthly and yearly each at their own price.
  const lowest = lowestPlanPrice(
    product.variants.map((v) => ({ id: v.id, amountMinor: v.price.amountMinor, price: v.price })),
    product.plans,
  );
  if (!lowest) return cheapest;
  return { ...lowest.variant.price, amountMinor: lowest.amountMinor, referenceMinor: null };
}

function Operator({ label, operator }: { label: string; operator: EconomicOperator }) {
  return (
    <div>
      <dt className="font-medium">{label}</dt>
      <dd>{`${operator.name}, ${operator.postalAddress}, ${operator.electronicAddress}`}</dd>
    </div>
  );
}

/** An appointment's facts and free times (D65), read per request after the cached page shell. */
async function AppointmentBooking({
  store,
  product,
  market,
  m,
  redraw,
}: {
  store: Store;
  product: ProductDetail;
  market: Market;
  m: Messages;
  redraw?: boolean;
}) {
  await connection();
  const [offer, week, listed] = await Promise.all([
    getAppointmentOffer(store.id, product.id),
    appointmentSlots(store.id, product.id),
    // A signed-in buyer's price lists (D321), as the cart prices an appointment.
    getCustomer(store.id).then((customer) => listPricesFor(store.id, customer?.id ?? null, product.variants.map((v) => v.id), market.code)),
  ]);
  if (!featureOn(store, "appointments") || !offer || !week) return <p>{m.booking.notBookable}</p>;
  const facts = [
    m.booking.duration(offer.rules.durationMinutes),
    offer.staff.length === 1 && m.booking.withStaff(offer.staff[0].name),
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid gap-1 text-sm">
        <div className="flex gap-2">
          <dt className="sr-only">{m.booking.time}</dt>
          <dd>{facts.join(" · ")}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="sr-only">{m.booking.atVenue}</dt>
          <dd>
            {[
              offer.payment.mode === "deposit" && m.booking.payDeposit(offer.payment.depositPercent),
              offer.payment.mode === "venue" && m.booking.payVenue,
              m.booking.freeCancel(offer.cancelHours),
              offer.payment.mode === "deposit" && offer.noShowPercent > 0 && m.booking.noShowFee(offer.noShowPercent),
            ]
              .filter(Boolean)
              .join(" ")}
          </dd>
        </div>
        {offer.place && (
          <div className="flex gap-2">
            <dt className="font-medium">{m.booking.where}:</dt>
            <dd>{[offer.place.name, offer.place.address].filter(Boolean).join(", ")}</dd>
          </div>
        )}
      </dl>
      <AppointmentPicker
        store={store.slug}
        market={market.slug}
        cartHref={marketPath(store.slug, market.slug, "/cart")}
        redraw={redraw}
        productId={product.id}
        variants={product.variants.map((variant) => ({
          id: variant.id,
          label: optionLabel(m, variant.options) || product.title,
          price: (() => {
            const own = listed.get(variant.id);
            return own ? (
              <Price price={{ ...variant.price, amountMinor: shown(market, own.amountMinor), referenceMinor: null }} locale={market.locale} m={m} yours />
            ) : (
              <Price price={variant.price} locale={market.locale} m={m} />
            );
          })(),
          image: variant.image,
        }))}
        staff={offer.staff}
        initial={slotWeek(week, market.locale, store.timeZone)}
        openCart={store.openCartOnAdd}
        labels={pickerLabels(m)}
      />
    </div>
  );
}

/** A stay's or rental's facts and free dates (D67), read per request after the cached page shell. */
async function RangeBooking({
  store,
  product,
  market,
  m,
  redraw,
}: {
  store: Store;
  product: ProductDetail;
  market: Market;
  m: Messages;
  redraw?: boolean;
}) {
  await connection();
  // The calendar opens for the first variant: by the day, or (a rental, D69) by the half day or hour.
  const firstPeriod = product.kind === "rental" ? (product.variants[0]?.rentalPeriod ?? "day") : "day";
  const [offer, month, pricing] = await Promise.all([
    getRangeOffer(store.id, product.id),
    rangeDates(store.id, product.id, null, undefined, firstPeriod),
    getRangePricing(store.id, product.id, market.code, market),
  ]);
  if (!featureOn(store, "bookings") || !offer || !month) return <p>{m.booking.notBookable}</p>;
  const stay = offer.kind === "stay";
  const { rules } = offer;
  // The fee and the seasons' prices (D70), for the variant by the night or day (else the first).
  const { seasons, feeMinor } = pricing;
  const shown = product.variants.find((v) => v.rentalPeriod === "day") ?? product.variants[0];
  const amount = (minor: number) => (
    <VatAmount amountMinor={minor} currency={shown.price.currency} locale={market.locale} vat={shown.price.vat} labels={m} label={false} decimals={shown.price.decimals} />
  );
  const dayMonth = new Intl.DateTimeFormat(market.locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const weekdayName = new Intl.DateTimeFormat(market.locale, { weekday: "short", timeZone: "UTC" });
  // Any year's date will do for a day of the year: a leap year keeps 29 February.
  const yearDay = (day: string) => dayMonth.format(new Date(`2028-${day}T12:00:00Z`));
  const weekdays = (days: number[]) =>
    days.length === 7 ? null : days.map((d) => weekdayName.format(new Date(Date.UTC(2028, 0, 2 + d, 12)))).join(", ");
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid gap-1 text-sm">
        <div className="flex gap-2">
          <dt className="sr-only">{m.booking.time}</dt>
          <dd>
            {[
              m.stay.times(rules.checkInTime, rules.checkOutTime, stay),
              rules.minNights > 1 && m.stay.tooShort(rules.minNights, stay),
            ]
              .filter(Boolean)
              .join(" ")}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="sr-only">{m.booking.atVenue}</dt>
          <dd>
            {[
              offer.payment.mode === "deposit" && m.booking.payDeposit(offer.payment.depositPercent),
              offer.payment.mode === "venue" && m.booking.payVenue,
              m.stay.freeCancel(offer.cancelHours, stay),
            ]
              .filter(Boolean)
              .join(" ")}
          </dd>
        </div>
        {offer.place && (
          <div className="flex gap-2">
            <dt className="font-medium">{m.booking.where}:</dt>
            <dd>{[offer.place.name, offer.place.address].filter(Boolean).join(", ")}</dd>
          </div>
        )}
        {feeMinor > 0 && (
          <div className="flex gap-2">
            <dt>{stay ? m.stay.cleaningFee : m.stay.bookingFee}</dt>
            <dd>
              {amount(feeMinor)} {m.stay.perBooking(stay)}
            </dd>
          </div>
        )}
      </dl>
      {seasons.length > 0 && shown && (
        <section aria-labelledby="seasons-heading" className="text-sm">
          <h3 id="seasons-heading" className="mb-1 font-medium">
            {m.stay.seasonsHeading}
          </h3>
          <ul className="flex flex-col gap-1">
            {seasons.map((season, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-x-4">
                <span>
                  {seasonName(season, market.locale)}
                  <span className="text-muted">
                    {" "}
                    ({[season.fromDay && season.toDay ? `${yearDay(season.fromDay)}–${yearDay(season.toDay)}` : m.stay.allYear, weekdays(season.weekdays)]
                      .filter(Boolean)
                      .join(", ")}
                    )
                  </span>
                </span>
                <span className="tabular-nums">
                  {amount(seasonPrice(shown.price.amountMinor, season.percent, shown.price.currency))} {m.stay.perNight(stay)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <RangePicker
        store={store.slug}
        market={market.slug}
        cartHref={marketPath(store.slug, market.slug, "/cart")}
        redraw={redraw}
        productId={product.id}
        kind={offer.kind}
        variants={product.variants.map((variant) => ({
          id: variant.id,
          label: optionLabel(m, variant.options) || product.title,
          price: <Price price={variant.price} locale={market.locale} m={m} />,
          image: variant.image,
          period: variant.rentalPeriod,
          base: { amountMinor: variant.price.amountMinor, currency: variant.price.currency, vat: variant.price.vat, decimals: variant.price.decimals },
        }))}
        pricing={pricing}
        locale={market.locale}
        initial={rangeCalendar(month, market.locale)}
        checkInTime={rules.checkInTime}
        timeZone={offer.timeZone}
        minNights={rules.minNights}
        maxNights={rules.maxNights}
        openCart={store.openCartOnAdd}
        labels={rangePickerLabels(m, stay, rules.minNights, rules.maxNights)}
      />
    </div>
  );
}

/** Stock is read per request, so this renders after the cached page shell. */
/**
 * What the signed-in customer's group or company discount is (D108), said
 * where they choose: the price above is the list price, and the discount is
 * taken off in the cart. Read per request, inside the buy section's Suspense.
 */
async function MemberNotice({ store, m }: { store: Store; m: Messages }) {
  const customer = await getCustomer(store.id);
  const discount = await memberDiscountFor(db(), store.id, customer?.id ?? null);
  return discount ? <p className="mb-2 text-sm">{m.companyAccount.memberNotice(percentText(discount.percent))}</p> : null;
}

/** The sold-out variants a shopper may ask to hear about (D298), with a signed-in customer's address filled in. */
async function notifyOffer(store: Store, product: ProductDetail, availability: Awaited<ReturnType<typeof getVariantStock>>, m: Messages) {
  const variants = product.variants
    .filter((v) => v.delivery === "physical" && availability.get(v.id)?.stockPolicy !== "continue" && !canOffer(availability.get(v.id)))
    .map((v) => v.id);
  if (variants.length === 0) return undefined;
  const customer = await getCustomer(store.id);
  return { variants, email: customer?.email ?? "", labels: m.backInStock };
}

/** What the store's tags hear of a product's variants (D303 I1): only while the store has a tag; SKU else id, the price as shown. */
function shopTrack(store: Store, product: ProductDetail): ShopTrack | null {
  if (toolCategories(store.tracking).length === 0 || product.variants.length === 0) return null;
  return {
    name: product.title,
    currency: product.variants[0].price.currency,
    variants: Object.fromEntries(
      product.variants.map((v) => [v.id, { id: v.sku || v.id, price: majorAmount(v.price.amountMinor, v.price.currency) }]),
    ),
  };
}

async function VariantsWithStock({
  store,
  product,
  market,
  m,
  optionsFrom,
  quantity,
  quote,
  buy,
  redraw,
}: {
  store: Store;
  product: ProductDetail;
  market: Market;
  m: Messages;
  /** The page holds a basket note, which an add redraws (bloat review step 2.4). */
  redraw?: boolean;
  /** What the owner set about buying (step 2.13), from the page's cached read; absent in the admin's preview, where each is read as before. */
  buy?: BuyFacts;
  /** From this many variants each option is a list of its own (D320, the buy part's `optionsFrom`). */
  optionsFrom?: number;
  /** The buy part's own quantity chooser (D430, `ProductBlock.quantity`); absent follows the store's (`stores.quantity_picker`). */
  quantity?: QuantityPicker;
  /** Where the store offers this shopper a quote (D431): beside Add to cart, or instead of it (the buy part's `quote`). */
  quote?: ProductBlock["quote"];
}) {
  // Only sold as a subscription, and subscriptions are in the country's own currency (D109).
  if (product.needsNativeCurrency) {
    const own = inView(market, { currency: market.nativeCurrency });
    return (
      <p className="text-sm">
        {m.companyAccount.subscriptionCurrency(market.nativeCurrency)}{" "}
        <Link href={`${marketPath(store.slug, own.slug)}/p/${product.handle}`} className="underline">
          {m.companyAccount.showPricesIn(market.nativeCurrency)}
        </Link>
      </p>
    );
  }
  // Producer responsibility (D342): not sold in this country while a scheme it is under has no valid registration here, read for this
  // request (a registration lapses at the store's midnight), as the cart and checkout refuse it.
  await connection();
  // A store with no product under a scheme (the buy facts say so) asks nothing.
  if ((!buy || buy.hasSchemes) && (await blockedSchemes(store.id, product.id, market.code)).length > 0) {
    return <p className="text-sm">{m.producer.notSoldHere}</p>;
  }
  const ids = product.variants.map((v) => v.id);
  // The dates a showroom says its works can be bought between (D1053), read with the stock for this request: outside them the sentence
  // stands where everything that buys was, as the cart and checkout refuse the work; a product no showroom with dates lists has none.
  const dates = (await getBuyingDates(store.id, ids)).get(ids[0]);
  // A showroom's own words say them: loaded only for a product with dates (the storefront messages budget).
  const datesSaid = dates ? (await datesSentence(market.lang, market.locale, store.timeZone))(dates) : "";
  if (!withinDates(dates)) {
    // A work a showroom sells by auction (D1060) says what it stands at and takes a bid here: read, with bidding's words, only for a work
    // its dates hold with no date to say.
    const auction = maybeOnAuction(dates) ? await (await import("./auction-panel")).auctionPanel({ store, market, product }) : null;
    if (auction) return auction;
    // Or it is sold only together with others (D1078): the bundle that sells it, linked.
    const set = maybeOnAuction(dates) ? (await (await import("@/server/sold-together")).togetherSaid(store.id, market, [product.id])).get(product.id) : null;
    if (set) {
      return (
        <p className="text-sm" data-buying-dates="closed">
          <Link href={marketPath(store.slug, market.slug, `/p/${set.handle}`)} className="underline">
            {set.text}
          </Link>
        </p>
      );
    }
    return (
      <p className="text-sm" data-buying-dates="closed">
        {datesSaid}
      </p>
    );
  }
  // Request a quote (D431): where the store offers it to this shopper, beside Add to cart, or in its place (the buy part's choice).
  const quoteWay = quotable(product) ? quoteFor(product, await quotesOfferedHere(store, buy?.quoteMode), quote) : null;
  if (quoteWay === "instead") return <QuoteBuy store={store} product={product} market={market} m={m} primary />;
  // Stock, policy and the days a backorder states are read for this request, never cached (D172).
  // A signed-in buyer's price lists (D321) and the product's price breaks (D323): goods bought once only, never with purchase options, as the
  // cart prices them (`LIST_PRICED`).
  const buyer = product.plans.length === 0 ? getCustomer(store.id).then((customer) => customer?.id ?? null) : null;
  // Express checkout and Klarna's line (D373): goods (a bundle reads as goods here) sent by post, bought once; whether this shopper is offered them
  // is read per request.
  const expressKind = product.kind === "goods" && product.plans.length === 0 && !product.subscriptionOnly;
  const [availability, notifyOn, listed, breaks, listRules, express, klarna] = await Promise.all([
    stockOnce(store.id, ids),
    buy ? buy.backInStock : backInStockOn(store.id),
    buyer ? buyer.then((id) => listPricesFor(store.id, id, ids, market.code)) : new Map<string, { amountMinor: number; listId: string }>(),
    buyer && (!buy || buy.hasBreaks) ? buyer.then((id) => priceBreaksFor(store.id, id, ids, market.code)) : new Map<string, BreakStep[]>(),
    // A buyer's price lists may give a variant a rule of their own (D323 E3); the page's cached rule is the variant's.
    buyer ? buyer.then((id) => buyerRulesFor(store.id, id, ids)) : new Map<string, QuantityRule>(),
    expressKind ? expressAreaFor(store, market, m, buy) : null,
    expressKind ? klarnaMessaging(store, market, buy) : null,
  ]);
  const ruleOfVariant = (variant: ProductDetail["variants"][number]) => listRules.get(variant.id) ?? variant.rule;
  // The price a variant is offered at: the buyer's list price where a list gives one (in the market's view, never a reduction), else the shop's.
  const offered = (variant: ProductDetail["variants"][number]) => {
    const own = listed.get(variant.id);
    return own ? { price: { ...variant.price, amountMinor: shown(market, own.amountMinor), referenceMinor: null }, yours: true } : { price: variant.price, yours: false };
  };
  // Units in stock, or a variant that keeps selling at zero with its days stated (a backorder is bought, never "sold out").
  const available = (variant: ProductDetail["variants"][number]) => variant.delivery === "digital" || canOffer(availability.get(variant.id));
  // A variant that keeps selling is capped by the line maximum, not by what is in stock, so the message must not say it is.
  const cappedNote = (variant: ProductDetail["variants"][number]) =>
    availability.get(variant.id)?.stockPolicy === "continue" ? m.backorder.capped(lineMax(ruleOfVariant(variant))) : undefined;
  // How many to buy (D430): the buy part's chooser, else the store's, for each variant whose rule leaves a choice; none for other kinds.
  const chooser = (variant: ProductDetail["variants"][number]) => pickerFor(store.quantityPicker, quantity, product.kind, ruleOfVariant(variant));
  const counted = product.variants.map(chooser).find((picker) => picker !== null) ?? null;
  const quantityOffer = counted
    ? { buttons: counted === "buttons", labels: { quantity: m.quantity, less: m.quantityLess, more: m.quantityMore } }
    : undefined;
  const ruleIfCounted = (variant: ProductDetail["variants"][number]) => (chooser(variant) ? { rule: ruleOfVariant(variant) } : {});

  const plans = product.plans.map((plan) => ({
    id: plan.id,
    variantId: plan.variantId,
    discountPercent: plan.discountPercent,
    label: m.planEvery(plan.interval, plan.intervalCount),
    note: [
      plan.discountPercent > 0 && m.planSave(plan.discountPercent),
      plan.trialDays > 0 && m.planTrial(plan.trialDays),
      plan.signupFeeMinor > 0 && m.planSignupFee(formatMoney(plan.signupFeeMinor, market.currency, market.locale, market.priceStyle)),
      plan.minCycles > 0 && m.planMinCycles(plan.minCycles),
    ]
      .filter(Boolean)
      .join(" · "),
  }));

  // Straight to payment (D915): what pressing Buy now agrees to, in the cart's own words (`checkoutConsents()`), for each variant (a download's
  // withdrawal) and each purchase option it can be bought with (a renewal at its price); the server checks them against the basket (`startDirect()`).
  const money = (minor: number) => formatMoney(minor, market.currency, market.locale, market.priceStyle);
  // Its words are loaded only for a product that skips the cart (the storefront messages budget).
  const directWords = product.skipsCart ? (await import("@/lib/direct-buy-words")).directBuyWords(market.lang) : null;
  const ownConsent = directWords && product.variants.some((v) => v.storeDelivers) ? (await import("@/lib/digital-delivery-text")).storeDeliversConsent(market.lang) : null;
  const direct = directWords
    ? {
        lead: directWords.lead,
        byVariant: Object.fromEntries(
          product.kind === "gift_card" ? [] : product.variants.filter((v) => v.delivery === "digital").map((v) => [v.id, [v.storeDelivers && ownConsent ? ownConsent : m.digitalConsent]]),
        ),
        // A subscription sent by post adds shipping to each renewal, which the cart says: its terms are asked there.
        byPlan: Object.fromEntries(
          product.variants.filter((v) => v.delivery !== "physical").flatMap((v) =>
            product.plans
              .filter((plan) => plan.variantId === null || plan.variantId === v.id)
              .flatMap((plan) => {
                const renewal = planPrice(offered(v).price.amountMinor, plan.discountPercent);
                const said = checkoutConsents(m, { digital: false, service: false, plan, renewal }, money).subscription;
                return said ? [[`${v.id}:${plan.id}`, said] as const] : [];
              }),
          ),
        ),
      }
    : undefined;

  // One price drawn per distinct price (D320): a product of 2,048 variants in a few prices sends a few, each variant naming its own by place.
  const priced = (() => {
    const places = new Map<string, number>();
    const prices: { price: ReactNode; amount: ReactNode }[] = [];
    // Each price's amount as shown, for Klarna's line under it (D373).
    const amounts: number[] = [];
    const index = ({ price, yours }: ReturnType<typeof offered>) => {
      const key = JSON.stringify([price, yours]);
      const known = places.get(key);
      if (known !== undefined) return known;
      places.set(key, prices.length);
      amounts.push(price.amountMinor);
      prices.push({
        price: (
          <PlanPrice
            amountMinor={price.amountMinor}
            currency={price.currency}
            locale={market.locale}
            vat={price.vat}
            labels={{ vatIncluded: m.vatIncluded, vatExcluded: m.vatExcluded, freeGift: price.free === false ? undefined : m.freeGift }}
            measure={price.measure}
            unitLabels={unitLabelsOf(m)}
            decimals={price.decimals}
            words={price.words}
          >
            <Price price={price} locale={market.locale} m={m} yours={yours} />
          </PlanPrice>
        ),
        amount: (
          <PlanAmount
            amountMinor={price.amountMinor}
            currency={price.currency}
            locale={market.locale}
            vat={price.vat}
            labels={{ vatIncluded: m.vatIncluded, vatExcluded: m.vatExcluded, freeGift: price.free === false ? undefined : m.freeGift }}
            decimals={price.decimals}
          />
        ),
      });
      return prices.length - 1;
    };
    return { index, prices, amounts };
  })();

  // One table of price breaks drawn per distinct table (D323), each variant naming its own by place, as its price.
  const breakTables = (() => {
    const places = new Map<string, number>();
    const tables: ReactNode[] = [];
    const index = (variant: ProductDetail["variants"][number]): number | undefined => {
      const steps = breaks.get(variant.id);
      if (!steps) return undefined;
      const shownSteps = steps.map((step) => ({ from: step.from, amountMinor: shown(market, step.amountMinor) }));
      const key = JSON.stringify([shownSteps, variant.price.vat]);
      const known = places.get(key);
      if (known !== undefined) return known;
      places.set(key, tables.length);
      tables.push(<PriceBreakTable steps={shownSteps} price={variant.price} locale={market.locale} m={m} />);
      return tables.length - 1;
    };
    return { index, tables };
  })();

  return (
    // The variant chosen holds the purchase options, which follow it (D911: an option can be for one variant).
    <VariantChoice
      initial={(product.variants.find(available) ?? product.variants[0]).id}
      productId={product.id}
      pictures={Object.fromEntries(product.variants.map((variant) => [variant.id, variant.image]))}
      track={shopTrack(store, product)}
    >
      <PurchaseOptions
        plans={plans}
        subscriptionOnly={product.subscriptionOnly}
        labels={{ legend: m.purchaseOptions, oneTime: m.oneTimePurchase }}
      >
        <VariantPurchase
          store={store.slug}
          market={market.slug}
          cartHref={marketPath(store.slug, market.slug, "/cart")}
          redraw={redraw}
          openCart={store.openCartOnAdd}
          optionsFrom={optionsFrom}
          variants={product.variants.map((variant) => {
            const digital = variant.delivery === "digital";
            return {
              id: variant.id,
              // A product's only variant is named by its options alone: without any, it is the product, whose title the page shows.
              label: optionLabel(m, variant.options) || (product.variants.length > 1 ? product.title : ""),
              options: variant.options,
              image: variant.image ? { url: variant.image.thumbnailUrl, alt: "" } : null,
              // How many at a time (D323): said after the stock, as Add to cart puts in the minimum and then whole steps.
              note: [digital ? m.instantDownload : stockNote(availability.get(variant.id), m, market.locale), ruleWords(ruleOfVariant(variant), m.quantityRule)].filter(Boolean).join(" · "),
              available: available(variant),
              capped: cappedNote(variant),
              priceIndex: priced.index(offered(variant)),
              breakIndex: breakTables.index(variant),
              ...ruleIfCounted(variant),
            };
          })}
          quantity={quantityOffer}
          prices={priced.prices}
          breakTables={breakTables.tables}
          express={
            express
              ? { ...express, variants: product.variants.filter((v) => v.delivery === "physical").map((v) => v.id) }
              : undefined
          }
          klarna={klarna ? { ...klarna, currency: market.currency, country: market.code, locale: stripeLocale(market.lang), amounts: priced.amounts } : undefined}
          direct={direct}
          labels={{
            addToCart: directWords ? directWords.buyNow : m.addToCart,
            adding: m.adding,
            added: m.added,
            capped: m.capped,
            unavailable: m.unavailable,
            planConflict: m.planConflict,
            tryAgain: m.tryAgain,
            goToCart: m.goToCart,
            chooseVariant: m.chooseVariantLabel,
            variantUnavailable: m.variantUnavailable,
          }}
          // Back in stock (D298, 6.4): a sold-out physical variant that does not keep selling, while the store has it on.
          notify={notifyOn ? await notifyOffer(store, product, availability, m) : undefined}
          // Weekly deliveries (D102): the store's own goods to ship, bought once, can go on a list.
          delivery={
            store.deliveriesOn && product.kind === "goods" && !product.subscriptionOnly
              ? {
                  variants: product.variants.filter((v) => v.delivery === "physical").map((v) => v.id),
                  listHref: marketPath(store.slug, market.slug, "/deliveries"),
                  labels: {
                    add: m.deliveries.addToList,
                    adding: m.adding,
                    added: m.deliveries.addedToList,
                    seeList: m.deliveries.seeList,
                    needsList: m.deliveries.needsList,
                    needsSignIn: m.deliveries.needsSignIn,
                    notListable: m.deliveries.notListable,
                    full: m.deliveries.listFull,
                    tryAgain: m.tryAgain,
                  },
                }
              : undefined
          }
        />
      {/* Request a quote beside Add to cart (D431): it follows the variant chosen above. */}
      {quoteWay === "beside" && <QuoteBuy store={store} product={product} market={market} m={m} />}
      <ProductBar
        store={store.slug}
        market={market.slug}
        cartHref={marketPath(store.slug, market.slug, "/cart")}
        redraw={redraw}
        currency={market.currency}
        locale={market.locale}
        vat={product.variants[0].price.vat}
        storeAudience={store.audience}
        openCart={store.openCartOnAdd}
        choosesOnPage={product.variants.length >= (optionsFrom ?? OPTIONS_FROM) && Object.keys(product.variants[0].options).length > 0}
        decimals={product.variants[0].price.decimals}
        words={product.variants[0].price.words}
        quantity={quantityOffer}
        variants={product.variants.map((variant) => ({
          id: variant.id,
          label: optionLabel(m, variant.options) || product.title,
          amountMinor: offered(variant).price.amountMinor,
          available: available(variant),
          capped: cappedNote(variant),
          image: variant.image ? { url: variant.image.thumbnailUrl, alt: "" } : null,
          ...ruleIfCounted(variant),
        }))}
        labels={{
          addToCart: m.addToCart,
          adding: m.adding,
          added: m.added,
          capped: m.capped,
          unavailable: m.unavailable,
          planConflict: m.planConflict,
          tryAgain: m.tryAgain,
          goToCart: m.goToCart,
          chooseVariant: m.chooseVariantLabel,
          soldOut: m.soldOut,
          goCart: m.goCart,
          // A price of nothing says Free where the product's setting says so (D913).
          free: product.variants[0]?.price.free === false ? undefined : m.freeGift,
        }}
      />
      {/* The last moment its showroom says it can be bought (D1053). */}
      {datesSaid && (
        <p className="text-sm text-muted" data-buying-dates="open">
          {datesSaid}
        </p>
      )}
      </PurchaseOptions>
    </VariantChoice>
  );
}


/** Stock is part of the offer, so this renders with the stock, per request. */
export async function ProductJsonLd({
  store,
  market,
  product,
  availability,
  bookable = false,
  reviews = null,
}: {
  store: Store;
  market: Market;
  product: ProductDetail;
  /** What each variant can be bought as (`getVariantStock()`, D172): in stock, on backorder or sold out. */
  availability: Map<string, VariantStock>;
  /** An appointment with times to book (D65): offered as in stock. */
  bookable?: boolean;
  /** The product's published reviews (D301): its rating and newest reviews, only when there is one. */
  reviews?: ReviewFacts | null;
}) {
  const origin = storeSiteUrl(store.slug);
  const m = t(market.lang);
  const labels = m.options as Record<string, string>;
  // A store that sends nothing (D1025) states no shipping price.
  const shipping = featureOn(store, "shipping") ? await getShippingFacts(store.id, market) : null;
  return (
    <JsonLdScript
      data={productJsonLd({
        product: {
          ...product,
          description: product.seoDescription || product.description,
          properties: structuredProperties(product.fields),
          // Option names and values as shoppers read them ("Farge: Hvit").
          variants: product.variants.map((variant) => ({
            ...variant,
            // Sold only by subscription: the subscriber's price is the price.
            price: product.subscriptionOnly
              ? { ...variant.price, amountMinor: headlinePrice({ ...product, variants: [variant] }).amountMinor }
              : variant.price,
            options: Object.fromEntries(
              Object.entries(variant.options).map(([name, value]) => [labels[name] ?? name, labels[value] ?? value]),
            ),
          })),
        },
        url: marketUrl(store.slug, market.slug, `/p/${product.handle}`),
        origin,
        store: storeFacts(store),
        market,
        marketHome: marketUrl(store.slug, market.slug),
        category: product.category ? { name: product.category.name, url: marketUrl(store.slug, market.slug, `/category/${product.category.slug}`) } : null,
        // A variant that keeps selling at zero is `BackOrder`, never `InStock` (D172); a download or a booking is always in stock.
        availability: (variantId) => {
          const stock = availability.get(variantId);
          // Before its release date a variant is `PreOrder` (D396), whatever is on the shelf.
          if (!bookable && stock?.preorderUntil) return "preorder";
          return bookable || (stock && stock.inStock > 0) ? "in_stock" : stock && canOffer(stock) ? "backorder" : "out_of_stock";
        },
        shipping,
        // Only published reviews of this product (D301), and only when there is one.
        reviews:
          reviews && reviews.summary.count > 0 && reviews.summary.average !== null
            ? { average: reviews.summary.average, count: reviews.summary.count, latest: reviews.latest.slice(0, 5) }
            : null,
      })}
    />
  );
}

/**
 * A product in a layout (D79): the layout's rows in the market's language,
 * with the product's parts where its product components are and the
 * layout's other components around them. The product's title is the page's
 * title. Used by the product's page and by a layout's preview.
 */
export function ProductLayoutView({ layout, ctx, inAdmin = false }: { layout: PageContent; ctx: ProductPageContext; inAdmin?: boolean }) {
  const { store, market, product } = ctx;
  // Blocks bound to a custom field of the product show its value (D118); the product's fields are read with it, so this costs nothing more.
  const content = bindPage(localizePage(layout, market.locale), product.fields, product.storeFields);
  // A layout with the free-shipping note is drawn again when the shopper adds; any other add answers the count (bloat review step 2.4).
  const partCtx = { ...ctx, redraw: drawsCartNote(pageBlocks(content)) };
  return (
    <PageArticle
      content={{ ...content, title: product.title }}
      place={{ pageId: null, owner: store.id, market: market.slug, product: product.id, theme: themeLayersOf(store.theme.settings) }}
      inAdmin={inAdmin}
      renderBlock={(block) =>
        block.type === "product" && productPartShows(block, product, ctx.campaigns, store, ctx.reviews) ? <ProductPartView block={block} ctx={partCtx} /> : null
      }
    />
  );
}

/**
 * A combined listing's chooser on a product's page (D566): the shared option's name and the value of this product, then each product of the
 * listing as a link (a dot of its colour, or its value), this one marked as the page. Each is its own page, price, stock and reviews.
 */
function GroupChooser({ group, base, m }: { group: NonNullable<ProductDetail["group"]>; base: string; m: Messages }) {
  const current = group.items.find((item) => item.current);
  return (
    <nav aria-label={m.group.choose(group.option)} className="mb-6 flex flex-col gap-2" data-group-chooser>
      <p className="text-sm">
        <span className="font-medium">{group.option}:</span> {current?.value}
      </p>
      <ul className="flex flex-wrap gap-2">
        {group.items.map((item) => (
          <li key={item.handle}>
            <Link
              href={`${base}/p/${item.handle}`}
              aria-current={item.current ? "page" : undefined}
              aria-label={item.swatch ? item.value : undefined}
              title={item.value}
              className={
                item.swatch
                  ? `block size-9 rounded-full border-2 ${item.current ? "border-foreground" : "border-border"} focus-visible:outline-2`
                  : `block min-h-9 rounded-full border px-4 leading-8 ${item.current ? "border-foreground font-medium" : "border-border"} focus-visible:outline-2`
              }
              style={item.swatch ? { backgroundColor: item.swatch, boxShadow: "inset 0 0 0 2px var(--background)" } : undefined}
            >
              {item.swatch ? null : item.value}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
