import Link from "next/link";
import { after } from "next/server";
import { Suspense, type ReactNode } from "react";

import { adminViewAction } from "@/app/admin/(gated)/(owner)/account/shell-actions";
import { AdminFrame, MenuFooterLink } from "@/components/admin/admin-frame";
import { ExtensionBanner } from "@/components/admin/extension-banner";
import { GuideProvider } from "@/components/admin/guide/guide-provider";
import { AdminAccountMenu, ControlCenterLink, LevelSwitcher, PlaceName } from "@/components/admin/admin-shell-parts";
import { AdminTrail } from "@/components/admin/admin-trail";
import { AiManagerLauncher } from "@/components/admin/ai-manager-launcher";
import { AdminTextScope } from "@/components/admin/admin-text";
import { AdminViewProvider } from "@/components/admin/admin-view";
import { PageFinder } from "@/components/admin/page-finder";
import type { NavArea, NavItem } from "@/components/admin/store-admin-nav";
import { adminDate, PLATFORM_TIME_ZONE } from "@/lib/admin-date";
import { fillWords } from "@/lib/admin-fill";
import { adminLangOf } from "@/lib/admin-lang";
import { extensionBanners, readExtensionFacts } from "@/lib/extensions";
import { LEVEL_LAYOUTS } from "@/lib/admin-layouts";
import { featureOn } from "@/lib/store-features";
import { storeBase, storeHref, storeOrigins } from "@/lib/paths";
import { canOpenPath, permissionOfPath } from "@/lib/permissions";
import { keyAllowedWhenNotOpen, ownerMayReopen } from "@/lib/store-closure";
import { storeNav } from "@/lib/store-nav";
import { STARTING_CONTENT_HREF, demoStoreHref } from "@/lib/theme-admin-paths";
import { areaTexts } from "@/lib/admin-area";
import { ANSWER_WORDS } from "@/lib/admin-words/answer";
import { ASSISTANT_BAR_WORDS } from "@/lib/admin-words/assistant-bar";
import { SHELL_WORDS } from "@/lib/admin-words/shell";
import { storeShellReads } from "@/server/admin-screens";
import { holderOf } from "@/server/auth";
import { noteFirstRequest } from "@/server/instance-start";
import { memberCan, requireMemberAny } from "@/server/permissions";
import { ensureStorePaymentMethods, ensureTestAccount, needsMethodsCheck, needsTestAccountCheck, requestIp } from "@/server/connect";

import {
  assistantHearAction,
  decideApprovalAction,
  deleteConversationAction,
  loadConversationAction,
  rateAnswerAction,
  undoChangeAction,
  startAssistantAction,
  pageHereAction,
  saveSkillAction,
} from "./assistant/actions";
import { findStorePagesAction } from "./finder-actions";

/**
 * Tools drawn in the `workspace` layout (D230): the page editor (a page's own address, or a new page, D53) and the media library use the
 * whole width beside a narrowed rail, without the section's sidebar, as does a checklist shown as a board (D1040); the support inbox too,
 * with its section's pages in the top bar.
 */
const FULL_WIDTH = String.raw`^/admin/[^/]+/((pages|articles|product-layouts|headers|footers)/(new|[0-9a-f-]{36})|media|analytics/recordings/[0-9a-f-]{36}|checklists/[0-9a-f-]{36}/board)$`;
const INBOX = String.raw`^/admin/[^/]+/support$`;

/** The setup wizard is drawn in the `focus` layout (D229): one step at a time, nothing of the store's navigation beside it. */
const SETUP = String.raw`^/admin/[^/]+/setup(/|$)`;

/**
 * A store's admin (D39, D107, D147): the shared admin shell, with the store's
 * sections as tabs with icons, each section's own pages in its sidebar (the
 * slide-out menu on phones) and the whole width of the screen to work in, as
 * the platform's (D144). The level switcher takes the person to any other
 * store, the control center or the platform; with one store and nowhere else
 * to go the store's name stands alone (D938). The top bar holds three things:
 * the page finder, the AI manager and the account menu. Drawn in the `rail` layout
 * (docs/admin-style.md 6.3): the sections are the rail's icons.
 */
