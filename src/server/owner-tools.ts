import "server-only";

import type {
  publishSocialPostTool as PublishSocialPostTool,
  socialPlanTool as SocialPlanTool,
  socialReportTool as SocialReportTool,
  writeSocialPostsTool as WriteSocialPostsTool,
} from "./social-tools";

import type { shopifyMoveTool as ShopifyMoveTool } from "./shopify-move-tool";
import type { addExpenseTool as AddExpenseTool, expensesOverviewTool as ExpensesOverviewTool, listExpensesTool as ListExpensesTool } from "./expense-tools";
import type { listRivalsTool as ListRivalsTool, marketCheckTool as MarketCheckTool, readRivalOfferTool as ReadRivalOfferTool } from "./market-check-tool";
import type {
  courseQuizTool as CourseQuizTool,
  courseSlidesTool as CourseSlidesTool,
  coursesOverviewTool as CoursesOverviewTool,
  narrateCourseTool as NarrateCourseTool,
  presentCourseTool as PresentCourseTool,
  publishCourseTool as PublishCourseTool,
  writeCourseTool as WriteCourseTool,
  writeLessonTool as WriteLessonTool,
} from "./course-tools";
import { sql } from "drizzle-orm";

import { db } from "@/db/client";
import { USAGE_METRICS } from "@/lib/usage-labels";
import { formatLimit, formatUsage } from "@/lib/usage-format";
import { summarizeUsage } from "@/lib/ai-usage";
import { formatMoney } from "@/lib/money";
import { FULFILMENT_STATE_LABELS } from "@/lib/fulfilment";
import { PICK_LIST_MAX } from "@/lib/fulfilment-limits";
import { ORDER_EDIT_REASON_LABELS, ORDER_EDIT_STATUS_LABELS, type OrderEditReason } from "@/lib/order-edit-status";
import { PICK_SKIP_WORDS, PICK_WARNING_WORDS } from "@/lib/pick-list";
import { OWNER_TOOLS_BY_NAME, readToolInput, type OwnerToolInput, type OwnerToolName } from "@/lib/owner-tools";
import { toolFeatureRefusal, toolOffered } from "@/lib/owner-tool-features";
import { mayUseTool, toolRefusal } from "@/lib/owner-tool-permissions";
import type { PermissionHolder } from "@/lib/permissions";
import { marketPath, storeHref } from "@/lib/paths";
import { parsePrice } from "@/lib/product-input";
import { categoryPath, isCategory, namedAttributes, type StandardAttributes } from "@/lib/product-taxonomy";

import { storeUsageLines } from "./usage";
import { audit, passMembership, type Account } from "./auth";
import { saveWorkflow } from "./workflows";
import { listPriceListsTool } from "./price-lists";
import { taxonomy, taxonomyWords } from "./product-taxonomy";
import {
  changeFlowTool,
  countSegmentTool,
  createFlowTool,
  draftBroadcastTool,
  draftTextMessageTool,
  issueGiftCardTool,
  listAutomationsTool,
  listBroadcastsTool,
  listCartRemindersTool,
  listFlowsTool,
  listSegmentsTool,
  listTextMessagesTool,
  preflightIssueGiftCard,
  preflightSendBroadcast,
  preflightSendTextMessage,
  preflightWriteAutomation,
  preflightWriteCartReminder,
  saveSegmentTool,
  sendBroadcastTool,
  sendTextMessageTool,
  startFlowTool,
  switchAutomationTool,
  tagCustomerTool,
  writeAutomationTool,
  writeCartReminderTool,
} from "./marketing-tools";
import { OwnerToolError } from "./owner-tool-error";
import {
  applyWinnerTool,
  draftExperimentTool,
  explainResultsTool,
  listExperimentsTool,
  preflightExperimentTool,
  startExperimentTool,
  stopExperimentTool,
  suggestExperimentsTool,
} from "./experiment-tools";
import { cancelBooking, listBookings } from "./bookings";
import { preflightTellCustomer, tellCustomerTool } from "./order-updates";
import { carryOutAddressChangeTool, closeCancelRequests, preflightCarryOutAddressChange } from "./support-requests";
import { orderPrivacy } from "./privacy-pages";
import { explainPrivacyRequestTool, listPrivacyRequestsTool } from "./privacy-tools";
import { approveReturnTool, declineReturnTool, explainReturnTool, listReturnsTool, preflightReturnTool } from "./return-tools";
import { findCustomer, getCustomerDetail, listCustomers } from "./customer-admin";
import { listEmails } from "./email";
import { findClaims } from "@/lib/claims";
import { fieldShows, groupApplies, isEmptyValue, isStaffEntity, isTranslatable, readField, valuesFor, type Facts } from "@/lib/custom-fields";
import {
  buildFieldGroup,
  describeLocation,
  entityWords,
  fieldValueText,
  groupTexts,
  prepareValues,
  termIdsInRules,
  wordsIn,
  type ToolFieldEntity,
} from "@/lib/field-tools";
import { t } from "@/lib/i18n";

import { activeFieldGroups, fieldsTag, getFieldData, listFieldGroups, pageFacts, productFacts, saveFieldData, saveFieldGroup, storeRuleFacts } from "./custom-fields";
import { listIntegrations, postToSlack } from "./integrations";
import { ownedStores, usageRows } from "./ai-usage";
import { analyticsAlertsTool, analyticsOverviewTool, explainChangeTool, speedReportTool } from "./analytics-tools";
import { pageBehaviourTool, versionBehaviourTool } from "./heat-tools";
import { profitOverviewTool } from "./profit-tools";
import { reportCatalogueTool, runReportTool, saveReportTool } from "./report-tools";
import { issueWorkInvoiceTool, listWorkAssignmentsTool, listWorkClientsTool, logTimeTool, preflightIssueWorkInvoice, workOverviewTool } from "./work-tools";
import { changeOrderTool, preflightChangeOrder, previewOrderChangeTool } from "./order-change-tools";
import { preflightProcessExchange, preflightProposeExchange, previewExchangeTool, processExchangeTool, proposeExchangeTool } from "./exchange-tools";
import { preflightSendReplacement, sendReplacementTool } from "./replacement-tools";
import { billingOverviewTool, changePlanTool, endPlanTool, preflightChangePlan, preflightEndPlan } from "./billing-tools";
import { changeStaffRoleTool, inviteStaffTool, listStaffTool, preflightChangeStaffRole, preflightInviteStaff, preflightRemoveStaff, removeStaffTool } from "./staff-tools";
import {
  addSupportNoteTool,
  endSupportConversationTool,
  getSupportConversationTool,
  listSupportConversationsTool,
  preflightReplyToSupport,
  replyToSupportTool,
  supportOverviewTool,
} from "./support-manager-tools";
import { giftCardOverview } from "./gift-cards-admin";
import { reviewsOverview } from "./review-import";
import { NOT_EDIT_REFUND } from "./analytics-sql";
import { ordersToSend, pickListData } from "./pick-list";
import { textList } from "./sql-arrays";
import { explainImportProblemsTool, listDataJobsTool } from "./data-job-tools";
import {
  buyDomainTool,
  changeDnsTool,
  checkDomainTool,
  dnsGateNeeded,
  listDnsRecordsTool,
  listDomainsTool,
  preflightDnsTool,
  preflightMoveTool,
  planDomainMoveTool,
  switchNameserversTool,
  startDnsMoveHereTool,
  connectDomainTool,
  preflightDomainTool,
  renewDomainTool,
  searchDomainsTool,
  setDomainRenewalTool,
  setUpEmailTool,
  undoDnsChangeTool,
  verifyDomainForTool,
} from "./domain-tools";
import { DNS_RECORD_TOOLS } from "@/lib/domain-tools";
import { addRedirectTool, preflightRedirectTool, redirectOverviewTool } from "./redirect-tools";
import { marketPriceRulesTool, preflightPriceRuleTool, setMarketPriceRuleTool } from "./market-price-tools";
import { preflightProducerTool, producerRegistrationsTool, saveProducerRegistrationTool } from "./producer-tools";
import { declineQuoteTool, preflightDeclineQuote, preflightPriceDisplay, priceDisplayTool, setDraftPricesTool, setPriceDisplayTool, setQuoteRequestsTool } from "./quote-tools";
import { draftContractTool, listContractsTool, preflightRemindSigner, remindContractSignerTool } from "./contract-tools";
import { changeFormTool, formResponsesTool, listFormsTool, makeFormTool, placeFormTool } from "./form-tools";
import { crmTodayTool, customerTimelineTool, getDealTool, listDealsTool, listLeadsTool, logActivityTool, makeDealFromLeadTool, moveDealTool } from "./crm-tools";
import { addTaskTool, projectsOverviewTool, tickTaskTool } from "./projects-tools";
import { blogCommentsTool, listBlogsTool, moderateBlogCommentTool, preflightModerateTool, preflightScheduleTool, scheduleArticleTool } from "./blog-tools";
import { listScheduledChangesTool, preflightSiteScheduleTool, scheduleSiteChangeTool } from "./schedule-tools";
import { checkoutQuestionsTool, preflightCheckoutQuestion, saveCheckoutQuestionTool } from "./checkout-question-tools";
import { customsDutiesTool } from "./customs-tools";
import { deleteSearchMerchandisingTool, preflightSearchTool, saveSearchRuleTool, saveSearchSynonymTool, searchMerchandisingTool } from "./search-tools";
import {
  getEntryTool,
  listContentTypesTool,
  listEntriesTool,
  preflightContentTool,
  publishEntryTool,
  saveContentTypeTool,
  saveEntryTool,
  unpublishEntryTool,
} from "./content-tools";
import { ossReturnDataTool, vatReportTool } from "./tax-report-tools";
import { customerInsights, productPerformance, restockSuggestions, salesFunnel, salesTrend } from "./owner-insights";
import { checkupFindings } from "./store-checkup";
import { listTargetsTool, setTargetTool } from "./target-tools";
import {
  openStoreTool,
  preflightSetupTool,
  saveShippingMethodTool,
  setCountriesTool,
  setCurrenciesTool,
  setFlatShippingTool,
  setLanguagesTool,
  setStoreDetailsTool,
  setupGateNeeded,
  setupProgressTool,
} from "./setup-tools";
import { addThemeTool, listThemesTool, makeThemeLiveTool, preflightDesignTool, tryThemeTool } from "./design-tools";
import { designLookTool, getBrandTool, makeBrandMarksTool, setBrandTool } from "./brand-tools";
import { compareOptionsTool, listResearchNotesTool, readWebPageTool, saveResearchNoteTool, searchWebTool } from "./research-tools";
import { getPageLookTool, lookAtPageTool, lookAtStoreTool } from "./page-looks";
import { legalStatusTool } from "./legal-writer";
import { deliveryRounds } from "./standing-orders";
import { listSubscriptions } from "./subscriptions";
import { mostWishedProducts, wishlistFigures } from "./wishlist-admin";
import { BONUS_DEFAULTS, type BonusSettings } from "@/lib/bonus";
import { bonusSettingsInput } from "@/lib/bonus-schema";
import { bpsToPercentText, moneyIn, overviewRows, percentTextToBps, readAdjustment, rulesSummary } from "@/lib/bonus-admin";
import { BONUS_ACCOUNTING_NOTE, BONUS_ADJUST, BONUS_EXPLANATION, BONUS_OVERVIEW, BONUS_RULES } from "@/lib/bonus-admin-english";
import { mainCurrency } from "@/lib/markets";
import { adjustBonus, bonusOverview, customerBonus, getBonusSettings, saveBonusSettings } from "./bonus";
import { AFFILIATE_DEFAULTS, type AffiliateSettings } from "@/lib/affiliates";
import { affiliateSettingsInput } from "@/lib/affiliates-schema";
import { attributionStatus, example as affiliateExample, overviewRows as affiliateOverviewRows, rulesSummary as affiliateRulesSummary } from "@/lib/affiliate-admin";
import { AFFILIATE_EXPLANATION, AFFILIATE_NEEDS_BONUS, AFFILIATE_OVERVIEW, AFFILIATE_RULES } from "@/lib/affiliate-admin-english";
import { listAdBudgetsTool, preflightSetAdBudget, setAdBudgetTool, copyAdTool, preflightCopyAd } from "./ad-budget-tools";
import { cancelPurchaseTool, listPurchasesTool, preflightRequestPurchase, requestPurchaseTool, walletStatusTool } from "./purchase-tools";
import { affiliateOverview, affiliateTag, customerAffiliate, getAffiliateSettings, saveAffiliateSettings, setAffiliateBlocked } from "./affiliates";
import { cookiesTag } from "./site-cookies";
import { catalogTag } from "./catalog";
import { contentCounts, productsNeedingMeasure, variantUnitPrices } from "./unit-price-gaps";
import { contentWords, unitPriceAnswer } from "@/lib/unit-price-tools";
import { recommendationReport } from "./recommend-events";
import { REPLAY_ORDERS, replayOnOrders } from "./recommend-eval";
import {
  addRule,
  getRecommendSettingsFresh,
  listRules,
  recommendTag,
  removeRuleBetween,
  saveRecommendSettingsValues,
  tokensUsedThisMonth,
} from "./recommend-settings";
import { settingsProblems, type RecommendSettings } from "@/lib/recommendations";
import { campaignsTag } from "./campaign-notices";
import { listCampaigns, saveCampaign, setCampaignActive } from "./campaigns";
import { campaignStatus, describeCampaign } from "@/lib/campaigns";
import { listDiscounts, saveDiscount } from "./discounts";
import { getInvoiceSettings, invoiceReadiness, seriesStates } from "./invoice-settings";
import { invoiceCounts, listCreditNotes, listInvoices, waitingCreditNotes, waitingInvoices } from "./invoices";
import {
  SCREEN_CHECKED,
  bookingResourcesTool,
  decideCreatorTool,
  listCreatorsTool,
  listCustomerGroupsTool,
  listLoyaltyRewardsTool,
  listReportSchedulesTool,
  owedToCustomersTool,
  preflightScreenTool,
  receivePurchaseOrderTool,
  recordCreatorPayoutTool,
  scheduleReportTool,
  setCreatorRateTool,
  setCustomerGroupTool,
  setPriceListBuyersTool,
  setPriceListPricesTool,
  setWorkingHoursTool,
  switchLoyaltyRewardTool, saveLoyaltyRewardTool, setPriceListScopeTool, setPriceListBreaksTool, setPriceListRulesTool } from "./screen-tools";
import { answerSupplierOrderTool, createPurchaseOrderTool, listSupplierOrdersTool, preflightSupplyTool, SUPPLY_CHECKED } from "./supply-tools";
import { createTransferTool, listPurchaseOrdersTool, listTransfersTool, preflightStockTool, setBackorderTool, setStockTool, stockHistoryTool, stockLevelsTool } from "./stock-tools";
import { pickupOrdersTool, shippingOverviewTool } from "./shipping-tools";
import { notificationSettingsTool, orderRulesTool, parcelTrackingTool } from "./notification-tools";
import { onHandActive } from "./stock-sql";
import { taxProfileView } from "./tax-profile";
import { addOrderNote, cancelOrder, CARRIERS, getOrderAdmin, liveShipments, markSent, refundOrder, sendRefusalText } from "./order-admin";
import { archiveOrdersTool, createDraftOrderTool, listDraftOrdersTool, listOrdersTool, preflightSendDraft, sendDraftOrderTool, tagOrdersTool } from "./order-ops-tools";
import { lockForTool, lockResults } from "./lock-results";
import { listPages, unpublishPage, unpublishProblem } from "./pages";
import { pagesTag } from "@/lib/cache-tags";
import { runningTestOf } from "./experiment-admin";
import { listAdminProducts } from "./product-list";
import { availabilityOf, setArchived } from "./products";
import { sendBookingCancelled, sendCancelled, sendOrderConfirmation, sendRefunded, sendShipped, sendStoreMessage } from "./shopper-emails";
import { storeTag, type Store } from "./stores";
import { effectiveFeatures, featureOn } from "@/lib/store-features";
import { listFeaturesTool, preflightFeatureTool, setFeatureTool } from "./feature-tools";
import {
  createProductTool,
  preflightProductTool,
  productGateNeeded,
  setPricesTool,
  setProductStatusTool,
  updateProductTool,
  writeProductTextsTool,
} from "./product-tools";
import { GATED_WHEN_LIVE } from "@/lib/product-tools";
import { isPlain, ruleOf } from "@/lib/quantity-rules";
import { productWordsForTool } from "@/lib/quote-tools";
import { listCategoriesTool, preflightUpdateCategory, updateCategoryTool } from "./category-tools";
import { SETUP_TOOLS } from "@/lib/setup-tools";
import {
  buildPageTool,
  editPageTool,
  getMenusTool,
  getPageTool,
  listPageBuildsTool,
  cancelPageBuildTool,
  menuGateNeeded,
  preflightHeaderFooter,
  preflightPagePlace,
  preflightPublishPage,
  preflightSaveMenu,
  publishPageTool,
  saveMenuTool,
  setHeaderFooterTool,
  draftHeaderFooterTool,
  chooseHeaderFooterTool,
  preflightChooseHeaderFooter,
  setPagePlaceTool,
} from "./site-tools";
import { draftStore } from "./store-drafts";
import { CAMPAIGN_DESCRIBE } from "@/lib/campaign-labels";
import { TAX_READINESS_EN } from "@/lib/tax-readiness-labels";

type Row = Record<string, unknown>;

/**
 * What the owner assistant's tools do (D94): the store's own reads and
 * writes, for one store and its owner. Answers are small JSON the model
 * repeats: amounts are written out here in the store's own format, and
 * totals and averages worked out here, never by the model.
 */

export type OwnerToolContext = {
  account: Account;
  store: Store;
  /** Refreshes a cache tag: `updateTag` in a server action, `revalidateTag` in a route. */
  invalidate: (tag: string) => void;
  /**
   * Who the tools work for, for the permission each tool needs (`src/lib/owner-tool-permissions.ts`): always given (PSI SEC follow-up). The
   * assistant, the autopilot and the store's MCP server pass the member's own (`heldBy()`); nothing runs as an owner by default.
   */
  holder: PermissionHolder;
};

/**
 * `gift_card_overview` (D300 F4): the cards by state and what customers hold per currency, the amounts written by `formatMoney` in each card's own
 * currency and never added across currencies. A card sold is owed, not a sale. Never a code, a card's last four or a person.
 */
async function giftCardOverviewTool(ctx: OwnerToolContext) {
  const { counts, outstanding } = await giftCardOverview(ctx.store.id);
  return {
    cards: counts,
    held_by_customers: outstanding.map((o) => ({ currency: o.currency, amount: money(ctx.store, o.amountMinor, o.currency), cards_with_money: o.cards })),
    note: "Gift cards sold are money the store owes until they are spent; they are not sales. What customers hold counts the cards of the store's payment mode now (test cards while it takes test payments).",
    link: `/admin/${ctx.store.slug}/gift-cards`,
  };
}

/** `reviews_overview` (D301 G3b): counts by state, the average and the best and worst products, counted in code; never an author or a review's words. */
async function reviewsOverviewTool(ctx: OwnerToolContext) {
  const o = await reviewsOverview(ctx.store.id);
  return {
    reviews: { waiting_to_be_checked: o.counts.pending, published: o.counts.published, hidden: o.counts.hidden, imported: o.imported },
    average_stars: o.average === null ? "no published reviews yet" : `${o.average} out of 5`,
    best_products: o.best.map((p) => ({ product: p.product, average: p.average, reviews: p.count })),
    worst_products: o.worst.map((p) => ({ product: p.product, average: p.average, reviews: p.count })),
    note: "Only products with at least three published reviews are ranked. A review is never hidden because it is negative.",
    link: `/admin/${ctx.store.slug}/reviews`,
  };
}

