import "server-only";

/**
 * The dispatcher's jobs (`/api/cron/cart-reminders`, every five minutes), in the order they run, each kept in `commerce.cron_jobs` as
 * `dispatcher.{name}` in kebab case: the key is the job's row, so never rename one. They live here, not in the route, so a test can run
 * each one (bloat review step 1.10, `src/server/query-budget.int.test.ts`). Every job is loaded when it runs (import()), so the route lists
 * none of their code at start and a job's words or imports no longer press on the api chunk budget (D915; incident a55fd618). Keep a new
 * job in that form: `name: async () => (await import("@/server/x")).fn()`.
 */
export const DISPATCHER_JOBS = {
  carts: async () => (await import("@/server/cart-reminders")).sendDueCartReminders(),
  plans: async () => (await import("@/server/plan-reminders")).sendDuePlanReminders(),
  bookings: async () => (await import("@/server/shopper-emails")).sendDueBookingReminders(),
  // Courses' lessons that open over time (D1016): from seven in each store's time, one email a learner a day about that day's lessons.
  courseOpenings: async () => (await import("@/server/course-openings")).sendCourseOpenings(),
  calendars: async () => (await import("@/server/calendar-sync")).syncDueFeeds(),
  commissions: async () => (await import("@/server/host-payments")).payHostCommissions(),
  // An AI reads the notices still waiting and checks new and changed listings (D411 part 2); a person decides every one.
  contentModeration: async () => (await import("@/server/content-moderation")).runContentModeration(),
  // AI pictures made before their files were marked get IPTC's digital source type in their XMP (AI Act Art. 50(2)), ten a run.
  aiPictureMarks: async () => (await import("@/server/ai-picture-marks")).markAiPictures(),
  // Hourly inside (the first five minutes of the hour); the other runs return at once.
  embeddings: async () => (await import("@/server/embeddings")).refreshEmbeddings(),
  knowledge: async () => (await import("@/server/knowledge")).refreshKnowledge(),
  // Chat widgets' websites (D583): a few due sites listed, then a few dozen due pages read into the knowledge base, within two minutes.
  widgetSites: async () => (await import("@/server/site-crawl")).crawlWidgetSites(),
  // The docs' search index (D443): rewritten when this deployment's articles or contracts differ from the fingerprint stored, then rows
  // given vectors by the platform's AI where it has an embedding model; reads older than 90 days and misses unseen for 180 forgotten (the counts are pruned by the daily run).
  docsIndex: async () => (await import("@/server/docs-search")).refreshDocsIndex(),
  // Kaizena Flow's own customers (D467): its owners and applicants kept as customers of its own store, with their tags and sign-up deals.
  houseCustomers: async () => (await import("@/server/house-customers")).syncHouseCustomers(),
  // Owners guided from trial to plan (M4.5, D886): each store's due step, once, to its first owner who has not turned them off.
  ownerJourney: async () => (await import("@/server/owner-journey")).sendOwnerJourney(),
  media: async () => (await import("@/server/media-library")).refreshMediaEmbeddings(),
  altTexts: async () => (await import("@/server/alt-texts")).refreshAltTexts(),
  // What a product's page shows of its standard category (bloat review step 2.23): derived for products whose words are missing or from an
  // older release (a copied store's, a new taxonomy release), up to 200 a run; an idle run is one statement. The route refreshes their catalogues.
  standardShown: async () => (await import("@/server/product-taxonomy")).refreshStandardShown(200),
  deliveries: async () => (await import("@/server/standing-orders")).prepareDueDeliveries(),
  recurring: async () => (await import("@/server/work-recurring")).prepareDueRecurringWork(),
  // Tripletex (D453): the issued invoices and credit notes of stores whose connection is on, booked as vouchers, within 40 seconds.
  tripletex: async () => (await import("@/server/tripletex-sync")).syncDueTripletex(),
  // E-invoices (B1, D463): documents issued to businesses in the last two days looked at once, the buyer asked of the Peppol network, and
  // those it receives handed to the access point (Recommand, D1042) for a seller registered there; otherwise marked waiting, gone by email.
  einvoices: async () => (await import("@/server/einvoice-sending")).runEinvoiceSending(),
  activities: async () => (await import("@/server/activities")).runActivityPushes(),
  // A task's person told by email that it is theirs (D904 P8.3d): tasks given by someone else, two minutes settled, one email a person a run.
  // Loaded when it runs (import()): its emails' words and builders stay out of this route's chunks (the api chunk budget).
  projectsAssigned: async () => (await import("@/server/projects-notices")).runTaskAssignedEmails(),
  // Reminders on tasks and lists (D903 P4.3): those whose time has come, by email and on the person's devices; a repeating one moved on.
  projectsReminders: async () => (await import("@/server/projects-notices")).runTaskReminders(),
  // A change of the business behind a store (D473) taking effect on its day, and the store drawn again with its new details.
  businessChanges: async () => (await import("@/server/business-change")).runBusinessChanges(),
  // Moving in from Pipedrive (D477): a check or an import the owner left goes on, page by page, within 40 seconds.
  pipedrive: async () => (await import("@/server/pipedrive")).runPipedriveMoves(),
  // Our own ledger (D478): the documents each store issued since its books opened, posted once, within 40 seconds.
  ledger: async () => (await import("@/server/ledger")).runLedgerPosting(),
  // Kaizena Flow's own money (D508): its live sales, credit notes and Stripe payouts posted into the books the platform names, within 30 seconds.
  platformBooks: async () => (await import("@/server/platform-books")).runPlatformBooks(),
  // The platform's morning briefing (D513): at seven in Oslo, daily or on Mondays, once a period, to its owners and finance.
  platformBriefing: async () => (await import("@/server/platform-briefing")).sendPlatformBriefing(),
  // The incident log (D895): claims past their time released and quiet fixes done each run; from seven in Oslo, once a day, old entries pruned.
  incidents: async () => (await import("@/server/incident-jobs")).runIncidentJobs(),
  // Fiken (D460): the same for stores whose Fiken connection is on, booked as sales (Annet salg), within 40 seconds.
  fiken: async () => (await import("@/server/fiken-sync")).syncDueFiken(),
  // inRiver (D925 step 5): each mapped store's products kept in step every 15 minutes, as the owner who connected it.
  inriver: async () => (await import("@/server/inriver-copy")).syncDueInriver(),
  // The AI's single-use cards (D599): each open card's charges read, and the card closed once charged or out of time.
  agentPurchases: async () => (await import("@/server/agent-purchases")).syncAgentPurchases(),
  storeCopies: async () => (await import("@/server/store-copy")).runStoreCopies(),
  bonus: async () => (await import("@/server/bonus")).runBonusJobs(),
  affiliates: async () => (await import("@/server/affiliate-emails")).runAffiliateJobs(),
  // Instagram feeds (D560, never throws): tokens refreshed before their 60 days run out, and each account's posts read again hourly.
  instagram: async () => (await import("@/server/instagram")).refreshInstagramFeeds(),
  // How each connected Instagram account's own posts did (D870 S1.2): read once a day for accounts that granted the figures, ten a run.
  socialInsights: async () => (await import("@/server/social-insights")).refreshSocialInsights(),
  // How each store's Facebook Page's own posts did (D870 S1.2b): read once a day for each chosen Page, ten a run.
  facebookInsights: async () => (await import("@/server/facebook-pages")).refreshFacebookInsights(),
  // The social media adviser's weekly review (D870 S1.5): from Monday 08:00 in each store's time, once a week, to who asked the adviser lately.
  socialReviews: async () => (await import("@/server/social-review")).sendSocialReviews(),
  // The posting queue (D870 S3.2): approved posts whose moment has come, published as who queued them, ten a run. Loaded when it runs, so
  // the dispatcher's route does not carry the publishing code (route budget).
  socialQueue: async () => (await import("@/server/social-queue-run")).runSocialQueue(),
  experiments: async () => (await import("@/server/experiment-jobs")).runExperimentJobs(),
  returns: async () => (await import("@/server/return-jobs")).runReturnJobs(),
  invoices: async () => (await import("@/server/invoice-issue")).invoiceJobs(),
  // Contracts (D695, D795): expiry, reminders, codes and retention.
  contracts: async () => (await import("@/server/contract-upkeep")).runContractUpkeep(),
  // The PDF route (Chromium) asked only while an invoice, a credit note or a signed contract waits for its PDF (D807).
  documentPdfs: async () => (await import("@/server/document-pdf-ask")).runDocumentPdfAsk(),
  // A Shopify move due now starts, a running one goes on (D445 step 7a); before the imports it hands work to.
  shopMoves: async () => (await import("@/server/shopify-move")).runDueMoves(),
  dataJobs: async () => (await import("@/server/data-jobs")).runDataJobs(),
  lowStock: async () => (await import("@/server/stock-alerts")).sendLowStockNotices(),
  // Drop shipping (D551): supplier orders made for paid orders' supplier lines, and those whose wait is over emailed to their suppliers.
  supplierOrders: async () => (await import("@/server/supplier-orders")).runSupplierOrders(),
  // eBay as a sales channel (D555): each connected store's new eBay orders fetched (drawing its stock) and its listings sent, ten stores a run.
  ebay: async () => (await import("@/server/ebay")).runEbayJobs(),
  // SMS marketing (D565): checkout consents whose order was paid become subscriptions, and texts whose recipient's hours have come are sent.
  sms: async () => (await import("@/server/sms")).runSms({ deadline: Date.now() + 120_000 }),
  draftExpiry: async () => (await import("@/server/draft-orders")).expireDrafts(),
  // Showroom auctions (D1061): lots whose bidding ended settled (the winner's order, their kept card charged or a pay link sent), and lots
  // waiting for payment marked sold or let go as their order is paid or runs out.
  auctions: async () => (await import("@/server/auction-settle")).settleAuctions(),
  // Company orders (D321 C.2) that waited for approval, or for payment after it, longer than the window: cancelled, their stock let go.
  approvalExpiry: async () => (await import("@/server/company-approvals")).expireApprovals(),
  autoArchive: async () => (await import("@/server/order-archive")).archiveFinishedOrders(),
  // Order changes whose pay link ran out (D174): sessions closed first, a change paid in the last minute applied, the held units released.
  editExpiry: async () => (await import("@/server/order-edits")).expireOrderEdits(),
  // Support (D216): conversations with the AI that nobody has written in for the desk's time end, so their period begins.
  supportIdle: async () => (await import("@/server/support")).endIdleConversations(),
  // The docs guide (D444): its conversations end as the platform chat's do, after Kaizena Flow's desk's time without a message.
  docsGuideIdle: async () => (await import("@/server/docs-guide-store")).endIdleGuideConversations(),
  // Support (D216, step 7): the summaries of ended conversations not yet written, each tried again until it is done or failed.
  supportSummaries: async () => (await import("@/server/support-summary")).summarisePending(),
  // Support (D216, step 10): proposals nobody confirmed in time are marked expired.
  supportActions: async () => (await import("@/server/support-actions")).expireActions(),
  // Notifications (D238): parcels followed at their carriers, and the staff summaries that are due.
  tracking: async () => (await import("@/server/shipment-tracking")).pollTracking(),
  summaries: async () => (await import("@/server/staff-alerts")).sendDueSummaries(),
  // Analytics alerts by email (D348): once a store day after 20:00, each alert once, to the staff chosen for them.
  analyticsAlerts: async () => (await import("@/server/staff-alerts")).sendAnalyticsAlertEmails(),
  // Payments (D288): what a captured Stripe payment was, for any the reply missed, and disputes whose evidence is due within three days.
  payments: async () => (await import("@/server/payment-disputes")).runPaymentJobs(),
  // Kaizena Flow's Stripe endpoints kept at the site's own address: Stripe follows no redirect (consolidation, 29 October 2026).
  stripeWebhooks: async () => (await import("@/server/stripe-endpoints")).keepStripeWebhooksCurrent(),
  // Live drills (D406): a requested run of a test-mode store's money paths (refunds, marking sent, payment facts, webhooks), its results kept.
  liveDrills: async () => (await import("@/server/live-drills")).runLiveDrills(),
  // Free trials' ends (D420): an open store whose trial ended with no plan made private, and made public again once a plan starts.
  trials: async () => (await import("@/server/store-trial")).settleTrials(),
  // The page builder's sandboxes (D457) past their time ended (the pass stops working and the store is closed), and what was in ended
  // ones deleted, their stores left as bare tombstones.
  sandboxes: async () => (await import("@/server/sandbox")).sandboxJob(),
  // Self-hosted fonts (D59): files not yet looked at cut to the weights their families are installed in, under the same name.
  fonts: async () => (await import("@/server/font-trim")).trimFontFiles(),
  // The AI manager's follow-ups (PSI AGT-04): a few due ones given back to it, in the asker's name, and the asker emailed.
  followUps: async () => (await import("@/server/follow-up-runner")).runFollowUps(),
  // Repeating checklist tasks (D903 P4.1): those whose next time came open again at the time after, their subtasks unticked, 500 a run.
  repeats: async () => (await import("@/server/projects-repeat")).rollOverDueTasks(),
  // Tasks the assistants hand each other (docs/assistants-together.md): one from Kaizen Life whose run never started run, Kaizen Life told
  // what it has not heard, and a task it never reported on given up.
  lifeHandoffs: async () => (await import("@/server/kaizen-life-handoffs")).runKaizenLifeHandoffs(),
  // The autopilot's daily digests and weekly reports (D309), to the people whose plans ran lately.
  autopilotReports: async () => (await import("@/server/autopilot-reports")).sendAutopilotReports(),
  // What the autopilot's changes moved (D418): once an hour, a few changes made two weeks or more ago measured on the figure each was meant to move.
  autopilotEffects: async () => (await import("@/server/autopilot-effects")).measureAutopilotEffects(),
  // Watch and roll back (docs/100-day-challenge.md F4): the autopilot's recent changes judged hourly, a clear fall undone.
  autopilotWatch: async () => (await import("@/server/autopilot-watch")).watchAutopilotChanges(),
  // The autopilot's tests of its own page changes (E4.1, D729): decided hourly by their verdicts, the change live only when it does better.
  autopilotTests: async () => (await import("@/server/autopilot-test-decider")).decideAutopilotTests(),
  // The autopilot's own AI budget (PSI AST-07): owners told once a month when it nears 80 % and again when it is spent.
  autopilotBudgets: async () => (await import("@/server/autopilot-settings")).sendAutopilotBudgetAlerts(),
  // The 100-day challenge's stall watch (docs/100-day-challenge.md A6): what holds a challenge store up, to the platform team at once.
  challengeStalls: async () => (await import("@/server/challenge-watch")).sendChallengeStallAlerts(),
  // What each challenge store's AI runs on, against what was seen last: a change after a deploy is logged on the challenge (F5).
  challengeVersions: async () => (await import("@/server/challenge-pin")).watchChallengeVersions(),
  // The Meta ad accounts' daily spend into the books (docs/100-day-challenge.md D2), each account every six hours.
  adSpend: async () => (await import("@/server/ad-accounts")).syncAllAdSpend(),
  // Vendors connected to Expenses (D957): Vercel's paid invoices kept in the books' inbox and Vercel's and Claude's spend so far, each
  // connection every six hours (minutes apart while invoices from before it was connected remain), ten connections a run.
  vendorBills: async () => (await import("@/server/vendor-bills")).syncVendorBills(),
  // Saved reports emailed on their schedules (D395), each once a store day.
  reportEmails: async () => (await import("@/server/report-schedules")).sendScheduledReports(),
  // The official legal texts the AI's legal pages rest on (D311): a few due reads, each source a week after its last good read.
  legalSources: async () => (await import("@/server/legal-sources")).readDueLegalSources(),
  // Legal pages the AI keeps (D311): stores with it on compared with their facts and the law daily, a write queued for each page that needs one.
  legalUpkeep: async () => (await import("@/server/legal-writer")).runLegalUpkeep(),
  // Legal pages the AI is writing (D311): what a press's own run did not finish and the upkeep's writes, a language at a time.
  legalWrites: async () => (await import("@/server/legal-writer")).runLegalWrites({}, 120_000),
  // Pages, articles, headers and footers to be published or put back, and themes to go live or back (D341, D340): what is due, in
  // the name of who scheduled it.
  schedules: async () => (await import("@/server/page-schedules")).runSchedules(),
  // Rivals' offers (D900 M3): a few read longer ago than RIVAL_WATCH_DAYS read again from their own pages, what moved kept on the offer.
  rivalWatch: async () => (await import("@/server/market-rivals")).watchRivals(),
  // The status page's checks (D360): each part measured, admins emailed once when one fails twice in a row.
  status: async () => (await import("@/server/status")).runStatusChecks(),
  // The domain watch (E4.2): a few active domains not asked for a day asked whether they still serve their store, and when one registered
  // elsewhere expires, for the Domains page's health and the domain alert.
  domainWatch: async () => (await import("@/server/domain-watch")).watchDomains(),
  // A rotation of the settings key (PSI SEC-06): while a previous key is set, a batch of secrets written again under the current one.
  secretRotation: async () => (await import("@/server/secret-rotation")).reencryptSecrets(),
  // The AI manager's calls nobody answered in seven days (PSI AGT-03): ended, never run.
  assistantApprovals: async () => (await (await import("@/server/owner-assistant")).expireAssistantApprovals()).length,
  // A VAT rate that begins or ends at a country's midnight (D379): the catalogue's cached labels refreshed then, not at the daily job's hour.
  vatLabels: async () => (await import("@/server/vat-admin")).refreshVatLabelsAtMidnight(),
  // Interface text added since (D436): once a night from 02:00 Oslo time, the texts the translated languages lack, by the platform's AI,
  // at most 300 a language; the day is claimed and the run kept as `daily.ui-translations`.
  uiTranslations: async () => (await import("@/server/ui-nightly")).runNightlyUiTranslations(),
  // Course lessons asked to be read aloud (D1001): read by Azure AI Speech in the EU and kept, one by one, taking none after two minutes.
  courseNarrations: async () => (await import("@/server/course-narration")).makeNarrations({ deadline: Date.now() + 150_000 }),
  // Course lessons asked to be presented (D1004): sent to Azure's avatar service in the EU, and the videos made since fetched and kept.
  coursePresenters: async () => (await import("@/server/course-presenter")).runPresenters({ deadline: Date.now() + 150_000 }),
  // Merges a finished recording's segments into one file: each Storage object is a Postgres row (D656).
  sealRecordings: async () => (await import("@/server/recordings")).sealRecordings({ deadline: Date.now() + 60_000 }),
} satisfies Record<string, () => Promise<unknown>>;