export default async function StoreAdminLayout({ children, params }: LayoutProps<"/admin/[store]">) {
  const member = await requireMemberAny((await params).store);
  noteFirstRequest("admin", after);
  const { account, store, role } = member;
  const isOwner = memberCan(member, "owner");
  // In test mode, Kaizen sets up the store's test Stripe account itself, after
  // the page is sent, so test purchases work without any setup (D20).
  // A store that is not open (D171) gets no Stripe set-up from a visit to its admin, nor does a store template (D175), which takes no orders.
  // A website (D178 step 5: the online shop off) takes no payments, so neither is set up.
  const selling = featureOn(store, "shop");
  // Asked once per server instance while the account is active and the methods are settled (bloat review step 2.32): a settled store
  // costs no statement after the response.
  if (store.status === "active" && !store.starter && store.paymentsTest && selling) {
    if (needsTestAccountCheck(store.id)) {
      const ip = await requestIp();
      after(() => ensureTestAccount(store.id, account.id, ip));
    }
  }
  // Payment methods added to Kaizen since the store's accounts were made (D23).
  if (store.status === "active" && selling && needsMethodsCheck(store.id)) after(() => ensureStorePaymentMethods(store.id));
  const { stores, waiting, starter, trialPaused } = await storeShellReads(member);

  const base = `/admin/${store.slug}`;
  // The store's sections (D147): a tab each with its own sidebar, none for Home. The AI manager is in the header.
  // Only what the member can open (wave 1, 1f): their role's areas, and no page that would be a 404.
  const holder = holderOf(member);
  // A store that is not open (suspended or closed, D171) offers only what a member may still do there: its orders, customers and analytics.
  const open = store.status === "active";
  // A workspace (D748 E7) offers only its own areas: no orders, products, website or bookings, and no storefront to view.
  const canOpen = (path: string) => canOpenPath(holder, path, store.workspace) && (open || keyAllowedWhenNotOpen(permissionOfPath(path, "read")));
  const lang = adminLangOf(account.adminLocale);
  // A paid extension in its grace period or read-only (D748 E5): the frame says so on its pages.
  const banners = extensionBanners(readExtensionFacts(store.extensionFacts), new Date());
  const w = SHELL_WORDS[lang];
  const { tabs, areas }: { tabs: NavItem[]; areas: NavArea[] } = storeNav(base, store, canOpen, { support: waiting });
  // Guide (D909): its record, places and words come from its own route once the screen is drawn; it keeps quiet where the frame draws no
  // rail or a narrow one (the setup wizard, the workspace tools). A sandbox store (`/try`) has no record to keep.
  const guide = !store.sandbox;
  const guided = (frame: ReactNode) => (
    <>
      {frame}
      {guide && <GuideProvider level={store.slug} />}
    </>
  );
  // With one store the rail's logo is its Home (D938); with more it is the way to all of them.
  const oneStore = stores.length === 1 && stores[0].slug === store.slug;
  // Basic or Advanced (D454): the person's own, around the whole frame, so the sidebar, the phone's menu and the pages of cards follow it.
  return (
    <AdminViewProvider saved={account.adminView ?? "basic"} save={adminViewAction}>
      {guided(
      <AdminFrame
        layout={LEVEL_LAYOUTS.store}
        lang={lang}
        home={oneStore ? { href: base, label: store.name } : { href: "/admin", label: w.store.homeLabel }}
        before={<AdminTrail storeSlug={store.slug} storeOrigins={storeOrigins(store.slug)} />}
        switcher={
          <>
            <Suspense fallback={<PlaceName name={store.name} />}>
              <LevelSwitcher account={account} level="store" label={store.name} currentSlug={store.slug} />
            </Suspense>
            {/* The way to the storefront sits with the store's name (D938): where the store is, not among the tools. */}
            {!store.workspace && (
              <Link
                href={storeHref(store.slug, storeBase(store.slug))}
                prefetch={false}
                className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-pill px-3 text-sm text-ink-2 hover:bg-sunken hover:text-ink"
              >
                <span className="sr-only sm:not-sr-only">{w.store.viewStore}</span>
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 5h5v5M19 5l-8 8M10 5H5v14h14v-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            )}
          </>
        }
        actions={
          <>
            {/* The page finder (round 1): any page by name, ⌘K; and the store's records, or a question for the AI manager (ecosystem plan E2.2, D713). */}
            <PageFinder find={findStorePagesAction.bind(null, store.slug)} words={{ ...w.finder, placeholder: w.finder.placeholderRecords, hint: w.finder.hintRecords }} />
            {/* The AI manager (D103), from every page of the store's admin, for owners. */}
            {isOwner && open && (
              <AdminTextScope texts={areaTexts(lang, { assistantBar: ASSISTANT_BAR_WORDS, assistantAnswer: ANSWER_WORDS })}>
                <AiManagerLauncher
                  area="store"
                  noticePlace={store.id}
                  base={`${base}/assistant`}
                  siteName={store.name}
                  settingsHref={`${base}/settings/ai`}
                  start={startAssistantAction.bind(null, store.slug)}
                  actions={{
                    decide: decideApprovalAction.bind(null, store.slug),
                    remove: deleteConversationAction.bind(null, store.slug),
                    load: loadConversationAction.bind(null, store.slug),
                    rate: rateAnswerAction.bind(null, store.slug),
                    undo: undoChangeAction.bind(null, store.slug),
                    hear: assistantHearAction.bind(null, store.slug),
                    saveSkill: saveSkillAction.bind(null, store.slug),
                    pageHere: pageHereAction.bind(null, store.slug),
                  }}
                />
              </AdminTextScope>
            )}
          </>
        }
        account={<AdminAccountMenu account={account} role={member.roleName ?? (member.kind === "collaborator" ? "collaborator" : role)} />}
        tabs={tabs}
        groups={[]}
        areas={areas}
        wide
        tabsLabel={w.levels.storeSections}
        menuTitle={<span className="font-medium">{store.name}</span>}
        menuFooter={
          <>
            <Suspense fallback={null}>
              <ControlCenterLink account={account} label={w.levels.controlCenter} />
            </Suspense>
            <MenuFooterLink href="/admin/stores">{w.store.allYourStores}</MenuFooterLink>
            {account.platformAdmin && <MenuFooterLink href="/admin/platform">{w.levels.platform}</MenuFooterLink>}
            <MenuFooterLink href="/admin/account">{w.store.yourAccount}</MenuFooterLink>
          </>
        }
        fullWidth={FULL_WIDTH}
        workspaceLinks={INBOX}
        focus={{ pattern: SETUP, back: { href: base, label: w.store.leaveSetup }, title: fillWords(w.store.settingUp, { name: store.name }) }}
      >
        {store.starter && starter?.kind === "demo" && (
          <div role="status" className="mb-4 rounded-panel bg-sunken p-4 text-sm">
            <p className="font-medium">{starter.published ? w.store.demoLive : w.store.demoNotPublished}</p>
            <p className="text-muted">
              {starter.published ? w.store.demoLiveText : w.store.demoDraftText} {w.store.demoRules}
              {account.platformAdmin && (
                <>
                  {" "}
                  <Link href={demoStoreHref(starter.id)} className="font-medium underline underline-offset-2">
                    {w.store.itsPage}
                  </Link>
                </>
              )}
            </p>
          </div>
        )}
        {store.starter && starter?.kind !== "demo" && (
          <div role="status" className="mb-4 rounded-panel bg-sunken p-4 text-sm">
            <p className="font-medium">{w.store.startingContent}</p>
            <p className="text-muted">
              {w.store.startingContentText}
              {account.platformAdmin && (
                <>
                  {" "}
                  <Link href={starter ? demoStoreHref(starter.id) : STARTING_CONTENT_HREF} className="font-medium underline underline-offset-2">
                    {w.store.itsPage}
                  </Link>
                </>
              )}
            </p>
          </div>
        )}
        {trialPaused && (
          <div role="status" className="mb-4 rounded-panel bg-sunken p-4 text-sm">
            <p className="font-medium">{trialPaused === "plan" ? w.store.planEnded : w.store.trialEnded}</p>
            <p className="text-muted">
              {trialPaused === "plan" ? w.store.planEndedText : w.store.trialEndedText}
              {memberCan(member, "billing:write") && (
                <>
                  {" "}
                  <Link href={`${base}/billing`} className="font-medium underline underline-offset-2">
                    {w.store.choosePlan}
                  </Link>
                </>
              )}
            </p>
          </div>
        )}
        {!open && (
          <div role="status" className="mb-4 rounded-panel bg-sunken p-4 text-sm">
            <p className="font-medium">{store.status === "suspended" ? w.store.suspended : w.store.closed}</p>
            <p className="text-muted">
              {store.status === "suspended" ? w.store.suspendedText : w.store.closedText}
              {isOwner && store.status === "closed" && (
                <>
                  {" "}
                  <Link href={`${base}/settings/close`} className="font-medium underline underline-offset-2">
                    {ownerMayReopen(store.status, store.closedAt ? new Date(store.closedAt) : null, new Date()) ? w.store.reopen : w.store.aboutReopening}
                  </Link>
                </>
              )}
            </p>
          </div>
        )}
        {banners.length > 0 && <ExtensionBanner banners={banners.map((b) => ({ extension: b.extension, state: b.state, untilDay: adminDate(PLATFORM_TIME_ZONE, b.until, "long", lang) }))} owner={isOwner} />}
        {children}
      </AdminFrame>,
      )}
    </AdminViewProvider>
  );
}