/** `usage_and_limits` (D314): the Billing page's lines, written in code; a figure not measured yet is said so, never zero. */
async function usageAndLimitsTool(ctx: OwnerToolContext) {
  const lines = await storeUsageLines(ctx.store.id);
  return {
    month: "this calendar month (UTC)",
    lines: lines.map((l) => ({
      what: USAGE_METRICS[l.metric],
      used: l.measured ? formatUsage(l.metric, l.used) : "not measured yet",
      limit: l.limit === null ? "no limit" : formatLimit(l.key, l.limit),
      from: { override: "set by Kaizena Flow for this store", plan: "the plan", platform: "Kaizena Flow's default", none: "nothing set" }[l.origin],
      state: !l.measured ? "not measured" : { ok: "fine", near: "close to the limit", reached: "used up", over: "over the limit" }[l.state],
      ...(l.enforce === "soft" ? { note: "only warns: the shop stays open" } : {}),
      ...(l.estimated ? { estimated: true } : {}),
    })),
    link: `/admin/${ctx.store.slug}/billing`,
  };
}

/**
 * The holder a store's tools run for, never assumed: a store's principal always comes from a membership, which has a role, so a caller with
 * none is refused rather than run as an owner.
 */
export function heldBy(holder: PermissionHolder | null | undefined): PermissionHolder {
  if (!holder?.role) throw new OwnerToolError("There is no role to hold this tool to.");
  return holder;
}

/** Refuses, in the assistant's words, a tool the member's role does not hold the permission for. */
function requireToolPermission(ctx: OwnerToolContext, name: string): void {
  if (!mayUseTool(heldBy(ctx.holder), name)) fail(toolRefusal(name));
  // A tool of a feature that is off is refused (D178), whoever asks: the assistant does not offer it, the store's MCP server lists it for every store.
  if (!toolOffered(ctx.store, name)) fail(toolFeatureRefusal(name, ctx.store));
}

export { OwnerToolError };

const fail = (message: string): never => {
  throw new OwnerToolError(message);
};

const mainLocale = (store: Store) => store.markets[0]?.locale ?? "en";
const money = (store: Store, minor: number, currency: string) => formatMoney(minor, currency, mainLocale(store));

/**
 * An order by its number or id, the store's only. History copied from another store (D129) can be read
 * (`read: true`) but never acted on: anything that changes an order, sends about it or refunds it is refused.
 */
async function findOrderId(store: Store, ref: string, { read = false }: { read?: boolean } = {}): Promise<string> {
  const byId = /^[0-9a-f-]{36}$/i.test(ref);
  const [row] = await db().execute<Row>(sql`
    select id, copied_from is not null as copied from commerce.orders
    where store_id = ${store.id}::uuid and ${byId ? sql`id = ${ref}::uuid` : sql`number = ${ref.replace(/^#/, "")}`}
  `);
  if (row && Boolean(row.copied) && !read) {
    return fail(`Order ${ref} is history copied from another store, so it is read-only: nothing can be changed, sent or refunded.`);
  }
  return row ? String(row.id) : fail(`No order ${ref} in this store.`);
}

/** A product by id, handle or title, the store's only; a title that fits several says so. */
async function findProductId(store: Store, ref: string): Promise<string> {
  const byId = /^[0-9a-f-]{36}$/i.test(ref);
  const rows = await db().execute<Row>(sql`
    select distinct p.id, p.handle from commerce.products p
    left join commerce.product_translations t on t.product_id = p.id
    where p.store_id = ${store.id}::uuid
      and ${byId ? sql`p.id = ${ref}::uuid` : sql`(p.handle = ${ref} or lower(t.title) = lower(${ref}))`}
    limit 3
  `);
  if (rows.length === 0) return fail(`No product "${ref}" in this store. Use list_products to find it.`);
  if (rows.length > 1) return fail(`Several products match "${ref}": ${rows.map((r) => r.handle).join(", ")}. Name one by its handle.`);
  return String(rows[0].id);
}

// Reading ----------------------------------------------------------------------

async function storeOverview({ store }: OwnerToolContext) {
  const [counts] = await db().execute<Row>(sql`
    select
      (select count(*)::int from commerce.products where store_id = ${store.id}::uuid and status = 'active') as active_products,
      (select count(*)::int from commerce.products where store_id = ${store.id}::uuid and status = 'draft') as draft_products,
      (select count(*)::int from commerce.orders where store_id = ${store.id}::uuid and status in ('paid', 'fulfilled', 'closed') and copied_from is null) as orders,
      (select count(*)::int from commerce.orders where store_id = ${store.id}::uuid and status = 'paid' and copied_from is null) as orders_to_handle
  `);
  return {
    name: store.name,
    status: store.status,
    address: storeHref(store.slug, marketPath(store.slug, store.markets[0]?.slug ?? "")),
    payments: store.paymentsOn ? (store.paymentsTest ? "on, in test mode" : "on") : "off",
    sells_to: store.audience,
    // The store's features (D178): what is switched on under Settings, Features.
    features: effectiveFeatures(store),
    work_module: store.workOn,
    time_zone: store.timeZone,
    countries: store.markets.map((m) => ({ code: m.code, name: m.name, currency: m.currency, language: m.lang })),
    products: { active: Number(counts.active_products), drafts: Number(counts.draft_products) },
    orders: { taken: Number(counts.orders), paid_not_yet_sent: Number(counts.orders_to_handle) },
  };
}

async function salesSummary({ store }: OwnerToolContext, { days }: OwnerToolInput<"sales_summary">) {
  // The period starts at midnight in the store's time zone, `days` days back counting today.
  const since = sql`(date_trunc('day', now() at time zone ${store.timeZone}) - make_interval(days => ${days - 1})) at time zone ${store.timeZone}`;
  const paid = sql`(o.copied_from is null and exists (select 1 from commerce.payments p where p.order_id = o.id and p.status = 'captured'))`;
  const [totals, refunds, top] = await Promise.all([
    db().execute<Row>(sql`
      select o.currency, count(*)::int as orders, sum(o.total_minor)::bigint as total
      from commerce.orders o
      where o.store_id = ${store.id}::uuid and o.placed_at >= ${since} and ${paid}
      group by o.currency order by total desc
    `),
    db().execute<Row>(sql`
      select o.currency, sum(r.amount_minor)::bigint as refunded
      from commerce.refunds r
      join commerce.payments p on p.store_id = r.store_id and p.id = r.payment_id
      join commerce.orders o on o.store_id = p.store_id and o.id = p.order_id
      where r.store_id = ${store.id}::uuid and r.status = 'succeeded' and ${NOT_EDIT_REFUND} and r.created_at >= ${since}
      group by o.currency
    `),
    db().execute<Row>(sql`
      select l.title, sum(l.quantity)::int as quantity
      from commerce.order_lines l join commerce.orders o on o.store_id = l.store_id and o.id = l.order_id
      where o.store_id = ${store.id}::uuid and o.placed_at >= ${since} and ${paid} and l.variant_id is not null
      group by l.title order by quantity desc, l.title limit 5
    `),
  ]);
  const refunded = new Map(refunds.map((r) => [String(r.currency), Number(r.refunded)]));
  return {
    period: days === 1 ? "today" : `the last ${days} days, today included`,
    per_currency: totals.map((t) => {
      const currency = String(t.currency);
      const orders = Number(t.orders);
      const total = Number(t.total);
      const back = refunded.get(currency) ?? 0;
      return {
        currency,
        paid_orders: orders,
        taken: money(store, total, currency),
        refunded: money(store, back, currency),
        after_refunds: money(store, total - back, currency),
        average_order: money(store, Math.round(total / orders), currency),
      };
    }),
    best_sellers: top.map((t) => ({ product: String(t.title), sold: Number(t.quantity) })),
    note: totals.length === 0 ? "No paid orders in this period." : "Totals include VAT and shipping, as charged.",
  };
}

async function getOrderTool({ store }: OwnerToolContext, { order }: OwnerToolInput<"get_order">) {
  const view = await getOrderAdmin(store.id, await findOrderId(store, order, { read: true }));
  if (!view) return fail(`No order ${order} in this store.`);
  const m = (minor: number) => money(store, minor, view.currency);
  // Restricted or anonymous (D162): the sale is shown, the person is not: the model never reads an erased person's name or address.
  const erased = await orderPrivacy(store.id, view.id);
  return {
    number: view.number,
    status: view.status,
    ...(view.copied ? { copied_history: "This order was copied from another store: it is read-only history." } : {}),
    placed: view.placedAt,
    customer: erased
      ? { removed: "The customer's personal data was erased: it is kept restricted for the accounts only, or already made anonymous. Use the order's page for the accounts." }
      : { email: view.email, name: view.shippingAddress?.name ?? view.billingAddress?.name ?? null },
    country: view.marketCode,
    // Wave 3, D173: staff's tags (internal), archived, made by staff from a draft, paid outside Kaizen, and that it is a gift (the message is the customer's own words to a third party: not given).
    ...(erased || view.tags.length === 0 ? {} : { tags: view.tags.map((t) => t.label) }),
    ...(view.archivedAt ? { archived: true } : {}),
    ...(view.source === "draft" ? { staff_made: true, ...(view.draft?.number ? { draft: view.draft.number } : {}) } : {}),
    ...(view.paidOutside ? { paid_outside_kaizen: view.paidOutside.method.replace("_", " ") } : {}),
    // D239: an exchange order holds the replacement goods of a return, paid by that return's credit (and any difference the customer paid).
    ...(view.source === "exchange" && view.exchange
      ? {
          exchange_for: {
            return: view.exchange.returnNumber,
            original_order: view.exchange.originalOrderNumber,
            means: "This order is an exchange: replacement goods for that return, paid by the return's credit and any difference the customer paid. The credit is a refund of the original order.",
          },
        }
      : {}),
    // B3, D679: a lost or returned parcel's goods sent again at 0, and on the lost order the replacement sent for it.
    ...(view.replaces ? { replacement_for: { order: view.replaces.number, means: "This order sends the goods of that order's lost or returned parcel again, at 0: no payment, no invoice." } } : {}),
    ...(view.replacedBy ? { sent_again_as: view.replacedBy.number } : {}),
    ...(view.gift?.isGift ? { gift: true } : {}),
    lines: view.lines.map((l) => ({
      title: l.title,
      sku: l.sku,
      quantity: l.quantity,
      total: m(l.totalMinor),
      delivery: l.delivery,
      booking: l.booking ? { kind: l.booking.kind, starts: l.booking.startsAt, ends: l.booking.endsAt, status: l.booking.status, with: l.booking.staff } : null,
    })),
    subtotal: m(view.subtotalMinor),
    shipping: m(view.shippingMinor),
    discount: view.discountMinor ? { code: view.discountCode, off: m(view.discountMinor) } : null,
    vat: m(view.taxMinor),
    // The VAT treatment (D157): its kind and the VAT not charged; never a buyer's VAT number or VIES's answer.
    vat_treatment: view.vatKind === "standard" ? null : { kind: view.vatKind, relief: m(view.vatReliefMinor) },
    total: m(view.totalMinor),
    paid: m(view.paidMinor),
    refunded: m(view.refundedMinor),
    left_to_refund: m(view.refundableMinor),
    due_at_venue: view.balanceMinor ? m(view.balanceMinor) : null,
    // Wave 3 run 3 (D174): where the sending stands, what each parcel held, what each line still has to send, and the order's changes (never staff's note).
    sending: view.copied ? null : FULFILMENT_STATE_LABELS[view.fulfilment.state],
    ...(view.fulfilment.unitsToSend > 0 && !view.copied
      ? {
          still_to_send: view.fulfilment.lines
            .filter((l) => l.toSend > 0)
            .map((l) => ({ title: l.title, sku: l.sku, units: l.toSend, ...(l.backordered > 0 ? { on_backorder: Math.min(l.backordered, l.toSend) } : {}) })),
        }
      : {}),
    // A parcel staff undid (D174 follow-up) was not sent: it is not one of the order's shipments here.
    shipments: liveShipments(view.shipments).map((s) => ({
      carrier: s.carrier,
      tracking: s.trackingNumber,
      sent: s.createdAt,
      ...(s.legacy ? { contents: "Recorded before parcels listed their items: counts as everything sent." } : { contents: s.lines.map((l) => ({ title: l.title, sku: l.sku, units: l.quantity })) }),
    })),
    ...(view.edits.length > 0
      ? {
          changes: view.edits.map((e) => ({
            change: e.label,
            made: e.createdAt,
            status: ORDER_EDIT_STATUS_LABELS[e.status] ?? e.status,
            reason: ORDER_EDIT_REASON_LABELS[e.reason as OrderEditReason] ?? e.reason,
            total_before: m(e.totalBeforeMinor),
            total_after: m(e.totalAfterMinor),
            difference: e.differenceMinor === 0 ? "none" : e.differenceMinor > 0 ? `${m(e.differenceMinor)} more` : `${m(-e.differenceMinor)} less`,
            ...(e.status === "awaiting_payment" && e.expiresAt ? { pay_by: e.expiresAt } : {}),
            ...(e.appliedAt ? { applied: e.appliedAt } : {}),
          })),
        }
      : {}),
    admin: `/admin/${store.slug}/orders/${view.id}`,
  };
}

/**
 * The pick list (D174, `docs/wave-3-fulfilment.md` 2.5): the orders named (this store's only; another store's or an unknown one is "not found"), or every paid
 * order with something still to send, handed to `pickListData()`, the Pick list page's own reader. Units are the store's sums, never the model's; no amount,
 * name or address is read. It changes nothing.
 */
async function pickListTool({ store }: OwnerToolContext, input: OwnerToolInput<"pick_list">) {
  let ids: string[];
  const unknown: string[] = [];
  if (input.orders && input.orders.length > 0) {
    const refs = [...new Set(input.orders.map((r) => r.trim().replace(/^#/, "")))];
    const byId = refs.filter((r) => /^[0-9a-f-]{36}$/i.test(r));
    const byNumber = refs.filter((r) => !/^[0-9a-f-]{36}$/i.test(r));
    const rows = await db().execute<Row>(sql`
      select id, number from commerce.orders
      where store_id = ${store.id}::uuid
        and (number = any(${textList(byNumber)}) or id::text = any(${textList(byId.map((r) => r.toLowerCase()))}))
    `);
    const found = new Map<string, string>();
    for (const r of rows) {
      found.set(String(r.number), String(r.id));
      found.set(String(r.id), String(r.id));
    }
    ids = [];
    for (const ref of refs) {
      const id = found.get(ref) ?? found.get(ref.toLowerCase());
      if (id) ids.push(id);
      else unknown.push(ref);
    }
  } else {
    ids = await ordersToSend(store.id);
  }
  if (ids.length === 0) {
    return {
      ...(unknown.length > 0 ? { not_found: unknown } : {}),
      note: input.orders ? "None of these orders is in this store." : "No paid order has anything left to send.",
    };
  }
  const data = await pickListData(store.id, ids, { by: input.by, sort: input.sort });
  if (!data.ok) return fail(data.problem === "too_many" ? `A pick list takes at most ${PICK_LIST_MAX} orders.` : "Name at least one order.");
  const list = data.list;
  const number = new Map(list.orders.map((o) => [o.orderId, o.number]));
  const params = new URLSearchParams({ ids: list.orders.map((o) => o.orderId).join(","), by: list.by, sort: list.sort });
  return {
    by: list.by,
    orders_to_pick: list.orderCount,
    units_in_all: list.totalUnits,
    ...(list.by === "product"
      ? { products: list.products.map((r) => ({ title: r.title, sku: r.sku, units: r.units, orders: r.orders })) }
      : { orders: list.orders.map((o) => ({ order: o.number, units: o.units, lines: o.lines.map((l) => ({ title: l.title, sku: l.sku, units: l.units })) })) }),
    ...(list.skipped.length > 0 || unknown.length > 0
      ? {
          left_out: [
            ...unknown.map((ref) => ({ order: ref, why: PICK_SKIP_WORDS.not_found })),
            ...list.skipped.map((x) => ({ order: x.number ?? number.get(x.orderId) ?? "unknown", why: PICK_SKIP_WORDS[x.reason] })),
          ],
        }
      : {}),
    ...(list.warnings.length > 0 ? { warnings: list.warnings.map((w) => ({ order: w.number, warning: PICK_WARNING_WORDS[w.reason] })) } : {}),
    ...(list.orderCount > 0 ? { printable: `/admin/${store.slug}/orders/pick-list?${params.toString()}` } : {}),
    note: "Only what is still to send: downloads, services, units already in parcels, units withdrawn before sending and units taken off as not to be sent are left out. No prices, names or addresses.",
  };
}

async function listProductsTool({ store }: OwnerToolContext, input: OwnerToolInput<"list_products">) {
  const rows = await listAdminProducts(store, { archived: input.status === "archived" });
  const search = input.search?.toLowerCase();
  const found = rows.filter(
    (p) => (!input.status || p.status === input.status) && (!search || p.title.toLowerCase().includes(search) || p.handle.includes(search)),
  );
  return {
    count: found.length,
    products: found.slice(0, input.limit).map((p) => ({
      id: p.id,
      title: p.title,
      handle: p.handle,
      status: p.status,
      price: p.price
        ? p.price.min === p.price.max
          ? money(store, p.price.min, p.price.currency)
          : `${money(store, p.price.min, p.price.currency)} – ${money(store, p.price.max, p.price.currency)}`
        : null,
      // Null where nothing is counted (a plan, a download, a service, a booking): the model never reads such a product as sold out.
      stock: p.keepsStock ? p.stock : null,
      variants: p.variants,
    })),
    prices: store.audience === "businesses" ? "Without VAT, as the store shows them." : "With VAT, in the main country.",
  };
}

/** Where a product is not sold (D335 A.1), only when it is switched off somewhere. */
async function notSoldIn(storeId: string, productId: string) {
  const { off, variants } = await availabilityOf(storeId, productId);
  return {
    ...(off.length > 0 && { not_sold_in: off }),
    ...(Object.keys(variants).length > 0 && { variants_not_sold_in: variants }),
  };
}

/** A product's standard category (D327) for the model: its id, English path and attribute values by name, or null. */
async function standardForTool(category: unknown, attributes: unknown) {
  if (typeof category !== "string") return null;
  const tx = await taxonomy();
  if (!isCategory(tx, category)) return { id: category, note: "No longer in the taxonomy's release: choose another." };
  const english = await taxonomyWords("en");
  return { id: category, path: categoryPath(english, category), attributes: namedAttributes(tx, english, category, (attributes ?? {}) as StandardAttributes) };
}

async function getProductTool({ store }: OwnerToolContext, { product }: OwnerToolInput<"get_product">) {
  const id = await findProductId(store, product);
  const locale = mainLocale(store);
  const [[head], variants, [extra]] = await Promise.all([
    db().execute<Row>(sql`
      select p.handle, p.status, p.kind, p.vat_category, p.standard_category, p.standard_attributes, p.price_on_request, p.price_words,
        coalesce(tl.title, tf.title, p.handle) as title, coalesce(tl.description, tf.description, '') as description
      from commerce.products p
      left join commerce.product_translations tl on tl.product_id = p.id and tl.locale = ${locale}
      left join lateral (select title, description from commerce.product_translations where product_id = p.id order by locale limit 1) tf on true
      where p.store_id = ${store.id}::uuid and p.id = ${id}::uuid
    `),
    db().execute<Row>(sql`
      select v.id, v.sku, v.options, v.delivery,
        ${onHandActive(sql`v.id`)} as stock, v.stock_policy, v.backorder_days, v.low_stock_threshold, v.min_quantity, v.max_quantity, v.quantity_step,
        coalesce((select jsonb_agg(jsonb_build_object('market', c.market_code, 'amount', c.amount_minor, 'currency', c.currency) order by c.market_code)
          from commerce.kept_prices c where c.variant_id = v.id), '[]') as prices
      from commerce.product_variants v
      where v.store_id = ${store.id}::uuid and v.product_id = ${id}::uuid and v.active
      order by v.sku
    `),
    // What the catalogue tools change (D308): its languages, options, terms and pictures, as the editor has them.
    db().execute<Row>(sql`
      select
        coalesce((select jsonb_agg(t.locale order by t.locale) from commerce.product_translations t where t.product_id = p.id and t.title <> ''), '[]') as languages,
        coalesce((select jsonb_agg(te.name order by te.name) from commerce.product_terms pt join commerce.terms te on te.id = pt.term_id where pt.product_id = p.id and te.kind = 'category'), '[]') as categories,
        coalesce((select jsonb_agg(te.name order by te.name) from commerce.product_terms pt join commerce.terms te on te.id = pt.term_id where pt.product_id = p.id and te.kind = 'tag'), '[]') as tags,
        coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('url', m.url, 'alt', coalesce(m.alt ->> ${locale}, ''),
          -- A video or a 3D model (D325): its kind and where it plays from; its url is its picture. The pictures tools replace pictures only.
          'kind', nullif(m.kind, 'image'), 'source', m.source)) order by m.position) from commerce.product_media m where m.store_id = p.store_id and m.product_id = p.id), '[]') as pictures
      from commerce.products p where p.store_id = ${store.id}::uuid and p.id = ${id}::uuid
    `),
  ]);
  // The price per kg, litre or metre (D160), worked out by the store's own `unitPriceShown()`: the model repeats it.
  const unitPrices = await variantUnitPrices(store.id, id);
  // A bundle (D322): its components and pricing, and the stock its components allow (it keeps none of its own).
  const bundle =
    head.kind === "bundle"
      ? await (async () => {
          const [pricing] = await db().execute<Row>(sql`select bundle_pricing, bundle_percent_off, bundle_together from commerce.products where store_id = ${store.id}::uuid and id = ${id}::uuid`);
          const parts = await db().execute<Row>(sql`
            select cv.sku, bc.quantity, coalesce(tl.title, p.handle) as title
            from commerce.bundle_components bc
            join commerce.product_variants bv on bv.store_id = bc.store_id and bv.id = bc.bundle_variant_id and bv.product_id = ${id}::uuid
            join commerce.product_variants cv on cv.store_id = bc.store_id and cv.id = bc.component_variant_id
            join commerce.products p on p.store_id = cv.store_id and p.id = cv.product_id
            left join commerce.product_translations tl on tl.product_id = p.id and tl.locale = ${locale}
            where bc.store_id = ${store.id}::uuid order by bc.position, cv.sku
          `);
          const [stock] = await db().execute<Row>(sql`
            select coalesce(sum(va.in_stock), 0)::int as n from commerce.variant_availability va
            join commerce.product_variants v on v.store_id = va.store_id and v.id = va.variant_id
            where v.store_id = ${store.id}::uuid and v.product_id = ${id}::uuid and v.active
          `);
          return {
            pricing: pricing?.bundle_pricing === "computed" ? `its components' prices less ${Number(pricing.bundle_percent_off ?? 0)}%` : "a price of its own",
            components: parts.map((c) => ({ sku: String(c.sku), title: String(c.title), quantity: Number(c.quantity) })),
            in_stock: Number(stock?.n ?? 0),
            only_together: Boolean(pricing?.bundle_together),
          };
        })()
      : null;
  const words = t("en");
  // Price breaks (D323): from how many, a percentage off or a price each per country, for a variant by SKU or every variant.
  const breaks = await db().execute<Row>(sql`
    select v.sku, b.from_quantity, b.percent, b.amounts
    from commerce.price_breaks b
    left join commerce.product_variants v on v.store_id = b.store_id and v.id = b.variant_id
    where b.store_id = ${store.id}::uuid and b.product_id = ${id}::uuid
    order by v.sku nulls first, b.from_quantity
  `);
  const currencyOf = new Map(store.allMarkets.map((m) => [m.code, m.nativeCurrency]));
  return {
    id,
    title: String(head.title),
    handle: String(head.handle),
    status: String(head.status),
    kind: String(head.kind),
    // Price on request and the words around its price (D431, D429, D437): as update_product takes them.
    ...(head.price_on_request ? { price_on_request: "yes: no price is shown anywhere; shoppers can only request a quote, and its prices are only the owner's guide" } : {}),
    price_words: productWordsForTool(head.price_words),
    vat_category: String(head.vat_category),
    description: String(head.description).slice(0, 1500),
    languages_with_words: extra?.languages ?? [],
    // Options as the editor reads them: from the variants, in the order they first appear.
    options: variants.reduce<{ name: string; values: string[] }[]>((all, v) => {
      for (const [name, value] of Object.entries((v.options ?? {}) as Record<string, string>)) {
        const option = all.find((o) => o.name === name) ?? (all.push({ name, values: [] }), all[all.length - 1]);
        if (!option.values.includes(value)) option.values.push(value);
      }
      return all;
    }, []),
    categories: extra?.categories ?? [],
    tags: extra?.tags ?? [],
    // The standard taxonomy's category and attribute values (D327), in English as update_product takes them.
    standard_category: await standardForTool(head.standard_category, head.standard_attributes),
    // Where it is switched off (D335): whole countries, and per variant by SKU; its prices there are kept.
    ...(await notSoldIn(store.id, id)),
    pictures: extra?.pictures ?? [],
    ...(bundle && { bundle }),
    ...(breaks.length > 0 && {
      price_breaks: breaks.map((b) => ({
        variant: b.sku ? String(b.sku) : "every variant",
        from_units: Number(b.from_quantity),
        ...(b.percent !== null
          ? { percent_off: Number(b.percent) }
          : {
              price_each: Object.entries((b.amounts ?? {}) as Record<string, number>).flatMap(([country, amount]) => {
                const currency = currencyOf.get(country);
                return currency ? [{ country, price: money(store, Number(amount), currency) }] : [];
              }),
            }),
      })),
    }),
    variants: variants.map((v) => {
      const own = unitPrices.filter((u) => u.sku === String(v.sku));
      const measure = own.find((u) => u.measure)?.measure ?? null;
      return {
        sku: String(v.sku),
        options: v.options,
        delivery: String(v.delivery),
        stock: bundle ? bundle.in_stock : v.delivery === "physical" ? Number(v.stock) : null,
        // How many at a time (D323), only where it is more than one at a time.
        ...(() => {
          const rule = ruleOf(v);
          return isPlain(rule) ? {} : { min_quantity: rule.min, max_quantity: rule.max, quantity_step: rule.step };
        })(),
        ...(v.delivery === "physical"
          ? {
              when_sold_out: v.stock_policy === "continue" ? "keeps selling on backorder" : "stops selling",
              ...(v.stock_policy === "continue" ? { delivery_days: v.backorder_days === null ? null : Number(v.backorder_days) } : {}),
              warning_level: v.low_stock_threshold === null ? null : Number(v.low_stock_threshold),
            }
          : {}),
        prices: (v.prices as { market: string; amount: number; currency: string }[]).map((p) => ({
          country: p.market,
          price: money(store, Number(p.amount), p.currency),
        })),
        ...(measure && {
          content: contentWords(measure),
          unit_prices: own.map((u) => ({ country: u.marketCode, ...unitPriceAnswer(u.unit, u.currency, mainLocale(store), words) })),
        }),
      };
    }),
    prices: "With VAT, as charged.",
    admin: `/admin/${store.slug}/products/${id}`,
  };
}

/**
 * The unit price (D160): which products still need their content, or one product's unit prices per country. Read only;
 * every figure is `unitPriceShown()`'s, written by `unitPriceAnswer()`. The owner sets content in the product editor.
 */
async function unitPriceGapsTool({ store }: OwnerToolContext, { product, limit }: OwnerToolInput<"unit_price_gaps">) {
  const words = t("en");
  const editor = (id: string) => adminLink(store, `/products/${id}`);
  const how = "Content (what a pack holds, in g, kg, ml, l, m and so on) is set per variant in the product editor, by a person; the editor refuses to save an active product that needs it and has none. You cannot set it.";
  if (product) {
    const id = await findProductId(store, product);
    const rows = await variantUnitPrices(store.id, id);
    const skus = [...new Set(rows.map((r) => r.sku))];
    return {
      product: id,
      variants: skus.map((sku) => {
        const own = rows.filter((r) => r.sku === sku);
        const measure = own.find((r) => r.measure)?.measure ?? null;
        return measure
          ? { sku, content: contentWords(measure), countries: own.map((r) => ({ country: r.marketCode, price: money(store, r.amountMinor, r.currency), ...unitPriceAnswer(r.unit, r.currency, mainLocale(store), words) })) }
          : { sku, content: null, note: "No content set, so no unit price is shown." };
      }),
      note: "A unit price is not shown where it would equal the price or the price is 0. Prices are in each country's own currency; the figure follows the VAT the store shows.",
      admin: editor(id),
      how,
    };
  }
  const [needing, counts] = await Promise.all([productsNeedingMeasure(store.id, mainLocale(store)), contentCounts(store.id)]);
  return {
    count: needing.length,
    products: needing.slice(0, limit).map((p) => ({
      id: p.productId,
      title: p.title,
      handle: p.handle,
      why: p.reason.kind === "flag" ? "the product is marked as sold by measure" : `its category ${p.reason.category} needs a unit price`,
      skus_without_content: p.skus,
      admin: editor(p.productId),
    })),
    variants_with_content: counts.withContent,
    variants_in_all: counts.total,
    note: "These products stay on sale and show no unit price until their content is set; nothing is hidden. The list is the store's own, never a guess.",
    how,
  };
}

async function lowStock({ store }: OwnerToolContext, { at_most }: OwnerToolInput<"low_stock">) {
  const locale = mainLocale(store);
  // On hand over the ACTIVE locations (a deactivated one is not for sale); a variant that sells on backorder can be below zero (D172).
  const rows = await db().execute<Row>(sql`
    select * from (
      select v.sku, v.options, coalesce(tl.title, p.handle) as title, ${onHandActive(sql`v.id`)} as stock, v.stock_policy, v.backorder_days
      from commerce.product_variants v
      join commerce.products p on p.store_id = v.store_id and p.id = v.product_id and p.status = 'active'
      left join commerce.product_translations tl on tl.product_id = p.id and tl.locale = ${locale}
      where v.store_id = ${store.id}::uuid and v.active and v.delivery = 'physical'
    ) x
    where x.stock <= ${at_most}
    order by x.stock, x.title
    limit 50
  `);
  return {
    count: rows.length,
    variants: rows.map((r) => ({
      product: String(r.title),
      sku: String(r.sku),
      options: r.options,
      stock: Number(r.stock),
      ...(r.stock_policy === "continue" ? { keeps_selling_when_sold_out: true, delivery_days: r.backorder_days === null ? null : Number(r.backorder_days) } : {}),
    })),
  };
}

/** Midnight of a day in the store's time zone, as an instant. */
async function dayStart(store: Store, day: string | undefined): Promise<Date> {
  const [row] = await db().execute<Row>(sql`
    select (${day ? sql`${day}::date` : sql`(now() at time zone ${store.timeZone})::date`}::timestamp at time zone ${store.timeZone}) as at
  `);
  return new Date(String(row.at));
}

async function listBookingsTool({ store }: OwnerToolContext, input: OwnerToolInput<"list_bookings">) {
  // Each kind of booking while its feature is on (D178): appointments, or stays and rentals.
  const appointments = featureOn(store, "appointments");
  const stays = featureOn(store, "bookings");
  if (!appointments && !stays) return { note: "Appointments and stays and rentals are switched off in this store (Settings, Features)." };
  const from = await dayStart(store, input.from);
  const to = new Date(from.getTime() + input.days * 86_400_000);
  const [staff, ranges] = await Promise.all([
    appointments ? listBookings(store.id, from, to, ["staff"]) : Promise.resolve([]),
    stays ? listBookings(store.id, from, to, ["unit", "item"]) : Promise.resolve([]),
  ]);
  const time = new Intl.DateTimeFormat(mainLocale(store), { dateStyle: "medium", timeStyle: "short", timeZone: store.timeZone });
  return {
    time_zone: store.timeZone,
    bookings: [...staff, ...ranges]
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .slice(0, 100)
      .map((b) => ({
        id: b.id,
        what: b.service,
        with: b.staff,
        starts: time.format(new Date(b.startsAt)),
        ends: time.format(new Date(b.endsAt)),
        status: b.status,
        customer: b.customer,
        order: b.orderNumber,
      })),
  };
}

async function listDiscountsTool({ store }: OwnerToolContext) {
  const rows = await listDiscounts(store.id);
  return {
    discounts: rows.map((d) => ({
      code: d.code,
      active: d.active,
      gives:
        d.kind === "percent"
          ? `${d.percent} % off`
          : Object.entries(d.amounts)
              .map(([market, minor]) => {
                const m = store.markets.find((x) => x.code === market);
                return m ? `${money(store, minor, m.currency)} off in ${m.name}` : null;
              })
              .filter(Boolean)
              .join(", "),
      runs: { from: d.startsAt, until: d.endsAt },
      used: d.used,
      limit: d.usageLimit,
      not_with_campaigns: !d.combinesWithCampaigns || undefined,
    })),
  };
}

async function listCampaignsTool({ store }: OwnerToolContext) {
  const rows = await listCampaigns(store.id);
  const [terms, products] = await Promise.all([
    db().execute<Row>(sql`select id, name from commerce.terms where store_id = ${store.id}::uuid and content_type = 'product'`),
    db().execute<Row>(sql`
      select p.id, coalesce((select title from commerce.product_translations where product_id = p.id order by locale limit 1), p.handle) as title
      from commerce.products p where p.store_id = ${store.id}::uuid`),
  ]);
  const name = (rows: Row[], id: string) => String(rows.find((r) => String(r.id) === id)?.name ?? rows.find((r) => String(r.id) === id)?.title ?? id);
  return {
    campaigns: rows.map((c) => ({
      name: c.name,
      status: campaignStatus(c),
      gives: describeCampaign(c, (minor, marketCode) => money(store, minor, store.markets.find((m) => m.code === marketCode)?.currency ?? "NOK"), CAMPAIGN_DESCRIBE),
      free_product: c.giftTitle,
      applies_to: c.productIds.length + c.termIds.length === 0 ? "everything" : [...c.productIds.map((id) => name(products, id)), ...c.termIds.map((id) => name(terms, id))],
      only_for_customer_groups: c.tierIds.length > 0 ? c.tierIds.length : undefined,
      adds_on_top_of_other_campaigns: c.stacks || undefined,
      not_with_discount_codes: !c.combinesWithCodes || undefined,
      runs: { from: c.startsAt, until: c.endsAt },
      orders: c.orders,
      orders_limit: c.usageLimit,
      orders_per_customer_limit: c.perCustomerLimit ?? undefined,
      only_in: c.markets.length > 0 ? c.markets.map((code) => store.markets.find((m) => m.code === code)?.name ?? code) : undefined,
      given: Object.entries(c.given).map(([currency, minor]) => money(store, minor, currency)),
    })),
    page: adminLink(store, "/campaigns"),
  };
}

async function listPagesTool({ store }: OwnerToolContext, { type }: OwnerToolInput<"list_pages">) {
  const [pages, locks] = await Promise.all([listPages(store.id, type), lockResults(store, type)]);
  return {
    pages: pages.map((p) => ({
      id: p.id,
      title: p.title,
      address: p.slug,
      state: p.state,
      published: p.publishedAt,
      // A locked page on the site (D988): its key and what it brought in over the last 30 days.
      ...(locks[p.id] && { lock: lockForTool(locks[p.id], (minor, currency) => money(store, minor, currency)) }),
    })),
  };
}

async function searchInsights({ store }: OwnerToolContext, input: OwnerToolInput<"search_insights">) {
  const since = sql`now() - make_interval(days => ${input.days})`;
  const [top, none] = await Promise.all([
    db().execute<Row>(sql`
      select lower(query) as query, count(*)::int as times from commerce.search_queries
      where store_id = ${store.id}::uuid and created_at >= ${since}
      group by lower(query) order by times desc, query limit ${input.limit}
    `),
    db().execute<Row>(sql`
      select lower(query) as query, count(*)::int as times from commerce.search_queries
      where store_id = ${store.id}::uuid and created_at >= ${since} and results = 0 and not redirected
      group by lower(query) order by times desc, query limit ${input.limit}
    `),
  ]);
  return {
    most_searched: top.map((r) => ({ search: String(r.query), times: Number(r.times) })),
    found_nothing: none.map((r) => ({ search: String(r.query), times: Number(r.times) })),
  };
}

// Changing ---------------------------------------------------------------------

async function addOrderNoteTool({ store, account }: OwnerToolContext, input: OwnerToolInput<"add_order_note">) {
  const id = await findOrderId(store, input.order);
  await addOrderNote(store.id, id, input.note, `${account.email} (assistant)`);
  return { done: `Note added to order ${input.order}.` };
}

async function markOrderSentTool({ store, account }: OwnerToolContext, input: OwnerToolInput<"mark_order_sent">) {
  const id = await findOrderId(store, input.order);
  const carrier = CARRIERS.find((c) => c.id === input.carrier.toLowerCase() || c.name.toLowerCase() === input.carrier.toLowerCase())?.id ?? "other";
  const sent = await markSent(store.id, id, { carrier, trackingNumber: input.tracking_number, trackingUrl: null }, account.id);
  if (!sent.ok) return fail(`Order ${input.order} cannot be sent: ${sendRefusalText(sent.reason)}`);
  if (input.notify) await sendShipped(store.id, id, sent.shipment);
  return { done: input.notify ? `Order ${input.order} is marked as sent and the customer has been told.` : `Order ${input.order} is marked as sent.` };
}

async function cancelBookingTool({ store, account }: OwnerToolContext, input: OwnerToolInput<"cancel_booking">) {
  if (!(await cancelBooking({ account, store, role: "owner" }, input.booking))) return fail("That booking is not a confirmed booking of this store.");
  if (input.notify) await sendBookingCancelled(store.id, input.booking);
  return { done: input.notify ? "The booking is cancelled and the customer has been told." : "The booking is cancelled." };
}

async function archiveProductTool(ctx: OwnerToolContext, input: OwnerToolInput<"archive_product">) {
  const id = await findProductId(ctx.store, input.product);
  if (!(await setArchived(ctx.store, id, input.archived, ctx.account))) return fail("That product is not this store's.");
  ctx.invalidate(catalogTag(ctx.store.id));
  return { done: input.archived ? `${input.product} is taken off the site.` : `${input.product} is back, as a draft to publish from the product page.` };
}

async function unpublishPageTool(ctx: OwnerToolContext, input: OwnerToolInput<"unpublish_page">) {
  // As the Pages screen refuses it (D148): a page in a running A/B test stays on the site until the test stops.
  const test = input.type === "page" ? await runningTestOf(ctx.store.id, input.page) : null;
  if (test) return fail(`This page is in the running A/B test "${test.name}". Stop the test before unpublishing it.`);
  // A legal page stays on the site (D950): the owner is told why and where to change it.
  const off = await unpublishPage(ctx.account, ctx.store.id, input.page, input.type);
  if (!off.ok) return fail(off.code === "legal_page" ? off.problems.join(" ") : "That page is not one of this store's published pages.");
  ctx.invalidate(pagesTag(ctx.store.id));
  return { done: "The page is taken off the site; its draft is kept." };
}

type Handler = (ctx: OwnerToolContext, input: never) => Promise<unknown>;

// The AI manager's store tools (D103) -----------------------------------------------

const adminLink = (store: Store, path: string) => `/admin/${store.slug}${path}`;

async function storeCheckup(ctx: OwnerToolContext) {
  const findings = await checkupFindings(ctx.store, ctx.account.id);
  return { findings: findings.map((f) => ({ what: f.what, page: adminLink(ctx.store, f.page) })), all_good: findings.length === 0 };
}

/** The store's tax registration (D157), read only. The seller's own number is on its documents; no buyer's is ever here. */
async function getTaxProfileTool({ store }: OwnerToolContext) {
  const { profile, country, check } = await taxProfileView(store.id, TAX_READINESS_EN);
  return {
    store_country: country,
    registered_for_vat: profile.vatRegistered,
    vat_number: profile.vatNumber,
    vat_number_checked: profile.vatNumberValid === null ? "not checked, or the check could not be made" : profile.vatNumberValid ? "valid" : "not valid",
    checked_at: profile.vatNumberCheckedAt,
    checked_with: check ? (check.source === "vies" ? "VIES" : "the open company register") : null,
    goods_sent_from: profile.dispatchCountry ?? country,
    oss: { scheme: profile.ossScheme, member_state: profile.ossMemberState, number: profile.ossNumber, registered_on: profile.ossRegisteredOn },
    ioss: { number: profile.iossNumber, intermediary: profile.iossIntermediary, markets: profile.iossMarkets, registered_on: profile.iossRegisteredOn },
    page: adminLink(store, "/settings/tax"),
    note: "Only a person changes a VAT number, a registration or a rate, on the Tax page. This is not tax advice.",
  };
}

/** What the VAT features need (D157): on or off, and what is missing, from `readiness()`. */
async function taxReadinessTool({ store }: OwnerToolContext) {
  const { readiness: all } = await taxProfileView(store.id, TAX_READINESS_EN);
  // Reverse charge is for selling to businesses (D178): left out while that is switched off, as the Tax page does.
  const lines = featureOn(store, "business") ? all : all.filter((line) => line.key !== "reverse_charge");
  return {
    features: lines.map((line) => ({ feature: line.key, on: line.on, needs: line.needs, text: line.text })),
    page: adminLink(store, "/settings/tax"),
    note: "A valid answer from VIES says that a number is registered; it does not say that a sale is exempt. Destination VAT is charged on consumer sales. Ask an accountant for anything beyond that.",
  };
}

const VAT_KIND_WORDS: Record<string, string> = {
  standard: "VAT charged",
  reverse_charge: "Reverse charge: no VAT charged, the buyer accounts for it",
  ioss: "IOSS: VAT charged for the destination country under the import scheme",
};

/**
 * The store's invoices and credit notes (D159), read only. Amounts come from the documents' own frozen figures in each order's currency,
 * totals are added in code per currency, and a buyer's name, address or email is never part of the answer.
 */
async function listInvoicesTool({ store }: OwnerToolContext, input: OwnerToolInput<"list_invoices">) {
  if (input.search?.includes("@")) return fail("Search by a document number or an order number: the assistant does not look documents up by an email address.");
  if (input.from && input.to && input.from > input.to) return fail("`from` is after `to`.");
  if (input.which === "waiting") {
    const [waiting, creditNotes] = await Promise.all([waitingInvoices(store.id), waitingCreditNotes(store.id)]);
    const sums = new Map<string, number>();
    for (const w of waiting) sums.set(w.currency, (sums.get(w.currency) ?? 0) + w.totalMinor);
    return {
      invoices_waiting: waiting.length,
      overdue: waiting.filter((w) => w.overdue).length,
      waiting_total: [...sums].map(([currency, minor]) => money(store, minor, currency)),
      orders: waiting.slice(0, input.limit).map((w) => ({
        order: w.orderNumber,
        paid_on: w.paidOn,
        total: money(store, w.totalMinor, w.currency),
        treatment: VAT_KIND_WORDS[w.vatKind] ?? w.vatKind,
        why_it_waits: w.words,
        fix_at: w.fixAt ? adminLink(store, w.fixAt) : null,
        ...(w.overdue ? { overdue_since: w.deadline } : {}),
      })),
      credit_notes_to_check: creditNotes.slice(0, input.limit).map((c) => ({
        order: c.orderNumber,
        state: c.state === "short" ? "The refund was larger than what the invoice had left, so the credit note covers only part of it." : "The refund has no credit note yet; it is tried again every five minutes.",
        [c.state === "short" ? "left_uncredited" : "refunded"]: money(store, c.amountMinor, c.currency),
      })),
      page: adminLink(store, "/invoices"),
      note: "Invoices are made when an order is paid, and waiting ones are tried again every five minutes. The owner presses Check again on the Waiting tab after fixing the cause.",
    };
  }
  const filter = { from: input.from ?? null, to: input.to ?? null, q: input.search ?? null, limit: input.limit };
  const kind = input.which === "credit_notes" ? "credit_notes" : "invoices";
  const { rows, total } = kind === "invoices" ? await listInvoices(store.id, filter) : await listCreditNotes(store.id, filter);
  // Added in code, per currency, over the rows given (the count says if there are more).
  const sums = new Map<string, { net: number; vat: number; total: number }>();
  for (const r of rows) {
    const sum = sums.get(r.currency) ?? { net: 0, vat: 0, total: 0 };
    sum.net += r.netMinor;
    sum.vat += r.vatMinor;
    sum.total += r.totalMinor;
    sums.set(r.currency, sum);
  }
  return {
    count: total,
    shown: rows.length,
    ...(total > rows.length ? { more: `${total - rows.length} more match; narrow the period or search by a number.` } : {}),
    totals_of_those_shown: [...sums].map(([currency, s]) => ({ net: money(store, s.net, currency), vat: money(store, s.vat, currency), total: money(store, s.total, currency) })),
    documents: rows.map((r) => ({
      number: r.documentNumber,
      type: kind === "invoices" ? "invoice" : "credit_note",
      issued_on: r.issuedOn,
      order: r.orderNumber,
      ...(r.vatKind ? { treatment: VAT_KIND_WORDS[r.vatKind] ?? r.vatKind } : {}),
      buyer_country: r.buyerCountry,
      net: money(store, r.netMinor, r.currency),
      vat: money(store, r.vatMinor, r.currency),
      total: money(store, r.totalMinor, r.currency),
      pdf_stored: r.hasPdf,
      ...(r.invoiceNumber ? { credits_invoice: r.invoiceNumber } : {}),
      ...(r.anonymised ? { anonymised: true } : {}),
    })),
    page: adminLink(store, "/invoices"),
    note: "Buyers' details are not given here; open the order in the admin. A credit note's figures are what it takes back.",
  };
}

/** What invoicing needs (D159), from `invoiceReadiness()`: on or off, what is missing, the series, how much waits. */
async function invoiceReadinessTool({ store }: OwnerToolContext) {
  const [readiness, settings, series, counts] = await Promise.all([invoiceReadiness(store.id), getInvoiceSettings(store.id), seriesStates(store.id), invoiceCounts(store.id)]);
  const FIELD_WORDS: Record<string, string> = {
    legal_name: "the legal name",
    postal_address: "the postal address",
    organisation_number: "the organisation number",
    country: "the country",
    vat_number: "the VAT number (the store is registered for VAT)",
  };
  return {
    invoicing_on: settings.enabled,
    ...(settings.enabledFrom ? { on_since: settings.enabledFrom, note_on_since: "Only orders paid after this get an invoice; earlier ones are never back-dated." } : {}),
    ready_to_issue: readiness.ready,
    missing: readiness.missing.map((field) => ({ what: FIELD_WORDS[field] ?? field, fix_at: adminLink(store, readiness.fixAt[field] ?? "/settings/company") })),
    tax_profile_saved: readiness.taxProfileSaved,
    registered_for_vat: readiness.vatRegistered,
    ...(readiness.taxProfileSaved ? {} : { tax_profile_page: adminLink(store, "/settings/tax") }),
    ...(readiness.ratesByHand ? { rates_by_hand: "The store keeps its exchange rates by hand: an invoice in another currency than the seller's own needs the VAT stated in the seller's currency, so an accountant should look at the rates." } : {}),
    ...(readiness.stripeInvoicesIgnored ? { stripe_invoice_option: "Stripe's own invoice option is switched on but is not used while the store makes its own invoices." } : {}),
    series: series.map((s) => ({
      series: s.series === "invoice" ? "invoices" : "credit notes",
      next_number: s.nextDocumentNumber,
      issued: s.issued,
      locked: s.locked,
    })),
    invoices_issued: counts.invoices,
    credit_notes_issued: counts.creditNotes,
    invoices_waiting: counts.waiting,
    overdue_reverse_charge: counts.overdue,
    pdfs_failing: counts.pdfFailing,
    page: adminLink(store, "/invoices"),
    settings_page: adminLink(store, "/settings/invoices"),
    note: "Only an owner changes the invoicing settings and numbering. This is not tax or accounting advice: an accountant should confirm the content of the invoices for each country.",
  };
}

async function listCustomersTool({ store }: OwnerToolContext, { search, limit }: OwnerToolInput<"list_customers">) {
  const rows = await listCustomers(store.id, { q: search ?? "", limit });
  return rows.map((c) => ({
    key: c.key,
    name: c.name,
    email: c.email,
    account: c.account ?? "none",
    orders: c.orders,
    live_subscriptions: c.liveSubscriptions,
    spent: Object.entries(c.spentMinor).map(([currency, minor]) => money(store, minor, currency)),
    last_order: c.lastOrderAt,
    admin: adminLink(store, `/customers/${encodeURIComponent(c.key)}`),
  }));
}

async function getCustomerTool({ store }: OwnerToolContext, { customer }: OwnerToolInput<"get_customer">) {
  const isId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(customer);
  let ref = isId ? await findCustomer(store.id, customer) : null;
  if (!ref && !isId) {
    const [match] = await listCustomers(store.id, { q: customer, limit: 1 });
    ref = match ? await findCustomer(store.id, match.key) : null;
  }
  const detail = ref ? await getCustomerDetail(store.id, ref) : null;
  if (!ref || !detail) return fail(`No customer "${customer}" in this store. Use list_customers to find them.`);
  return {
    name: detail.name,
    email: ref.email,
    phone: detail.phone,
    account_since: detail.accountCreatedAt,
    first_order: detail.firstOrderAt,
    orders: detail.orderList.slice(0, 20).map((o) => ({ number: o.number, status: o.status, placed: o.placedAt, total: money(store, o.totalMinor, o.currency) })),
    subscriptions: detail.subscriptionList.map((s) => ({ number: s.number, status: s.status, each_renewal: money(store, s.totalMinor, s.currency) })),
    wishlist_items: detail.wishlistItems,
    cart_reminders_off: detail.cartRemindersOptedOut,
    admin: adminLink(store, `/customers/${encodeURIComponent(ref.key)}`),
  };
}

async function listSubscriptionsTool({ store }: OwnerToolContext, { limit }: OwnerToolInput<"list_subscriptions">) {
  const rows = await listSubscriptions(store.id);
  return rows.slice(0, limit).map((s) => ({
    number: s.number,
    status: s.status,
    customer: s.name || s.email,
    each_renewal: money(store, s.totalMinor, s.currency),
    every: `${s.intervalCount} ${s.interval}`,
    renews: s.currentPeriodEnd,
    ending: s.cancelAtPeriodEnd || Boolean(s.cancelAt),
    admin: adminLink(store, `/subscriptions/${s.id}`),
  }));
}

async function wishlistInsights({ store }: OwnerToolContext) {
  const [figures, wished] = await Promise.all([wishlistFigures(store.id), mostWishedProducts(store.id, mainLocale(store), 5)]);
  return {
    lists: figures.lists,
    items_saved: figures.savedItems,
    shoppers: figures.shoppers,
    put_in_cart: figures.toCart,
    bought: figures.bought,
    bought_for: Object.entries(figures.boughtMinor).map(([currency, minor]) => money(store, minor, currency)),
    most_wished: wished.map((w) => ({ product: w.title, lists: w.lists })),
    page: adminLink(store, "/wishlists"),
  };
}

async function listEmailsTool({ store }: OwnerToolContext, { limit }: OwnerToolInput<"list_emails">) {
  const rows = await listEmails({ storeId: store.id, limit });
  return rows.map((e) => ({ what: e.kind, to: e.to, subject: e.subject, status: e.status, error: e.error, sent: e.createdAt, admin: adminLink(store, `/emails/${e.id}`) }));
}

async function subscriptionBoxes({ store }: OwnerToolContext) {
  if (!store.deliveriesOn) return { on: false, note: "Subscription boxes are off: they are switched on under Features.", page: adminLink(store, "/settings/features") };
  const rounds = await deliveryRounds(store.id);
  return {
    on: true,
    delivery_days: rounds.map((r) => ({
      name: r.schedule.name,
      country: r.schedule.marketCode,
      active: r.schedule.active,
      lists: r.schedule.lists,
      next_delivery: r.next.date,
      next_cutoff: new Date(r.next.cutoffAt).toISOString(),
      being_packed: r.current
        ? {
            delivery: r.current.date,
            orders: r.current.orders.map((o) => ({ number: o.number, customer: o.name, total: money(store, o.totalMinor, r.schedule.currency), status: o.status })),
            without_delivery: r.current.skipped,
          }
        : null,
    })),
    page: adminLink(store, "/deliveries"),
  };
}

async function refundOrderTool(ctx: OwnerToolContext, { order, amount, reason, restock, notify }: OwnerToolInput<"refund_order">) {
  const { store } = ctx;
  const orderId = await findOrderId(store, order);
  const admin = await getOrderAdmin(store.id, orderId);
  if (!admin) return fail(`No order ${order} in this store.`);
  // Money taken outside Kaizen (D173, a draft order paid in cash or by bank transfer): nothing can be sent from here, and a refund there is only RECORDED once someone has paid the customer back, on the order's page.
  if (admin.paidOutside) return fail(`Order ${admin.number} was paid outside Kaizena Flow (${admin.paidOutside.method.replace("_", " ")}), so there is nothing to send back through Stripe. Whoever pays the customer back records the refund on the order's page.`);
  if (!admin.canRefund || admin.refundableMinor <= 0) return fail(`Order ${admin.number} has nothing left to refund through Stripe.`);
  const amountMinor = amount ? parsePrice(amount, admin.currency) : admin.refundableMinor;
  if (amountMinor === null || amountMinor <= 0) return fail(`"${amount}" is not an amount.`);
  if (amountMinor > admin.refundableMinor) return fail(`At most ${money(store, admin.refundableMinor, admin.currency)} can be refunded on order ${admin.number}.`);
  const back = restock
    ? admin.lines.filter((l) => l.variantId && l.delivery === "physical" && l.quantity > l.restocked).map((l) => ({ lineId: l.id, quantity: l.quantity - l.restocked }))
    : [];
  const outcome = await refundOrder(store.id, orderId, { amountMinor, reason, restock: back }, ctx.account.id);
  if (!outcome.ok) return fail(outcome.problem);
  if (notify && outcome.amountMinor > 0) await sendRefunded(store.id, orderId, outcome.refundId, outcome.amountMinor);
  ctx.invalidate(catalogTag(store.id));
  return { done: `Refunded ${money(store, outcome.amountMinor, admin.currency)} on order ${admin.number}${back.length ? ", and put its items back in stock" : ""}.` };
}

/**
 * Whether an order can be cancelled now, as `cancelOrder()` would judge it (`docs/100-day-challenge.md` C6): paid, nothing sent, no change
 * waiting for the customer's payment. Refused in words before anything is kept for a yes.
 */
async function orderToCancel(store: Store, order: string) {
  const orderId = await findOrderId(store, order);
  const admin = await getOrderAdmin(store.id, orderId);
  if (!admin) return fail(`No order ${order} in this store.`);
  if (admin.status === "fulfilled") return fail(`Order ${admin.number} is already sent: refund it instead (refund_order), once the parcel comes back.`);
  if (admin.status === "cancelled") return fail(`Order ${admin.number} is cancelled already.`);
  if (admin.status !== "paid") return fail(`Order ${admin.number} is not paid, so there is nothing to cancel here: an unpaid order lapses by itself.`);
  if (liveShipments(admin.shipments).length > 0) return fail(`Some of order ${admin.number} is already sent, so it cannot be cancelled: refund the units that were not sent instead (refund_order).`);
  if (admin.fulfilment.editPending) return fail(`A change to order ${admin.number} waits for the customer's payment: it cannot be cancelled until that change is.`);
  return { orderId, admin };
}

/** Cancels a paid order that is not sent with the order page's own `cancelOrder()`: what is left is refunded, the stock goes back, the customer is told. */
async function cancelOrderTool(ctx: OwnerToolContext, { order, reason, notify }: OwnerToolInput<"cancel_order">) {
  const { store } = ctx;
  const { orderId, admin } = await orderToCancel(store, order);
  const outcome = await cancelOrder(store.id, orderId, reason, ctx.account.id);
  if (!outcome.ok) return fail(outcome.problem);
  if (notify) await sendCancelled(store.id, orderId, outcome.amountMinor, { unpaid: outcome.unpaid });
  // A customer who asked for it in support is told there too (B3, D640).
  await closeCancelRequests(ctx.account, store, admin.number, ctx.holder);
  ctx.invalidate(catalogTag(store.id));
  return {
    done: `Cancelled order ${admin.number}${outcome.amountMinor > 0 ? `, refunded ${money(store, outcome.amountMinor, admin.currency)}` : ""} and put its items back in stock${notify ? ", and emailed the customer" : ""}.`,
  };
}

async function createDiscountTool(ctx: OwnerToolContext, input: OwnerToolInput<"create_discount">) {
  const result = await saveDiscount({ account: ctx.account, store: ctx.store, role: "owner" }, null, {
    code: input.code,
    kind: input.kind,
    percent: input.percent,
    endsAt: input.ends_at ? `${input.ends_at}T23:59` : null,
    usageLimit: input.usage_limit ?? null,
    oncePerCustomer: input.once_per_customer,
    combinesWithCampaigns: input.combines_with_campaigns,
    active: true,
  });
  if (!result.ok) return fail(result.problems.join(" "));
  return { done: `The code ${input.code.toUpperCase()} works now.`, admin: result.id ? adminLink(ctx.store, `/discounts/${result.id}`) : adminLink(ctx.store, "/discounts") };
}

async function setDiscountActiveTool(ctx: OwnerToolContext, { code, active }: OwnerToolInput<"set_discount_active">) {
  const rows = await db().execute<Row>(sql`
    update commerce.discount_codes set active = ${active}, updated_at = now()
    where store_id = ${ctx.store.id}::uuid and upper(code) = upper(${code}) returning code
  `);
  if (rows.length === 0) return fail(`No code ${code} in this store. Use list_discounts to find it.`);
  return { done: `The code ${String(rows[0].code)} is ${active ? "on" : "off"}.` };
}

/** The ids of a store's product categories or tags named by owners, in their own words. */
async function termIdsByName(store: Store, kind: "category" | "tag", names: string[] = []): Promise<string[]> {
  const ids: string[] = [];
  for (const wanted of names) {
    const rows = await db().execute<Row>(sql`
      select id from commerce.terms
      where store_id = ${store.id}::uuid and content_type = 'product' and kind = ${kind} and (lower(name) = lower(${wanted}) or slug = lower(${wanted}))
      limit 3
    `);
    if (rows.length === 0) return fail(`No product ${kind} "${wanted}" in this store. Use list_products or the store's categories to find it.`);
    if (rows.length > 1) return fail(`Several ${kind}s are called "${wanted}". Name one by its address.`);
    ids.push(String(rows[0].id));
  }
  return ids;
}

async function createCampaignTool(ctx: OwnerToolContext, input: OwnerToolInput<"create_campaign">) {
  const { store } = ctx;
  const market = store.markets[0];
  if (input.kind === "percent" && !input.percent) return fail("Say how many percent off.");
  if (input.kind === "multi_buy" && (!input.buy_quantity || !input.pay_quantity)) return fail("Say how many the shopper buys and how many they pay for: 3 and 2 for 3 for 2.");
  let giftVariantId: string | null = null;
  if (input.kind === "gift") {
    if (!input.gift_sku) return fail("Say which product to give, by its SKU (get_product lists each variant's SKU).");
    if (!input.amount || !market) return fail("Say what the basket must come to for the free product.");
    const [variant] = await db().execute<Row>(sql`select id from commerce.product_variants where store_id = ${store.id}::uuid and upper(sku) = upper(${input.gift_sku})`);
    if (!variant) return fail(`No product with the SKU ${input.gift_sku} in this store. Use get_product to find it.`);
    giftVariantId = String(variant.id);
  }
  const productIds = await Promise.all((input.products ?? []).map((ref) => findProductId(store, ref)));
  const termIds = [...(await termIdsByName(store, "category", input.categories)), ...(await termIdsByName(store, "tag", input.tags))];
  const tierIds: string[] = [];
  for (const wanted of input.customer_groups ?? []) {
    const [tier] = await db().execute<Row>(sql`select id from commerce.customer_tiers where store_id = ${store.id}::uuid and lower(name) = lower(${wanted})`);
    if (!tier) return fail(`No customer group "${wanted}" in this store.`);
    tierIds.push(String(tier.id));
  }
  const markets: string[] = [];
  for (const wanted of input.countries ?? []) {
    const found = store.markets.find((m) => m.code.toLowerCase() === wanted.toLowerCase() || m.name.toLowerCase() === wanted.toLowerCase());
    if (!found) return fail(`The store does not sell to "${wanted}". Its countries: ${store.markets.map((m) => `${m.name} (${m.code})`).join(", ")}.`);
    markets.push(found.code);
  }
  const result = await saveCampaign({ account: ctx.account, store, role: "owner" }, null, {
    name: input.name,
    kind: input.kind,
    percent: input.percent ?? 10,
    buyQuantity: input.buy_quantity ?? 3,
    payQuantity: input.pay_quantity ?? 2,
    giftVariantId,
    giftQuantity: input.gift_quantity,
    thresholds: input.kind === "gift" && market ? { [market.code]: input.amount ?? "" } : {},
    scope: productIds.length + termIds.length > 0 ? "some" : "all",
    productIds,
    termIds,
    tierIds,
    usageLimit: input.usage_limit ?? null,
    perCustomerLimit: input.per_customer_limit ?? null,
    markets,
    stacks: input.kind !== "gift" && input.stacks,
    combinesWithCodes: input.combines_with_codes,
    startsAt: input.starts_on ? `${input.starts_on}T00:00` : null,
    endsAt: input.ends_on ? `${input.ends_on}T23:59` : null,
    active: true,
  });
  if (!result.ok) return fail(result.problems.join(" "));
  ctx.invalidate(campaignsTag(store.id));
  return { done: `The campaign "${input.name}" is set up${input.starts_on ? ` and starts ${input.starts_on}` : " and runs now"}.`, admin: result.id ? adminLink(store, `/campaigns/${result.id}`) : adminLink(store, "/campaigns") };
}

async function setCampaignActiveTool(ctx: OwnerToolContext, { campaign, active }: OwnerToolInput<"set_campaign_active">) {
  const rows = await db().execute<Row>(sql`select id, name from commerce.campaigns where store_id = ${ctx.store.id}::uuid and lower(name) = lower(${campaign})`);
  if (rows.length === 0) return fail(`No campaign "${campaign}" in this store. Use list_campaigns to find it.`);
  if (rows.length > 1) return fail(`Several campaigns are called "${campaign}". Rename one first, in the admin.`);
  const result = await setCampaignActive({ account: ctx.account, store: ctx.store, role: "owner" }, String(rows[0].id), active);
  if (!result.ok) return fail(result.problems.join(" "));
  ctx.invalidate(campaignsTag(ctx.store.id));
  return { done: `The campaign ${String(rows[0].name)} is ${active ? "on" : "off"}.` };
}

// The bonus program (D130) --------------------------------------------------------------------

/** A customer with an account by email or id, the store's only: credits belong to the account, never to a guest. */
async function findBonusCustomer(store: Store, ref: string): Promise<{ id: string; email: string }> {
  const byId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref);
  const [row] = await db().execute<Row>(sql`
    select id, email from commerce.customers
    where store_id = ${store.id}::uuid and ${byId ? sql`id = ${ref}::uuid` : sql`lower(email) = lower(${ref})`}
  `);
  return row ? { id: String(row.id), email: String(row.email) } : fail(`No customer with an account called "${ref}" in this store. Only customers with an account have credits; list_customers shows who does.`);
}

async function getBonusProgramTool({ store }: OwnerToolContext, { customer }: OwnerToolInput<"get_bonus_program">) {
  const currency = mainCurrency(store);
  const locale = mainLocale(store);
  const format = moneyIn(currency, locale);
  const [settings, overview] = await Promise.all([getBonusSettings(store.id), bonusOverview(store.id)]);
  const who = customer ? await findBonusCustomer(store, customer) : null;
  const credits = who ? await customerBonus(store.id, who.id) : null;
  return {
    on: settings.enabled,
    credits_are_in: currency,
    how_it_works: BONUS_EXPLANATION,
    percent_back: bpsToPercentText(settings.earnBps),
    wait_days: settings.pendingDays,
    most_percent_of_order_goods: settings.maxRedeemPercent,
    least_to_use: settings.minRedeemMinor > 0 ? format(settings.minRedeemMinor) : "no minimum",
    expires_after_months: settings.expiresMonths ?? "never",
    rules_for_shoppers: rulesSummary(settings, format, currency, BONUS_RULES),
    store_owes: Object.fromEntries(overviewRows(overview, format, BONUS_OVERVIEW).map((row) => [row.label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""), row.value])),
    accounting: BONUS_ACCOUNTING_NOTE,
    ...(who && credits && {
      customer: {
        email: who.email,
        available: moneyIn(credits.balance.currency, locale)(credits.balance.availableMinor),
        pending: moneyIn(credits.balance.currency, locale)(credits.balance.pendingMinor),
        next_to_expire: credits.balance.expiringSoon
          ? { amount: moneyIn(credits.balance.currency, locale)(credits.balance.expiringSoon.amountMinor), on: credits.balance.expiringSoon.at }
          : null,
        latest: [...credits.entries]
          .sort((a, b) => b.at.localeCompare(a.at))
          .slice(0, 10)
          .map((e) => ({ when: e.at, what: e.kind, amount: moneyIn(credits.balance.currency, locale)(e.amountMinor), order: e.orderNumber, note: e.note || undefined })),
      },
    }),
    page: adminLink(store, "/bonus"),
  };
}

/** The settings a change would make: what the store has now, with what was given put over it. Problems are said for the model. */
async function bonusSettingsFor(store: Store, input: OwnerToolInput<"set_bonus_program">): Promise<BonusSettings> {
  if (Object.values(input).every((v) => v === undefined)) return fail("Say what to change: switch it on or off, credits back, the wait, the most of an order, the least to use, expiry or the loyalty levels.");
  const current = await getBonusSettings(store.id);
  const next: BonusSettings = { ...BONUS_DEFAULTS, ...current };
  if (input.enabled !== undefined) next.enabled = input.enabled;
  if (input.percent_back !== undefined) {
    const bps = percentTextToBps(String(input.percent_back));
    if (bps === null) return fail("Credits back is a percentage with at most two decimals, such as 5 or 2.5.");
    next.earnBps = bps;
  }
  if (input.wait_days !== undefined) next.pendingDays = input.wait_days;
  if (input.max_percent_of_order !== undefined) next.maxRedeemPercent = input.max_percent_of_order;
  if (input.min_credits_to_use !== undefined) {
    const minor = /^0+([.,]0+)?$/.test(input.min_credits_to_use.trim()) ? 0 : parsePrice(input.min_credits_to_use, mainCurrency(store));
    if (minor === null) return fail(`The least to use is an amount in ${mainCurrency(store)}, such as 50 or 49,50, or 0 for no minimum.`);
    next.minRedeemMinor = minor;
  }
  if (input.expires_after_months !== undefined) next.expiresMonths = input.expires_after_months;
  // Loyalty levels (D392), lowest first, replacing the ones there; their order and rates are checked as the bonus page's save checks them.
  if (input.levels !== undefined) {
    const currency = mainCurrency(store);
    next.levels = input.levels.map((level) => {
      const fromMinor = parsePrice(level.from, currency);
      if (fromMinor === null || fromMinor <= 0) return fail(`"${level.from}" is not an amount in ${currency} for the level ${level.name}.`);
      const bps = percentTextToBps(String(level.percent_back));
      if (bps === null) return fail(`Credits back at ${level.name} is a percentage with at most two decimals, such as 7.5.`);
      return { name: level.name, fromMinor, earnBps: bps };
    });
  }
  return next;
}

async function setBonusProgramTool(ctx: OwnerToolContext, input: OwnerToolInput<"set_bonus_program">) {
  const { store } = ctx;
  const settings = await bonusSettingsFor(store, input);
  const result = await saveBonusSettings(ctx.account, store.id, settings);
  if (!result.ok) return fail(result.problems.join(" "));
  ctx.invalidate(storeTag(store.slug));
  ctx.invalidate(catalogTag(store.id));
  // The referral program works only while the bonus program is on (D131): its link capture and cookie follow.
  ctx.invalidate(affiliateTag(store.id));
  ctx.invalidate(cookiesTag(store.id));
  const currency = mainCurrency(store);
  return {
    done: settings.enabled ? "The bonus program is on with these rules." : "The bonus program is off. Balances are kept.",
    rules_for_shoppers: rulesSummary(settings, moneyIn(currency, mainLocale(store)), currency, BONUS_RULES),
    admin: adminLink(store, "/bonus"),
  };
}

// Recommendations (D139, D140) -------------------------------------------------------------------------------------

const RULE_WORDS = { goes_with: "goes with", never_with: "is never shown with", hide: "is never recommended" } as const;

async function getRecommendationsTool({ store }: OwnerToolContext, { days }: OwnerToolInput<"get_recommendations">) {
  const [settings, used, rules, report] = await Promise.all([
    getRecommendSettingsFresh(store.id),
    tokensUsedThisMonth(store.id),
    listRules(store.id),
    recommendationReport(store.id, Number(days)),
  ]);
  const locale = mainLocale(store);
  const arm = (a: (typeof report.arms)[number]) => ({
    visitors: a.visitors,
    shown: a.impressions,
    clicked: a.clicks,
    tabs_that_clicked: a.clickers,
    added_to_cart: a.adds,
    tabs_that_added: a.adders,
    orders: a.orders,
    revenue: a.revenue.map((r) => ({
      currency: r.currency,
      total: money(store, r.minor, r.currency),
      orders: r.orders,
      per_visitor: a.visitors > 0 ? money(store, Math.round(r.minor / a.visitors), r.currency) : null,
    })),
  });
  return {
    on: settings.enabled,
    ai_reranking: settings.ai,
    upsell_ceiling_percent: settings.upsellCeilingPercent,
    plain_ranking_share_percent: settings.holdoutPercent,
    monthly_ai_cap: settings.monthlyTokenCap === null ? "none" : `${(settings.monthlyTokenCap / 1000).toLocaleString(locale)} thousand tokens`,
    ai_used_this_month: `${Math.round(used / 1000).toLocaleString(locale)} thousand tokens`,
    rules: rules.map((r) => `${r.product.title} ${RULE_WORDS[r.kind]}${r.other ? ` ${r.other.title}` : ""}`),
    period_days: report.days,
    with_ai: arm(report.arms[0]),
    plain_ranking: arm(report.arms[1]),
    comparison: report.comparison.words,
    how_it_is_compared: "On the share of tabs that clicked a recommendation and that put one in the cart, with a two-proportion test (clear under p = 0.05), only with at least 100 tabs in each ranking. Revenue is per currency, never added across.",
    placements: report.placements,
    most_clicked: report.topProducts.slice(0, 5).map((p) => ({ title: p.title, shown: p.impressions, clicked: p.clicks, added: p.adds })),
    where_they_show: "Only in content grids that recommend (page builder: content grid, Recommend products for each shopper), on a product layout, the All products page, articles, other pages, and category and tag pages built in the page builder, and in the chat assistant's suggestions.",
    admin: adminLink(store, "/recommendations"),
  };
}

/** What the settings become when a tool call changes some of them. */
async function recommendSettingsFor(store: Store, input: OwnerToolInput<"set_recommendations">): Promise<RecommendSettings> {
  const now = await getRecommendSettingsFresh(store.id);
  return {
    enabled: input.enabled ?? now.enabled,
    ai: input.ai ?? now.ai,
    holdoutPercent: input.holdout_percent ?? now.holdoutPercent,
    upsellCeilingPercent: input.upsell_ceiling_percent ?? now.upsellCeilingPercent,
    monthlyTokenCap: input.monthly_token_cap_thousands === undefined ? now.monthlyTokenCap : input.monthly_token_cap_thousands === null ? null : input.monthly_token_cap_thousands * 1000,
  };
}

async function setRecommendationsTool(ctx: OwnerToolContext, input: OwnerToolInput<"set_recommendations">) {
  const settings = await recommendSettingsFor(ctx.store, input);
  const result = await saveRecommendSettingsValues(ctx.account, ctx.store.id, settings);
  if (!result.ok) return fail(result.problems.join(" "));
  ctx.invalidate(recommendTag(ctx.store.id));
  return {
    done: settings.enabled ? "Recommendations are on with these settings." : "Recommendations are off.",
    ai_reranking: settings.ai,
    upsell_ceiling_percent: settings.upsellCeilingPercent,
    plain_ranking_share_percent: settings.holdoutPercent,
    monthly_ai_cap: settings.monthlyTokenCap === null ? "none" : `${settings.monthlyTokenCap / 1000} thousand tokens`,
    note: settings.enabled ? "They show only in content grids that recommend, and in the chat assistant." : undefined,
    admin: adminLink(ctx.store, "/recommendations"),
  };
}

async function ruleProductIds(store: Store, input: { kind: string; product: string; other_product?: string }) {
  const productId = await findProductId(store, input.product);
  const otherProductId = input.kind === "hide" ? null : input.other_product ? await findProductId(store, input.other_product) : fail(`Name the other product for a ${input.kind} rule.`);
  return { productId, otherProductId };
}

async function addRecommendationRuleTool(ctx: OwnerToolContext, input: OwnerToolInput<"add_recommendation_rule">) {
  const { productId, otherProductId } = await ruleProductIds(ctx.store, input);
  const result = await addRule(ctx.account, ctx.store.id, { kind: input.kind, productId, otherProductId, both: input.both });
  if (!result.ok) return fail(result.problems.join(" "));
  ctx.invalidate(recommendTag(ctx.store.id));
  return { done: "The rule is added.", admin: adminLink(ctx.store, "/recommendations") };
}

async function removeRecommendationRuleTool(ctx: OwnerToolContext, input: OwnerToolInput<"remove_recommendation_rule">) {
  const { productId, otherProductId } = await ruleProductIds(ctx.store, input);
  const result = await removeRuleBetween(ctx.account, ctx.store.id, { kind: input.kind, productId, otherProductId });
  if (!result.ok) return fail(result.problems.join(" "));
  ctx.invalidate(recommendTag(ctx.store.id));
  return { done: "The rule is removed.", admin: adminLink(ctx.store, "/recommendations") };
}

async function checkRecommendationsTool({ store }: OwnerToolContext) {
  const market = store.markets[0];
  if (!market) return fail("The store has no market to check in.");
  const result = await replayOnOrders(store, market, REPLAY_ORDERS);
  if (result.evaluated === 0) {
    return { checked: 0, note: `No order to check yet: the store needs paid orders of two goods or more whose products are still on sale (${result.considered} found).` };
  }
  return {
    orders_checked: result.evaluated,
    left_out_not_on_sale_now: result.skipped.notOnSaleNow,
    engine: { product_first_percent: result.engine.hit[1], within_first_4_percent: result.engine.hit[4], within_first_12_percent: result.engine.hit[12], mean_reciprocal_rank_percent: result.engine.mrr },
    best_sellers_alone: { product_first_percent: result.bestSellers.hit[1], within_first_4_percent: result.bestSellers.hit[4], within_first_12_percent: result.bestSellers.hit[12], mean_reciprocal_rank_percent: result.bestSellers.mrr },
    engine_vs_best_sellers_at_4: result.liftAt4 === null ? null : `${result.liftAt4} times as often`,
    note: `${result.evaluated < 30 ? "Few orders, so take it as a hint. " : ""}This replays what people bought together with the AI left out; it does not say what shoppers would click. Compare the AI's order with the plain one with get_recommendations once visitors have come.`,
    admin: adminLink(store, "/recommendations"),
  };
}

/** What an adjustment asks, with the customer found and the amount read, or the reason it cannot be done. */
async function adjustmentFor(store: Store, input: OwnerToolInput<"adjust_customer_credits">) {
  const who = await findBonusCustomer(store, input.customer);
  const read = readAdjustment(input.amount, input.reason, mainCurrency(store), BONUS_ADJUST);
  if (!read.ok) return fail(read.problem);
  return { who, ...read };
}

async function adjustCustomerCreditsTool(ctx: OwnerToolContext, input: OwnerToolInput<"adjust_customer_credits">) {
  const { store } = ctx;
  const { who, amountMinor, note } = await adjustmentFor(store, input);
  const result = await adjustBonus(ctx.account, store.id, who.id, amountMinor, note);
  if (!result.ok) return fail(result.problems.join(" "));
  const { balance } = await customerBonus(store.id, who.id);
  const format = moneyIn(balance.currency, mainLocale(store));
  return {
    done: `${amountMinor > 0 ? `Added ${format(amountMinor)} in credits to` : `Took ${format(-amountMinor)} in credits from`} ${who.email}.`,
    available_now: format(balance.availableMinor),
    pending: format(balance.pendingMinor),
    admin: adminLink(store, `/customers/${who.id}`),
  };
}

// The referral program (D131) -----------------------------------------------------------------

async function getAffiliateProgramTool({ store }: OwnerToolContext, { customer }: OwnerToolInput<"get_affiliate_program">) {
  const locale = mainLocale(store);
  const [program, overview, bonus] = await Promise.all([getAffiliateSettings(store.id), affiliateOverview(store.id), getBonusSettings(store.id)]);
  const format = moneyIn(program.currency, locale);
  const who = customer ? await findBonusCustomer(store, customer) : null;
  const mine = who ? await customerAffiliate(store.id, who.id) : null;
  return {
    on: program.enabled && program.bonusOn,
    switched_on: program.enabled,
    bonus_program_on: program.bonusOn,
    ...(!program.bonusOn && { needs: AFFILIATE_NEEDS_BONUS }),
    credits_are_in: program.currency,
    how_it_works: AFFILIATE_EXPLANATION,
    friend_percent: program.friendPercent,
    friend_most_off: program.friendMaxMinor === null ? "no limit" : format(program.friendMaxMinor),
    referrer_percent: bpsToPercentText(program.rewardBps),
    orders_that_earn: program.rewardOrders ?? "every order",
    monthly_limit_per_referrer: program.monthlyCapMinor === null ? "no limit" : format(program.monthlyCapMinor),
    link_remembered_days: program.cookieDays,
    rules_for_shoppers: affiliateRulesSummary(program, format, bonus.pendingDays, AFFILIATE_RULES),
    example: affiliateExample(program, program.currency, locale, undefined, AFFILIATE_RULES.example),
    lately: Object.fromEntries(affiliateOverviewRows(overview, format, AFFILIATE_OVERVIEW).map((row) => [row.label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""), row.value])),
    ...(who && mine && {
      customer: {
        email: who.email,
        link_code: mine.code,
        blocked: mine.blocked,
        ...(mine.blocked && { blocked_reason: mine.blockedReason }),
        friends_who_ordered: mine.friends,
        credits_earned: format(mine.earnedMinor),
        referred_by: mine.referredBy ? { email: mine.referredBy.email, code: mine.referredBy.code } : null,
        orders_through_links: mine.attributions.slice(0, 10).map((row) => ({ order: row.orderNumber, status: attributionStatus(row), credits: row.rewardMinor > 0 ? moneyIn(row.creditsCurrency, locale)(row.rewardMinor) : undefined })),
      },
    }),
    page: adminLink(store, "/affiliates"),
  };
}

/** The settings a change would make: what the store has now, with what was given put over it. Problems are said for the model. */
async function affiliateSettingsFor(store: Store, input: OwnerToolInput<"set_affiliate_program">): Promise<{ settings: AffiliateSettings; bonusOn: boolean }> {
  if (Object.values(input).every((v) => v === undefined)) return fail("Say what to change: switch it on or off, the friend's discount, what a referrer earns, for how many orders, the monthly limit or how long a link is remembered.");
  const current = await getAffiliateSettings(store.id);
  const { bonusOn, currency, ...settings } = current;
  const next: AffiliateSettings = { ...AFFILIATE_DEFAULTS, ...settings };
  if (input.enabled !== undefined) next.enabled = input.enabled;
  if (input.friend_percent !== undefined) next.friendPercent = input.friend_percent;
  if (input.friend_max !== undefined) {
    const minor = input.friend_max === null ? null : parsePrice(input.friend_max, currency);
    if (input.friend_max !== null && minor === null) return fail(`The most the welcome discount takes off is an amount in ${currency}, such as 100 or 99,50, or null for no limit.`);
    next.friendMaxMinor = minor;
  }
  if (input.reward_percent !== undefined) {
    const bps = percentTextToBps(String(input.reward_percent));
    if (bps === null) return fail("What a referrer earns is a percentage with at most two decimals, such as 5 or 2.5.");
    next.rewardBps = bps;
  }
  if (input.reward_orders !== undefined) next.rewardOrders = input.reward_orders;
  if (input.monthly_cap !== undefined) {
    const minor = input.monthly_cap === null ? null : parsePrice(input.monthly_cap, currency);
    if (input.monthly_cap !== null && minor === null) return fail(`The monthly limit is an amount in ${currency}, such as 500, or null for no limit.`);
    next.monthlyCapMinor = minor;
  }
  if (input.cookie_days !== undefined) next.cookieDays = input.cookie_days;
  return { settings: next, bonusOn };
}

async function setAffiliateProgramTool(ctx: OwnerToolContext, input: OwnerToolInput<"set_affiliate_program">) {
  const { store } = ctx;
  const { settings } = await affiliateSettingsFor(store, input);
  const result = await saveAffiliateSettings(ctx.account, store.id, settings);
  if (!result.ok) return fail(result.problems.join(" "));
  ctx.invalidate(affiliateTag(store.id));
  ctx.invalidate(cookiesTag(store.id));
  ctx.invalidate(storeTag(store.slug));
  ctx.invalidate(catalogTag(store.id));
  const program = await getAffiliateSettings(store.id);
  const bonus = await getBonusSettings(store.id);
  return {
    done: settings.enabled ? "The referral program is on with these rules." : "The referral program is off. Credits already earned are kept.",
    rules_for_shoppers: affiliateRulesSummary(settings, moneyIn(program.currency, mainLocale(store)), bonus.pendingDays, AFFILIATE_RULES),
    ...(settings.enabled && { note: "Visitors are asked about marketing cookies, because a friend's link is remembered only with their consent." }),
    admin: adminLink(store, "/affiliates"),
  };
}

/** The customer with a link, found, or the reason there is none. */
async function affiliateCustomerFor(store: Store, ref: string) {
  const who = await findBonusCustomer(store, ref);
  const [link] = await db().execute<Row>(sql`select 1 from commerce.affiliates where store_id = ${store.id}::uuid and customer_id = ${who.id}::uuid`);
  return link ? who : fail(`${who.email} has no referral link yet: customers get one when they open Refer a friend in My account.`);
}

async function blockAffiliateTool(ctx: OwnerToolContext, input: OwnerToolInput<"block_affiliate">) {
  const { store } = ctx;
  const who = await affiliateCustomerFor(store, input.customer);
  const result = await setAffiliateBlocked(ctx.account, store.id, who.id, input.blocked, input.reason);
  if (!result.ok) return fail(result.problems.join(" "));
  return {
    done: input.blocked ? `${who.email} is blocked: they earn no more referral credits.` : `${who.email} earns referral credits again.`,
    admin: adminLink(store, `/customers/${who.id}`),
  };
}

// Reaching customers, the team and the stock (D104) -------------------------------------------

async function listIntegrationsTool({ store }: OwnerToolContext) {
  const connected = await listIntegrations(store.id);
  return {
    connected: connected.map((i) => ({
      service: i.provider,
      on: i.enabled,
      events: i.events,
      last_sent: i.lastDelivery ? { status: i.lastDelivery.status, at: i.lastDelivery.at } : null,
      failed_this_week: i.recentFailures,
      admin: adminLink(store, `/integrations/${i.provider}`),
    })),
    available: ["zapier", "make", "slack"].filter((p) => !connected.some((i) => i.provider === p)),
    note: "Zapier and Make pass the store's events on to other tools, such as newsletters or spreadsheets; Slack posts them to a channel. Connect them under Integrations.",
    admin: adminLink(store, "/integrations"),
  };
}

/** Words the claims filter (D76) finds in AI-written text for customers, which must be rewritten first. */
function claimsIn(...texts: string[]): string[] {
  return [...new Set(texts.flatMap((text) => findClaims(text).map((c) => c.phrase)))];
}

async function emailCustomerTool({ store }: OwnerToolContext, { to, subject, message }: OwnerToolInput<"email_customer">) {
  const claims = claimsIn(subject, message);
  if (claims.length) return fail(`Rewrite without claims the store cannot back: ${claims.join(", ")}.`);
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to);
  // Only the store's own customers: someone who ordered, or has an account here.
  const [found] = isEmail
    ? await db().execute<Row>(sql`
        select email, id as order_id, market_code, locale from (
          select o.email, o.id, o.market_code, o.locale, o.created_at from commerce.orders o
          where o.store_id = ${store.id}::uuid and lower(o.email) = lower(${to}) and o.copied_from is null
            and o.restricted_at is null and o.anonymised_at is null
          union all
          select c.email, null::uuid, null, c.locale, c.created_at from commerce.customers c
          where c.store_id = ${store.id}::uuid and lower(c.email) = lower(${to})
        ) found order by (id is null), created_at desc limit 1
      `)
    : await db().execute<Row>(sql`
        select o.email, o.id as order_id, o.market_code, o.locale from commerce.orders o
        where o.store_id = ${store.id}::uuid and o.id = ${await findOrderId(store, to)}::uuid and o.email <> ''
          and o.restricted_at is null and o.anonymised_at is null
      `);
  if (!found) return fail(`${to} is not a customer of this store. Use list_customers or get_order.`);
  const outcome = await sendStoreMessage(store.id, {
    to: String(found.email),
    subject,
    text: message,
    // Linked to the order when written about one; a message to an email alone links none.
    orderId: isEmail ? null : String(found.order_id),
    marketCode: found.market_code ? String(found.market_code) : null,
    locale: found.locale ? String(found.locale) : null,
  });
  if (outcome === "failed" || outcome === null) return fail("The email could not be sent. Try again later.");
  return { done: outcome === "logged" ? `Written to ${String(found.email)} (email is not set up here, so it was only logged).` : `Emailed ${String(found.email)}.` };
}

async function resendOrderEmailTool({ store }: OwnerToolContext, { order, which }: OwnerToolInput<"resend_order_email">) {
  const orderId = await findOrderId(store, order);
  if (which === "confirmation") {
    const outcome = await sendOrderConfirmation(store.id, orderId, { resend: true });
    if (!outcome || outcome === "failed") return fail("The confirmation could not be sent: the order has no email, or is not paid.");
    return { done: `The order confirmation for ${order} went to the customer again.` };
  }
  const [shipment] = await db().execute<Row>(sql`
    select id, carrier, tracking_number, tracking_url from commerce.shipments
    where store_id = ${store.id}::uuid and order_id = ${orderId}::uuid and undone_at is null order by created_at desc limit 1
  `);
  if (!shipment) return fail(`Order ${order} has not been sent yet.`);
  const outcome = await sendShipped(
    store.id,
    orderId,
    {
      id: String(shipment.id),
      carrier: String(shipment.carrier),
      trackingNumber: String(shipment.tracking_number),
      trackingUrl: shipment.tracking_url ? String(shipment.tracking_url) : null,
    },
    { resend: true },
  );
  if (!outcome || outcome === "failed") return fail("The shipping notice could not be sent.");
  return { done: `The shipping notice for ${order} went to the customer again.` };
}

async function postToSlackTool({ store }: OwnerToolContext, { message }: OwnerToolInput<"post_to_slack">) {
  const outcome = await postToSlack(store.id, message);
  if (!outcome.ok) return fail(`Slack did not take it: ${outcome.error ?? "no answer"}.`);
  return { done: "Posted to the store's Slack channel." };
}

async function aiUsageTool({ account, store }: OwnerToolContext, { days, scope }: OwnerToolInput<"ai_usage">) {
  const all = scope === "all_my_stores";
  if (all && (await ownedStores(account.id)).length === 0) return fail("The account owns no store.");
  const rows = await usageRows({ days, ...(all ? { ownedBy: account.id } : { storeId: store.id, ownedBy: account.id }) });
  return { period: `the last ${days} days, today included`, covers: all ? "every store the owner owns" : store.name, ...summarizeUsage(rows), admin: "/admin/account/usage" };
}

// Custom fields (D118) -------------------------------------------------------------------------

const mainOf = (store: Store) => store.localization.locales[0] ?? "en";

type FieldTarget = { id: string; title: string; facts: Facts; editor: string; tags: string[] };

/** The product, page or article a tool means (or the store itself, which needs no `ref`), the store's only, with what group rules ask about it. */
async function findFieldTarget(store: Store, entity: ToolFieldEntity, item: string | undefined): Promise<FieldTarget> {
  if (entity === "store") {
    // The store's own fields (D120): one set for the whole site.
    const facts = await storeRuleFacts(db(), store.id, store.id);
    if (!facts) return fail("The store could not be found.");
    return { id: store.id, title: store.name, facts, editor: adminLink(store, "/fields/store"), tags: [storeTag(store.slug)] };
  }
  const ref = item ?? "";
  if (ref === "") return fail(`Say which ${entity} with item: its id, ${entity === "product" ? "handle or title" : "address (slug) or id"}.`);
  if (entity === "product") {
    const id = await findProductId(store, ref);
    const [[head], facts] = await Promise.all([
      db().execute<Row>(sql`
        select coalesce((select title from commerce.product_translations where product_id = p.id and locale = ${mainOf(store)}),
          (select title from commerce.product_translations where product_id = p.id order by locale limit 1), p.handle) as title
        from commerce.products p where p.store_id = ${store.id}::uuid and p.id = ${id}::uuid
      `),
      productFacts(db(), store.id, id),
    ]);
    if (!facts) return fail(`No product "${ref}" in this store. Use list_products to find it.`);
    return { id, title: String(head.title), facts, editor: adminLink(store, `/products/${id}`), tags: [catalogTag(store.id)] };
  }
  const rows = await db().execute<Row>(sql`
    select id, coalesce(nullif(draft ->> 'title', ''), nullif(published ->> 'title', ''), slug) as title from commerce.pages
    where store_id = ${store.id}::uuid and type = ${entity} and (id::text = ${ref} or slug = ${ref}) limit 2
  `);
  if (rows.length === 0) return fail(`No ${entity} "${ref}" in this store. Use list_pages${entity === "article" ? " with type article" : ""} to find it.`);
  const id = String(rows[0].id);
  const facts = await pageFacts(db(), store.id, id, "draft");
  if (!facts) return fail(`No ${entity} "${ref}" in this store.`);
  return { id, title: String(rows[0].title), facts, editor: adminLink(store, entity === "article" ? `/articles/${id}` : `/pages/${id}`), tags: [pagesTag(store.id)] };
}

async function listFieldGroupsTool({ store }: OwnerToolContext) {
  // Customers' and orders' groups are for staff and never shown here (D120).
  const groups = (await listFieldGroups(store.id)).filter((g) => !g.entities.some(isStaffEntity));
  const termIds = [...new Set(groups.flatMap(termIdsInRules))];
  const terms = termIds.length
    ? await db().execute<Row>(sql`select id, name from commerce.terms where store_id = ${store.id}::uuid and id in (${sql.join(termIds.map((id) => sql`${id}::uuid`), sql`, `)})`)
    : [];
  const names = new Map(terms.map((r) => [String(r.id), String(r.name)]));
  return {
    groups: groups.map((g) => ({
      name: g.name,
      slug: g.slug,
      on: entityWords(g.entities),
      applies_to: describeLocation(g, names),
      active: g.active,
      column: g.position,
      fields: g.fields.map((f) => ({
        label: f.label,
        name: f.name,
        type: f.type,
        required: f.required === true,
        access: f.access === "public" ? "public (shown on the site)" : "private (staff only)",
        options: f.choices?.map((c) => c.label),
        units: f.units,
        unit: f.unit,
        filter: f.filter || undefined,
        search: f.search || undefined,
        chat: f.chat || undefined,
        hidden_unless: f.when && f.when.length > 0 ? true : undefined,
      })),
    })),
    note: groups.length === 0 ? "The store has no custom fields yet: create_field_group makes a group." : "A field is private until it is made public. The site shows public fields through the product layout's Custom fields component (the standard product page shows them after the description).",
    page: adminLink(store, "/fields"),
  };
}

async function getFieldsTool({ store }: OwnerToolContext, { entity, item }: OwnerToolInput<"get_fields">) {
  const target = await findFieldTarget(store, entity, item);
  const main = mainOf(store);
  const yesNo = t(main.split("-")[0]).customFields;
  const [groups, data] = await Promise.all([activeFieldGroups(store.id, entity), getFieldData(store.id, entity, target.id)]);
  const applying = groups.filter((g) => groupApplies(g, target.facts));
  return {
    [entity]: target.title,
    language: main,
    groups: applying.map((g) => {
      const values = valuesFor(g.fields, data, main, main);
      return {
        group: g.name,
        fields: g.fields.map((f) => {
          const value = readField(f, data, main, main);
          return {
            name: f.name,
            label: f.label,
            type: f.type,
            required: f.required === true,
            access: f.access,
            value: value === undefined || isEmptyValue(value) ? null : fieldValueText(f, value, main, yesNo),
            options: f.choices?.map((c) => c.label),
            hidden_by_its_logic: fieldShows(f, values) ? undefined : true,
          };
        }),
      };
    }),
    note: applying.length === 0 ? `No custom fields apply to this ${entity}: list_field_groups shows the groups and where each applies.` : "A null value is empty. Public fields show on the site; private ones are for staff.",
    admin: target.editor,
  };
}

/** Words the store cannot back in what would be written: the claims filter (D76) reads it before a change is even kept. */
function claimsFail(claims: string[]): void {
  if (claims.length > 0) fail(`Rewrite without claims the store cannot back: ${claims.join(", ")}.`);
}

/** Works out a `set_fields` call against the store's own groups: which fields, what they take, every problem in words. */
async function prepareSetFields({ store }: OwnerToolContext, input: OwnerToolInput<"set_fields">) {
  if (Object.keys(input.values).length === 0) return fail("Name at least one field to set.");
  if (Object.keys(input.values).length > 30) return fail("Set at most 30 fields at a time.");
  const target = await findFieldTarget(store, input.entity, input.item);
  const groups = (await activeFieldGroups(store.id, input.entity)).filter((g) => groupApplies(g, target.facts));
  if (groups.length === 0) {
    return fail(`No custom fields apply to this ${input.entity}. list_field_groups shows the groups and where each applies; create_field_group makes one.`);
  }
  const prepared = prepareValues(
    input.values,
    groups.flatMap((group) => group.fields.map((def) => ({ group, def }))),
    `the ${input.entity}'s editor (${target.editor})`,
  );
  if (!prepared.ok) return fail(prepared.problems.join(" "));
  claimsFail(claimsIn(...wordsIn(prepared.prepared)));
  return { target, prepared: prepared.prepared };
}

async function setFieldsTool(ctx: OwnerToolContext, input: OwnerToolInput<"set_fields">) {
  const { store } = ctx;
  const { target, prepared } = await prepareSetFields(ctx, input);
  const main = mainOf(store);
  // Text is per language: it is written in the main one; the rest are the same in every language.
  const raw = { values: {} as Record<string, unknown>, translations: { [main]: {} as Record<string, unknown> } };
  for (const { candidate, value } of prepared) {
    (isTranslatable(candidate.def.type) ? raw.translations[main] : raw.values)[candidate.def.id] = value;
  }
  const problems = await db().transaction((tx) =>
    saveFieldData(tx, store.id, input.entity, target.id, raw, { facts: target.facts, locales: store.localization.locales, main, requireAll: false }),
  );
  if (problems.length > 0) return fail(problems.join(" "));
  for (const tag of [fieldsTag(store.id), ...target.tags]) ctx.invalidate(tag);
  const set = prepared.filter((p) => !p.clears).map((p) => p.candidate.def.label);
  const cleared = prepared.filter((p) => p.clears).map((p) => p.candidate.def.label);
  const shown = prepared.filter((p) => p.candidate.def.access === "public").map((p) => p.candidate.def.label);
  const kept = prepared.filter((p) => p.candidate.def.access !== "public").map((p) => p.candidate.def.label);
  return {
    done: `${[set.length > 0 && `Set ${set.join(", ")}`, cleared.length > 0 && `cleared ${cleared.join(", ")}`].filter(Boolean).join(" and ")} on ${target.title}.`.replace(/^c/, "C"),
    on_the_site: shown.length > 0 ? shown : undefined,
    private_so_not_shown: kept.length > 0 ? kept : undefined,
    admin: target.editor,
  };
}

async function createFieldGroupTool(ctx: OwnerToolContext, input: OwnerToolInput<"create_field_group">) {
  const { store } = ctx;
  claimsFail(claimsIn(...groupTexts(input)));
  const existing = await listFieldGroups(store.id);
  const built = buildFieldGroup(input, existing.map((g) => g.slug));
  if (!built.ok) return fail(built.problem);
  const result = await saveFieldGroup({ account: ctx.account, store, role: "owner" }, built.group);
  if (!result.ok) return fail(result.problems.join(" "));
  ctx.invalidate(fieldsTag(store.id));
  const anyPublic = built.group.fields.some((f) => f.access === "public");
  return {
    done: `The field group "${input.name}" is made for ${entityWords([input.entity])[0]}, with ${built.group.fields.map((f) => f.label).join(", ")}.`,
    fields: built.group.fields.map((f) => ({ name: f.name, label: f.label, type: f.type, access: f.access })),
    note: anyPublic
      ? "Public fields show on the site once filled in: the standard product page shows them after the description, and a product layout shows them through its Custom fields component. Fill them in with set_fields."
      : "The fields are private, so only staff see them. To show them on the site, make them public in the admin editor; a product layout shows them through its Custom fields component. Fill them in with set_fields.",
    admin: result.id ? adminLink(store, `/fields/${result.id}`) : adminLink(store, "/fields"),
  };
}

/**
 * Checks a gated call before it is even kept for approval: what would be
 * written must pass the claims filter (D76) and name fields that exist, so
 * the owner is never asked to approve what could not be done. Throws
 * `OwnerToolError` with the reason for the model.
 */
export async function preflightOwnerTool(ctx: OwnerToolContext, name: string, raw: unknown): Promise<void> {
  // A change the member's role may not make is refused now, never kept for a yes.
  if (OWNER_TOOLS_BY_NAME[name]) requireToolPermission(ctx, name);
  // A return that could not be approved or declined (a withdrawal is never declined) is refused now, never kept for a yes (D153).
  if (name === "approve_return" || name === "decline_return") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightReturnTool(ctx, name, input.input as Record<string, unknown>);
  }
  // A DNS change that couldn't be made is refused now, with the plan's reasons, never kept for a yes (D315).
  if (DNS_RECORD_TOOLS.has(name)) {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightDnsTool(ctx, name, input.input as Record<string, unknown>);
  }
  // A nameserver switch the new provider isn't ready for is refused now, never kept for a yes (D315 8.2).
  if (name === "switch_nameservers") {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightMoveTool(ctx, input.input as OwnerToolInput<"switch_nameservers">);
  }
  // A domain that can't be bought, renewed or changed is refused now, never kept for a yes (D315).
  if (name === "buy_domain" || name === "renew_domain" || name === "set_domain_renewal") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightDomainTool(ctx, name, input.input as Record<string, unknown>);
  }
  // A redirect that could not be added, or is already there, is refused now, never kept for a yes (D168).
  if (name === "add_redirect") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightRedirectTool(ctx, name, input.input as Record<string, unknown>);
  }
  // A synonym or rule the Search page would refuse is refused now, never kept for a yes (D324).
  if (name === "save_search_synonym" || name === "save_search_rule" || name === "delete_search_merchandising") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightSearchTool(ctx, name, input.input as Record<string, unknown>);
  }
  // A price rule the Countries page would refuse is refused now, never kept for a yes (D335).
  if (name === "set_market_price_rule") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightPriceRuleTool(ctx, input.input as Record<string, unknown>);
  }
  // A comment that is not the store's, or a schedule the editor would refuse, is refused now, never kept for a yes (D341).
  if (name === "moderate_blog_comment" || name === "schedule_article") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return name === "moderate_blog_comment" ? preflightModerateTool(ctx, input.input as Record<string, unknown>) : preflightScheduleTool(ctx, input.input as Record<string, unknown>);
  }
  // A schedule the editor or the theme's page would refuse is refused now, never kept for a yes (D340).
  if (name === "schedule_site_change") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightSiteScheduleTool(ctx, input.input as Record<string, unknown>);
  }
  // A checkout question the page would refuse (or one that is not the store's) is refused now, never kept for a yes (D357).
  if (name === "save_checkout_question") {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightCheckoutQuestion(ctx, input.input as Record<string, unknown>);
  }
  // A producer registration the page would refuse is refused now, never kept for a yes (D342).
  if (name === "save_producer_registration") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightProducerTool(ctx, input.input as Record<string, unknown>);
  }
  // A legal page, which stays on the site while it holds its place, is refused now, never kept for a yes (D950).
  if (name === "unpublish_page") {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    const { page, type } = input.input as OwnerToolInput<"unpublish_page">;
    const problem = await unpublishProblem(ctx.store.id, page, type);
    if (problem) return fail(problem);
    return;
  }
  // An entry that could not be published or taken off, or a content type that could not be saved, is refused now, never kept for a yes (D326).
  if (name === "publish_entry" || name === "unpublish_entry" || name === "save_content_type") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightContentTool(ctx, name, input.input as Record<string, unknown>);
  }
  // A figure or a backorder setting that could not be changed, or would change nothing, is refused now, never kept for a yes (D172).
  if (name === "set_stock" || name === "set_backorder") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightStockTool(ctx, name, input.input as Record<string, unknown>);
  }
  // A purchase order that could not be made, or a supplier order that is not open to the answer, is refused now, never kept for a yes (C2, C3).
  if ((SUPPLY_CHECKED as readonly string[]).includes(name)) {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightSupplyTool(ctx, name as (typeof SUPPLY_CHECKED)[number], input.input as Record<string, unknown>);
  }
  // An order that cannot be cancelled now (sent, partly sent, unpaid, a change waiting) is refused now, never kept for a yes (C6).
  if (name === "cancel_order") {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    await orderToCancel(ctx.store, (input.input as OwnerToolInput<"cancel_order">).order);
    return;
  }
  // A purchase order that cannot be received, a report, customer, creator, list or SKU that is not there, is refused now, never kept for a yes (AGT-01).
  if ((SCREEN_CHECKED as readonly string[]).includes(name)) {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightScreenTool(ctx, name as (typeof SCREEN_CHECKED)[number], input.input as Record<string, unknown>);
  }
  // A request that is not one, is no longer open, or a reply the page or the claims filter would refuse; words or a country the Prices page would
  // refuse: refused now, never kept for a yes (D437).
  if (name === "decline_quote" || name === "set_price_display") {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    if (name === "decline_quote") {
      await preflightDeclineQuote(ctx, input.input as OwnerToolInput<"decline_quote">);
      return;
    }
    return preflightPriceDisplay(ctx, input.input as OwnerToolInput<"set_price_display">);
  }
  // A contract not out for signing, with no signer waiting, or a signer asked within the day is refused now, never kept for a yes (D695).
  if (name === "remind_contract_signer") {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    await preflightRemindSigner(ctx, input.input as OwnerToolInput<"remind_contract_signer">);
    return;
  }
  // A draft that could not be sent (not open, a problem that blocks it, payments off, a closed store) is refused now, never kept for a yes (D173).
  if (name === "send_draft_order") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightSendDraft(ctx, input.input as Parameters<typeof preflightSendDraft>[1]);
  }
  // A product change that the editor would refuse (or one with claims) is refused now, never kept for a yes (D308).
  if (name === "update_product" || name === "set_prices" || name === "set_product_status") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightProductTool(ctx, name, input.input as Record<string, unknown>);
  }
  // A category change naming something the store does not have, or with claims, is refused now, never kept for a yes (D319).
  if (name === "update_category") {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightUpdateCategory(ctx, input.input as OwnerToolInput<"update_category">);
  }
  // A page that could not be published (gone, in a running test, with a problem the checker blocks on) is refused now, never kept for a yes (D308).
  if (name === "publish_page" || name === "set_page_place" || name === "save_menu" || name === "set_header_footer" || name === "use_header_footer") {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    if (name === "publish_page") return preflightPublishPage(ctx, input.input as OwnerToolInput<"publish_page">);
    if (name === "set_page_place") return preflightPagePlace(ctx, input.input as OwnerToolInput<"set_page_place">);
    if (name === "save_menu") return preflightSaveMenu(ctx, input.input as OwnerToolInput<"save_menu">);
    if (name === "use_header_footer") return preflightChooseHeaderFooter(ctx, input.input as OwnerToolInput<"use_header_footer">);
    return preflightHeaderFooter(ctx, input.input as OwnerToolInput<"set_header_footer">);
  }
  // A setup change the screen would refuse (or one on a store that is not active) is refused now, never kept for a yes (D308).
  if (SETUP_TOOLS.has(name)) {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightSetupTool(ctx, name, input.input);
  }
  // A theme that could not go live (not installed, live already, not on offer, the library full, a store not open) is refused now (D308).
  if (name === "make_theme_live") {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightDesignTool(ctx, name, input.input);
  }
  // A feature switch that could not be made (a need off, customers who would be hit) is refused now, never kept for a yes (D178).
  if (name === "set_feature") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightFeatureTool(ctx, input.input as OwnerToolInput<"set_feature">);
  }
  // A gift card whose value or currency the store would refuse is refused now (PSI AGT-01).
  if (name === "issue_gift_card") {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightIssueGiftCard(ctx, input.input as OwnerToolInput<"issue_gift_card">);
  }
  // A change to the team or the plan the Staff or Billing page would refuse is refused now, never kept for a yes (PSI AGT-01).
  const TEAM_AND_PLAN: Record<string, (ctx: OwnerToolContext, input: never) => Promise<void>> = {
    invite_staff: preflightInviteStaff,
    change_staff_role: preflightChangeStaffRole,
    remove_staff: preflightRemoveStaff,
    change_plan: preflightChangePlan,
    end_plan: preflightEndPlan,
    // Order changes and exchanges the editor or the builder would refuse (PSI AGT-01).
    change_order: preflightChangeOrder,
    propose_exchange: preflightProposeExchange,
    process_exchange: preflightProcessExchange,
    send_replacement: preflightSendReplacement,
    // A Work draft that is not ready to issue (PSI AGT-01).
    issue_work_invoice: preflightIssueWorkInvoice,
    // An ad budget change Meta would refuse, or that changes nothing, is refused now (D585).
    set_ad_budget: preflightSetAdBudget,
    copy_ad: preflightCopyAd,
    // A purchase the wallet could not make a card for (not connected, paused, no limit, over it) is refused now (D599).
    request_purchase: preflightRequestPurchase,
    // An automation's days outside its range, and a text message that reaches no one or passes the cap (D4).
    write_email_automation: preflightWriteAutomation,
    // A cart reminder with claims or the brand's avoided words, at a time outside half an hour to 30 days, or for a code the store lacks (D653).
    write_cart_reminder: preflightWriteCartReminder,
    // An update about an order its records do not bear out, or one the customer had already (D635).
    tell_customer_about_order: preflightTellCustomer,
    // An address change the request does not bear out: not the order's signed-in customer, sent, held, or no full address (D640).
    carry_out_address_change: preflightCarryOutAddressChange,
    send_text_message: preflightSendTextMessage,
  };
  if (name in TEAM_AND_PLAN) {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return TEAM_AND_PLAN[name](ctx, input.input as never);
  }
  // A support reply that could not go out (another person's conversation, an ended one, a claim) is refused now (PSI AGT-01).
  if (name === "reply_to_support") {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightReplyToSupport(ctx, input.input as OwnerToolInput<"reply_to_support">);
  }
  // A broadcast that could not be sent (gone, sent already, nobody to reach) is refused now, never kept for a yes (PSI AGT-01).
  if (name === "send_broadcast") {
    const input = readToolInput(OWNER_TOOLS_BY_NAME[name], raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightSendBroadcast(ctx, input.input as OwnerToolInput<"send_broadcast">);
  }
  // A test that could not be started, stopped or decided is refused now, never kept for a yes (D148).
  if (name === "start_experiment" || name === "stop_experiment" || name === "apply_winner") {
    const tool = OWNER_TOOLS_BY_NAME[name];
    const input = readToolInput(tool, raw);
    if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
    return preflightExperimentTool(ctx, name, input.input as Record<string, unknown>);
  }
  if (name !== "set_recommendations" && name !== "add_recommendation_rule" && name !== "remove_recommendation_rule" && name !== "set_fields" && name !== "create_field_group" && name !== "set_bonus_program" && name !== "adjust_customer_credits" && name !== "set_affiliate_program" && name !== "block_affiliate") return;
  const tool = OWNER_TOOLS_BY_NAME[name];
  const input = tool ? readToolInput(tool, raw) : null;
  if (!input?.ok) return fail(`The arguments could not be read: ${input?.problem ?? "unknown tool"}`);
  // A recommendations change that could not be made is refused now, never kept for a yes.
  if (name === "set_recommendations") {
    const problems = settingsProblems(await recommendSettingsFor(ctx.store, input.input as OwnerToolInput<"set_recommendations">));
    if (problems.length > 0) return fail(problems.join(" "));
    return;
  }
  if (name === "add_recommendation_rule" || name === "remove_recommendation_rule") {
    await ruleProductIds(ctx.store, input.input as { kind: string; product: string; other_product?: string });
    return;
  }
  // A bonus change that could not be made is refused now, never kept for a yes.
  if (name === "set_bonus_program") {
    const settings = await bonusSettingsFor(ctx.store, input.input as OwnerToolInput<"set_bonus_program">);
    const checked = bonusSettingsInput.safeParse(settings);
    if (!checked.success) return fail(checked.error.issues.map((i) => i.message).join(" "));
    return;
  }
  if (name === "adjust_customer_credits") {
    await adjustmentFor(ctx.store, input.input as OwnerToolInput<"adjust_customer_credits">);
    return;
  }
  // A referral change that could not be made is refused now too: the rules, and the bonus program being on.
  if (name === "set_affiliate_program") {
    const { settings, bonusOn } = await affiliateSettingsFor(ctx.store, input.input as OwnerToolInput<"set_affiliate_program">);
    const checked = affiliateSettingsInput.safeParse(settings);
    if (!checked.success) return fail(checked.error.issues.map((i) => i.message).join(" "));
    if (settings.enabled && !bonusOn) return fail(AFFILIATE_NEEDS_BONUS);
    return;
  }
  if (name === "block_affiliate") {
    await affiliateCustomerFor(ctx.store, (input.input as OwnerToolInput<"block_affiliate">).customer);
    return;
  }
  if (name === "set_fields") await prepareSetFields(ctx, input.input as OwnerToolInput<"set_fields">);
  else claimsFail(claimsIn(...groupTexts(input.input as OwnerToolInput<"create_field_group">)));
}

/**
 * Every tool's handler, made on first use rather than while this module loads (D440): many of the modules it names import, through long
 * chains, a module that imports this one, so a route that reaches one of them first (the Admin API reaches the product tools) would
 * otherwise read a handler before its module had finished loading and fail every call with a ReferenceError.
 */
let handlers: Record<OwnerToolName, Handler> | null = null;
const handlersOf = (): Record<OwnerToolName, Handler> => (handlers ??= {
  // The website's pages (D308): the same handlers serve Kaizena Flow's own site with no store.
  get_page: (ctx: OwnerToolContext, input: OwnerToolInput<"get_page">) => getPageTool(ctx, input),
  list_page_builds: (ctx: OwnerToolContext, input: OwnerToolInput<"list_page_builds">) => listPageBuildsTool(ctx, input),
  build_page: (ctx: OwnerToolContext, input: OwnerToolInput<"build_page">) => buildPageTool(ctx, input),
  cancel_page_build: (ctx: OwnerToolContext, input: OwnerToolInput<"cancel_page_build">) => cancelPageBuildTool(ctx, input),
  edit_page: (ctx: OwnerToolContext, input: OwnerToolInput<"edit_page">) => editPageTool(ctx, input),
  publish_page: (ctx: OwnerToolContext, input: OwnerToolInput<"publish_page">) => publishPageTool(ctx, input),
  set_page_place: (ctx: OwnerToolContext, input: OwnerToolInput<"set_page_place">) => setPagePlaceTool(ctx, input),
  get_menus: (ctx: OwnerToolContext) => getMenusTool(ctx),
  save_menu: (ctx: OwnerToolContext, input: OwnerToolInput<"save_menu">) => saveMenuTool(ctx, input),
  set_header_footer: (ctx: OwnerToolContext, input: OwnerToolInput<"set_header_footer">) => setHeaderFooterTool(ctx, input),
  draft_header_footer: (ctx: OwnerToolContext, input: OwnerToolInput<"draft_header_footer">) => draftHeaderFooterTool(ctx, input),
  draft_workflow: async (ctx: OwnerToolContext, input: OwnerToolInput<"draft_workflow">) => {
    const member = await passMembership(ctx.store.slug, ctx.account.id);
    if (!member) throw new OwnerToolError("You are no longer a member of this store.");
    // Words the AI wrote pass the claims filter, as all its copy does.
    const words = input.actions.flatMap((a) => ("text" in a ? [a.text] : []).concat("subject" in a ? [a.subject] : [], "question" in a ? [a.question] : []));
    const claims = [...new Set(words.flatMap((text) => findClaims(text).map((c) => c.phrase)))];
    if (claims.length > 0) throw new OwnerToolError(`Leave out ${claims.map((c) => `"${c}"`).join(", ")}: they are claims the store has not shown to be true.`);
    const saved = await saveWorkflow(member, null, input);
    if (!saved.ok) throw new OwnerToolError(saved.problems.join(" "));
    return {
      done: `Saved the workflow "${input.name}", switched off. Test it on the latest event and switch it on at Settings, Workflows.`,
      id: saved.id,
      admin: `/admin/${ctx.store.slug}/settings/workflows`,
    };
  },
  draft_store: async (ctx: OwnerToolContext, input: OwnerToolInput<"draft_store">) => {
    const result = await draftStore({ account: ctx.account, store: ctx.store }, input);
    if (!result.ok) throw new OwnerToolError(result.problem);
    return {
      done: `Drafting ${result.pages} page${result.pages === 1 ? "" : "s"}${result.theme ? ` and added the theme "${result.theme}" to the library` : ""}. Nothing is on the site: the owner reads the drafts on Home (Your drafts) and publishes them there.`,
      home: `/admin/${ctx.store.slug}`,
    };
  },
  use_header_footer: (ctx: OwnerToolContext, input: OwnerToolInput<"use_header_footer">) => chooseHeaderFooterTool(ctx, input),
  store_overview: storeOverview,
  sales_summary: salesSummary,
  list_orders: listOrdersTool,
  get_order: getOrderTool,
  pick_list: pickListTool,
  shipping_overview: shippingOverviewTool,
  pickup_orders: pickupOrdersTool,
  notification_settings: notificationSettingsTool,
  order_rules: orderRulesTool,
  parcel_tracking: parcelTrackingTool,
  list_draft_orders: listDraftOrdersTool,
  tag_orders: tagOrdersTool,
  archive_orders: archiveOrdersTool,
  create_draft_order: createDraftOrderTool,
  send_draft_order: sendDraftOrderTool,
  // Quotes and price display (D437).
  set_draft_prices: setDraftPricesTool,
  decline_quote: declineQuoteTool,
  price_display: (ctx: OwnerToolContext) => priceDisplayTool(ctx),
  set_price_display: setPriceDisplayTool,
  set_quote_requests: setQuoteRequestsTool,
  // Contracts for deals (D695 step 4).
  list_contracts: listContractsTool,
  // Forms (D705 F5).
  list_forms: listFormsTool,
  make_form: makeFormTool,
  change_form: changeFormTool,
  place_form: placeFormTool,
  form_responses: formResponsesTool,
  list_deals: listDealsTool,
  get_deal: getDealTool,
  move_deal: moveDealTool,
  list_leads: listLeadsTool,
  make_deal_from_lead: makeDealFromLeadTool,
  crm_today: crmTodayTool,
  log_activity: logActivityTool,
  projects_overview: projectsOverviewTool,
  add_task: addTaskTool,
  tick_task: tickTaskTool,
  // Courses' tools are loaded where one runs (D1004): every admin route reaches this map, few of them teach.
  courses_overview: async (...args: Parameters<typeof CoursesOverviewTool>) => (await import("./course-tools")).coursesOverviewTool(...args),
  write_course: async (...args: Parameters<typeof WriteCourseTool>) => (await import("./course-tools")).writeCourseTool(...args),
  write_lesson: async (...args: Parameters<typeof WriteLessonTool>) => (await import("./course-tools")).writeLessonTool(...args),
  narrate_course: async (...args: Parameters<typeof NarrateCourseTool>) => (await import("./course-tools")).narrateCourseTool(...args),
  present_course: async (...args: Parameters<typeof PresentCourseTool>) => (await import("./course-tools")).presentCourseTool(...args),
  course_slides: async (...args: Parameters<typeof CourseSlidesTool>) => (await import("./course-tools")).courseSlidesTool(...args),
  course_quiz: async (...args: Parameters<typeof CourseQuizTool>) => (await import("./course-tools")).courseQuizTool(...args),
  publish_course: async (...args: Parameters<typeof PublishCourseTool>) => (await import("./course-tools")).publishCourseTool(...args),
  customer_timeline: customerTimelineTool,
  draft_contract: draftContractTool,
  remind_contract_signer: remindContractSignerTool,
  checkout_questions: checkoutQuestionsTool,
  save_checkout_question: saveCheckoutQuestionTool,
  list_returns: listReturnsTool,
  explain_return: explainReturnTool,
  list_privacy_requests: listPrivacyRequestsTool,
  explain_privacy_request: explainPrivacyRequestTool,
  approve_return: approveReturnTool,
  decline_return: declineReturnTool,
  list_products: listProductsTool,
  get_product: getProductTool,
  low_stock: lowStock,
  unit_price_gaps: unitPriceGapsTool,
  list_bookings: listBookingsTool,
  list_discounts: listDiscountsTool,
  list_campaigns: listCampaignsTool,
  list_field_groups: listFieldGroupsTool,
  get_fields: getFieldsTool,
  create_field_group: createFieldGroupTool,
  set_fields: setFieldsTool,
  list_pages: listPagesTool,
  search_insights: searchInsights,
  add_order_note: addOrderNoteTool,
  mark_order_sent: markOrderSentTool,
  cancel_booking: cancelBookingTool,
  archive_product: archiveProductTool,
  create_product: createProductTool,
  update_product: updateProductTool,
  set_prices: setPricesTool,
  set_product_status: setProductStatusTool,
  write_product_texts: writeProductTextsTool,
  list_categories: (ctx: OwnerToolContext, input: OwnerToolInput<"list_categories">) => listCategoriesTool(ctx, input),
  update_category: (ctx: OwnerToolContext, input: OwnerToolInput<"update_category">) => updateCategoryTool(ctx, input),
  unpublish_page: unpublishPageTool,
  setup_progress: (ctx: OwnerToolContext) => setupProgressTool(ctx),
  set_store_details: (ctx: OwnerToolContext, input: OwnerToolInput<"set_store_details">) => setStoreDetailsTool(ctx, input),
  set_countries: (ctx: OwnerToolContext, input: OwnerToolInput<"set_countries">) => setCountriesTool(ctx, input),
  set_languages: (ctx: OwnerToolContext, input: OwnerToolInput<"set_languages">) => setLanguagesTool(ctx, input),
  set_currencies: (ctx: OwnerToolContext, input: OwnerToolInput<"set_currencies">) => setCurrenciesTool(ctx, input),
  set_flat_shipping: (ctx: OwnerToolContext, input: OwnerToolInput<"set_flat_shipping">) => setFlatShippingTool(ctx, input),
  save_shipping_method: (ctx: OwnerToolContext, input: OwnerToolInput<"save_shipping_method">) => saveShippingMethodTool(ctx, input),
  open_store: (ctx: OwnerToolContext) => openStoreTool(ctx),
  list_features: listFeaturesTool,
  set_feature: setFeatureTool,
  list_themes: (ctx: OwnerToolContext) => listThemesTool(ctx),
  add_theme: (ctx: OwnerToolContext, input: OwnerToolInput<"add_theme">) => addThemeTool(ctx, input),
  try_theme: (ctx: OwnerToolContext, input: OwnerToolInput<"try_theme">) => tryThemeTool(ctx, input),
  make_theme_live: (ctx: OwnerToolContext, input: OwnerToolInput<"make_theme_live">) => makeThemeLiveTool(ctx, input),
  design_look: (ctx: OwnerToolContext, input: OwnerToolInput<"design_look">) => designLookTool(ctx, input),
  get_brand: (ctx: OwnerToolContext) => getBrandTool(ctx),
  set_brand: (ctx: OwnerToolContext, input: OwnerToolInput<"set_brand">) => setBrandTool(ctx, input),
  make_brand_marks: (ctx: OwnerToolContext, input: OwnerToolInput<"make_brand_marks">) => makeBrandMarksTool(ctx, input),
  look_at_page: (ctx: OwnerToolContext, input: OwnerToolInput<"look_at_page">) => lookAtPageTool(ctx, input),
  look_at_store: (ctx: OwnerToolContext) => lookAtStoreTool(ctx),
  get_page_look: (ctx: OwnerToolContext, input: OwnerToolInput<"get_page_look">) => getPageLookTool(ctx, input),
  legal_pages_status: (ctx: OwnerToolContext) => legalStatusTool(ctx),
  search_web: (ctx: OwnerToolContext, input: OwnerToolInput<"search_web">) => searchWebTool(ctx, input),
  read_web_page: (ctx: OwnerToolContext, input: OwnerToolInput<"read_web_page">) => readWebPageTool(ctx, input),
  save_research_note: (ctx: OwnerToolContext, input: OwnerToolInput<"save_research_note">) => saveResearchNoteTool(ctx, input),
  list_research_notes: (ctx: OwnerToolContext, input: OwnerToolInput<"list_research_notes">) => listResearchNotesTool(ctx, input),
  compare_options: (ctx: OwnerToolContext, input: OwnerToolInput<"compare_options">) => compareOptionsTool(ctx, input),
  store_checkup: storeCheckup,
  get_tax_profile: getTaxProfileTool,
  tax_readiness: taxReadinessTool,
  list_invoices: listInvoicesTool,
  invoice_readiness: invoiceReadinessTool,
  vat_report: vatReportTool,
  oss_return_data: ossReturnDataTool,
  list_customers: listCustomersTool,
  get_customer: getCustomerTool,
  list_subscriptions: listSubscriptionsTool,
  cart_reminder_stats: listCartRemindersTool,
  wishlist_insights: wishlistInsights,
  list_emails: listEmailsTool,
  subscription_boxes: subscriptionBoxes,
  refund_order: refundOrderTool,
  cancel_order: cancelOrderTool,
  create_discount: createDiscountTool,
  set_discount_active: setDiscountActiveTool,
  create_campaign: createCampaignTool,
  set_campaign_active: setCampaignActiveTool,
  get_recommendations: getRecommendationsTool,
  set_recommendations: setRecommendationsTool,
  add_recommendation_rule: addRecommendationRuleTool,
  remove_recommendation_rule: removeRecommendationRuleTool,
  check_recommendations: checkRecommendationsTool,
  get_bonus_program: getBonusProgramTool,
  set_bonus_program: setBonusProgramTool,
  adjust_customer_credits: adjustCustomerCreditsTool,
  get_affiliate_program: getAffiliateProgramTool,
  set_affiliate_program: setAffiliateProgramTool,
  block_affiliate: blockAffiliateTool,
  list_ad_budgets: listAdBudgetsTool,
  set_ad_budget: setAdBudgetTool,
  copy_ad: copyAdTool,
  wallet_status: walletStatusTool,
  request_purchase: requestPurchaseTool,
  list_purchases: listPurchasesTool,
  cancel_purchase: cancelPurchaseTool,
  customer_insights: customerInsights,
  product_performance: productPerformance,
  sales_trend: salesTrend,
  sales_funnel: salesFunnel,
  analytics_overview: analyticsOverviewTool,
  profit_overview: profitOverviewTool,
  explain_change: explainChangeTool,
  analytics_alerts: analyticsAlertsTool,
  // Loaded when called: its words (the market check's, D900) stay out of every admin page that reaches this map.
  market_check: async (...args: Parameters<typeof MarketCheckTool>) => (await import("./market-check-tool")).marketCheckTool(...args),
  // The market check's rivals (D900 M2), in the same module, loaded when called.
  list_rivals: async (...args: Parameters<typeof ListRivalsTool>) => (await import("./market-check-tool")).listRivalsTool(...args),
  read_rival_offer: async (...args: Parameters<typeof ReadRivalOfferTool>) => (await import("./market-check-tool")).readRivalOfferTool(...args),
  report_catalogue: reportCatalogueTool,
  run_report: runReportTool,
  save_report: saveReportTool,
  list_targets: listTargetsTool,
  set_target: setTargetTool,
  speed_report: speedReportTool,
  page_behaviour: pageBehaviourTool,
  version_behaviour: versionBehaviourTool,
  support_overview: supportOverviewTool,
  list_support_conversations: listSupportConversationsTool,
  work_overview: workOverviewTool,
  list_work_clients: listWorkClientsTool,
  list_work_assignments: listWorkAssignmentsTool,
  log_time: logTimeTool,
  issue_work_invoice: issueWorkInvoiceTool,
  // Expenses (D954), loaded when asked: Home and the assistant's pages carry none of Expenses.
  expenses_overview: async (...args: Parameters<typeof ExpensesOverviewTool>) => (await import("./expense-tools")).expensesOverviewTool(...args),
  list_expenses: async (...args: Parameters<typeof ListExpensesTool>) => (await import("./expense-tools")).listExpensesTool(...args),
  add_expense: async (...args: Parameters<typeof AddExpenseTool>) => (await import("./expense-tools")).addExpenseTool(...args),
  preview_order_change: previewOrderChangeTool,
  change_order: changeOrderTool,
  preview_exchange: previewExchangeTool,
  propose_exchange: proposeExchangeTool,
  process_exchange: processExchangeTool,
  send_replacement: sendReplacementTool,
  list_staff: listStaffTool,
  invite_staff: inviteStaffTool,
  change_staff_role: changeStaffRoleTool,
  remove_staff: removeStaffTool,
  billing_overview: billingOverviewTool,
  change_plan: changePlanTool,
  end_plan: endPlanTool,
  get_support_conversation: getSupportConversationTool,
  add_support_note: addSupportNoteTool,
  reply_to_support: replyToSupportTool,
  end_support_conversation: endSupportConversationTool,
  gift_card_overview: giftCardOverviewTool,
  // Loaded when called: the copy it reads reaches back into the imports, which reach this module (an import cycle at load time).
  shopify_move: async (...args: Parameters<typeof ShopifyMoveTool>) => (await import("./shopify-move-tool")).shopifyMoveTool(...args),
  reviews_overview: reviewsOverviewTool,
  issue_gift_card: issueGiftCardTool,
  list_broadcasts: listBroadcastsTool,
  draft_broadcast: draftBroadcastTool,
  send_broadcast: sendBroadcastTool,
  list_segments: listSegmentsTool,
  count_segment: countSegmentTool,
  save_segment: saveSegmentTool,
  list_price_lists: listPriceListsTool,
  tag_customer: tagCustomerTool,
  list_email_automations: listAutomationsTool,
  list_flows: listFlowsTool,
  // Loaded when called (D870 S1.4b): the adviser and the creator would put the AI's and the pictures' modules in every route that lists the tools.
  social_report: async (...args: Parameters<typeof SocialReportTool>) => (await import("./social-tools")).socialReportTool(...args),
  social_plan: async (...args: Parameters<typeof SocialPlanTool>) => (await import("./social-tools")).socialPlanTool(...args),
  write_social_posts: async (...args: Parameters<typeof WriteSocialPostsTool>) => (await import("./social-tools")).writeSocialPostsTool(...args),
  publish_social_post: async (...args: Parameters<typeof PublishSocialPostTool>) => (await import("./social-tools")).publishSocialPostTool(...args),
  start_flow: startFlowTool,
  create_flow: createFlowTool,
  change_flow: changeFlowTool,
  switch_email_automation: switchAutomationTool,
  write_email_automation: writeAutomationTool,
  write_cart_reminder: writeCartReminderTool,
  list_text_messages: listTextMessagesTool,
  draft_text_message: draftTextMessageTool,
  send_text_message: sendTextMessageTool,
  usage_and_limits: usageAndLimitsTool,
  list_domains: listDomainsTool,
  check_domain: checkDomainTool,
  search_domains: searchDomainsTool,
  buy_domain: buyDomainTool,
  renew_domain: renewDomainTool,
  set_domain_renewal: setDomainRenewalTool,
  list_dns_records: listDnsRecordsTool,
  change_dns: changeDnsTool,
  set_up_email: setUpEmailTool,
  verify_domain_for: verifyDomainForTool,
  undo_dns_change: undoDnsChangeTool,
  plan_domain_move: planDomainMoveTool,
  switch_nameservers: switchNameserversTool,
  start_dns_move_here: startDnsMoveHereTool,
  connect_domain: connectDomainTool,
  list_data_jobs: listDataJobsTool,
  explain_import_problems: explainImportProblemsTool,
  redirect_overview: redirectOverviewTool,
  add_redirect: addRedirectTool,
  search_merchandising: searchMerchandisingTool,
  market_price_rules: marketPriceRulesTool,
  set_market_price_rule: setMarketPriceRuleTool,
  customs_duties: customsDutiesTool,
  producer_registrations: producerRegistrationsTool,
  save_producer_registration: saveProducerRegistrationTool,
  list_blogs: listBlogsTool,
  blog_comments: blogCommentsTool,
  moderate_blog_comment: moderateBlogCommentTool,
  schedule_article: scheduleArticleTool,
  list_scheduled_changes: listScheduledChangesTool,
  schedule_site_change: scheduleSiteChangeTool,
  save_search_synonym: saveSearchSynonymTool,
  save_search_rule: saveSearchRuleTool,
  delete_search_merchandising: deleteSearchMerchandisingTool,
  list_content_types: listContentTypesTool,
  list_entries: listEntriesTool,
  get_entry: getEntryTool,
  save_entry: saveEntryTool,
  publish_entry: publishEntryTool,
  unpublish_entry: unpublishEntryTool,
  save_content_type: saveContentTypeTool,
  restock_suggestions: restockSuggestions,
  list_integrations: listIntegrationsTool,
  email_customer: emailCustomerTool,
  tell_customer_about_order: tellCustomerTool,
  carry_out_address_change: carryOutAddressChangeTool,
  resend_order_email: resendOrderEmailTool,
  set_stock: setStockTool,
  set_backorder: setBackorderTool,
  stock_levels: stockLevelsTool,
  stock_history: stockHistoryTool,
  list_transfers: listTransfersTool,
  list_purchase_orders: listPurchaseOrdersTool,
  receive_purchase_order: receivePurchaseOrderTool,
  create_purchase_order: createPurchaseOrderTool,
  list_supplier_orders: listSupplierOrdersTool,
  answer_supplier_order: answerSupplierOrderTool,
  owed_to_customers: owedToCustomersTool,
  list_report_schedules: listReportSchedulesTool,
  schedule_report: scheduleReportTool,
  list_customer_groups: listCustomerGroupsTool,
  set_customer_group: setCustomerGroupTool,
  list_creators: listCreatorsTool,
  booking_resources: bookingResourcesTool,
  decide_creator: decideCreatorTool,
  set_creator_rate: setCreatorRateTool,
  record_creator_payout: recordCreatorPayoutTool,
  set_price_list_prices: setPriceListPricesTool,
  set_price_list_buyers: setPriceListBuyersTool,
  set_working_hours: setWorkingHoursTool,
  list_loyalty_rewards: listLoyaltyRewardsTool,
  switch_loyalty_reward: switchLoyaltyRewardTool,
  save_loyalty_reward: saveLoyaltyRewardTool,
  set_price_list_scope: setPriceListScopeTool,
  set_price_list_breaks: setPriceListBreaksTool,
  set_price_list_rules: setPriceListRulesTool,
  create_transfer: createTransferTool,
  ai_usage: aiUsageTool,
  post_to_slack: postToSlackTool,
  list_experiments: listExperimentsTool,
  explain_results: explainResultsTool,
  suggest_experiments: suggestExperimentsTool,
  draft_experiment: draftExperimentTool,
  start_experiment: startExperimentTool,
  stop_experiment: stopExperimentTool,
  apply_winner: applyWinnerTool,
});

/**
 * Runs a tool for the store's owner, its arguments checked first. Gated
 * tools run here only once approved (`runApproved` in the assistant);
 * changes are written to the store's audit log.
 */
export async function runOwnerTool(ctx: OwnerToolContext, name: string, raw: unknown): Promise<unknown> {
  const tool = OWNER_TOOLS_BY_NAME[name];
  if (!tool) return fail(`There is no tool called ${name}.`);
  requireToolPermission(ctx, name);
  const input = readToolInput(tool, raw);
  if (!input.ok) return fail(`The arguments could not be read: ${input.problem}`);
  const result = await handlersOf()[name as OwnerToolName](ctx, input.input as never);
  if (tool.gate || AUDITED_UNGATED.has(name)) {
    // The catalogue tools' entries are the Products area's, the page tools' the Website's and the setup tools' the Settings' (D308), so a member who may read those sees them in the activity log.
    const area = PRODUCT_TOOLS.has(name)
      ? { area: "products" as const }
      : PAGE_TOOLS.has(name) || name === "make_theme_live"
        ? { area: "website" as const }
        : SETUP_TOOLS.has(name)
          ? { area: "settings" as const }
          : {};
    // A domain's registrant phone is a person's detail: never in the activity log (D315).
    const args = name === "buy_domain" ? { ...(input.input as Record<string, unknown>), phone: undefined } : (input.input as Record<string, unknown>);
    await audit(ctx.account.id, ctx.store.id, `store.assistant.${name}`, { args }, area);
  }
  return result;
}

/** Tools that change the store without a gate, written down all the same: a note on an order, products made or written for, pages built or changed (D308). */
const AUDITED_UNGATED = new Set(["draft_workflow", "add_order_note", "create_product", "write_product_texts", "build_page", "cancel_page_build", "edit_page", "draft_header_footer", "add_support_note", "end_support_conversation", "log_time", "add_expense"]);
const PRODUCT_TOOLS = new Set(["create_product", "update_product", "set_prices", "set_product_status", "write_product_texts", "update_category"]);
const PAGE_TOOLS = new Set(["build_page", "edit_page", "publish_page", "set_page_place", "save_menu", "set_header_footer", "draft_header_footer", "use_header_footer"]);

/**
 * Whether a gated tool needs the owner's yes for this call. Most always do; a catalogue tool of `GATED_WHEN_LIVE` only while its product is on
 * the site (D308): a draft is changed at once, as the owner would in the editor, and the activity log keeps it.
 */
export async function gateNeeded(store: Store, name: string, raw: unknown): Promise<boolean> {
  const tool = OWNER_TOOLS_BY_NAME[name];
  if (!tool?.gate) return false;
  const args = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  // A menu waits for a yes only while it is on the site, a setup change only once the store is open (D308).
  if (name === "save_menu") return menuGateNeeded({ store }, args);
  // A DNS change waits for a yes unless the store set DNS changes to automatic and it leaves email alone (D315 decision 5).
  if (DNS_RECORD_TOOLS.has(name)) return dnsGateNeeded({ account: { id: "", email: "", name: null, platformAdmin: false }, store }, name, args);
  if (SETUP_TOOLS.has(name)) return setupGateNeeded(store, name);
  if (!GATED_WHEN_LIVE.has(name)) return true;
  return productGateNeeded(store, args);
}
