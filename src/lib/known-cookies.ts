import { CONSENT_DAYS, type ConsentCategory, type TrackingSettings } from "./cookie-consent";
import { COOKIE_PATTERNS, type KnownCookieName } from "./cookie-patterns";
import type { FeatureId } from "./store-features";

type Texts = { en: string; nb: string; sv: string; da: string };

/** A cookie Kaizen knows: what sets it, why, and for how long (days; null while the browser is open). */
export type KnownCookie = {
  /** As shown: `cart_…` stands for every cookie of that kind. */
  name: string;
  /** Matches the cookie's real name. */
  pattern: RegExp;
  provider: string;
  category: ConsentCategory;
  days: number | null;
  purpose: Texts;
  /** Where it is set: Kaizen's site, stores, or both. */
  on: "platform" | "store" | "both";
  /** Set only by this tool, when switched on. */
  /** The tool (or any of the tools) that sets it. */
  tool?: keyof TrackingSettings | (keyof TrackingSettings)[];
  /** Set only in stores selling to both private shoppers and businesses (D63). */
  buyers?: boolean;
  /**
   * Set only while this store feature is on (D178): `siteCookies()` and the cookie page leave it out while the feature is off, even
   * when an earlier scan found it.
   */
  feature?: FeatureId;
  /** Set only on sites whose chat agent is on (D81). */
  chat?: boolean;
  /** Set only in stores that let visitors choose light or dark (D99). */
  colorMode?: boolean;
  /** Set only on sites with a modal that opens by itself and is not shown every time (D121). */
  modals?: boolean;
  /** Set only on sites whose published pages ask about a first visit (D933). */
  firstVisit?: boolean;
  /** Set only on sites with a published lock that lets readers open pages free each month (D990). */
  freeReads?: boolean;
  /** Set only on sites with a gift link to one of their pages that still works (D992). */
  gifts?: boolean;
  /** Set only on stores with a published page whose lock a plan or buying the page opens (D994). */
  paid?: boolean;
  /** Set only on Kaizen's site while its referral program is on (D131). */
  referrals?: boolean;
  /** Set only on a site offered in more than one language: Kaizena Flow's own (D312), a store with Several languages on (D479). */
  languages?: boolean;
  /** Set only in stores whose referral program (the affiliate program, D131) is on. */
  affiliate?: boolean;
  /** Set only in stores whose product recommendations are on (D139). */
  recommendations?: boolean;
  /** Set only in stores with a running A/B test (D148). */
  experiments?: boolean;
  /** Only in a store that records visits (D656): the recorder's items. */
  recordings?: boolean;
  /** Kept in the browser's storage, not as a cookie: a scan matches it among items of that kind (D656). */
  storage?: "local" | "session";
  /** Only in a store that counts visits and asks about statistics (D303 I3). */
  touch?: boolean;
  /** Only while the store is private (D339): its unlock pass. */
  private?: boolean;
  /**
   * Set only for signed-in staff, by something they press (D193): known, so a scan that meets it calls it necessary, but never part
   * of what a visitor's cookie page declares, as no visitor is given it.
   */
  staff?: boolean;
};

/**
 * The cookies Kaizen sets itself, and those of the tools it can load.
 * Descriptions are plain statements of fact; they are shown on each
 * site's cookie page and should be reviewed with the other legal texts.
 */
const DETAILS: Record<KnownCookieName, Omit<KnownCookie, "name" | "pattern" | "category">> = {
  "color_mode_…": {
    // In local storage, not a cookie: only once a visitor chooses light or dark (D99).
    provider: "Kaizena Flow",
    days: null,
    on: "store",
    colorMode: true,
    purpose: {
      en: "Remembers whether you chose light or dark colours for this store; kept in your browser until you choose again.",
      nb: "Husker om du valgte lyse eller mørke farger for denne butikken; lagres i nettleseren til du velger på nytt.",
      sv: "Kommer ihåg om du valde ljusa eller mörka färger för den här butiken; sparas i webbläsaren tills du väljer igen.",
      da: "Husker, om du valgte lyse eller mørke farver til denne butik; gemmes i din browser, indtil du vælger igen.",
    },
  },
  "kaizen_lang_…": {
    // A cookie, only once a visitor chooses a language in a store's language switcher (D479): the front door reads it to show them that
    // language again. Their own choice of how the store is shown, as light or dark above.
    provider: "Kaizena Flow",
    days: 365,
    on: "store",
    feature: "languages",
    languages: true,
    purpose: {
      en: "Remembers the language you chose for this store, so its front page opens in it next time; kept for a year or until you choose again.",
      nb: "Husker språket du valgte for denne butikken, slik at forsiden åpnes på det neste gang; lagres i ett år eller til du velger på nytt.",
      sv: "Kommer ihåg språket du valde för den här butiken, så att startsidan öppnas på det nästa gång; sparas i ett år eller tills du väljer igen.",
      da: "Husker det sprog, du valgte til denne butik, så forsiden åbner på det næste gang; gemmes i et år, eller indtil du vælger igen.",
    },
  },
  "kaizen_admin_color_mode": {
    // In local storage, not a cookie: set in Kaizen's admin by someone signed in who chooses light or dark (D99).
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    purpose: {
      en: "In Kaizena Flow's admin: remembers whether you chose light or dark colours, so pages open in them.",
      nb: "I Kaizena Flows administrasjon: husker om du valgte lyse eller mørke farger, så sidene åpnes med dem.",
      sv: "I Kaizena Flows administration: kommer ihåg om du valde ljusa eller mörka färger, så att sidorna öppnas med dem.",
      da: "I Kaizena Flows administration: husker, om du valgte lyse eller mørke farver, så siderne åbner med dem.",
    },
  },
  "kaizen_admin_scheme": {
    // In local storage, not a cookie: set in Kaizen's admin by someone signed in who chooses a colour scheme (D221).
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    purpose: {
      en: "In Kaizena Flow's admin: remembers the colour scheme you chose, so pages open in it.",
      nb: "I Kaizena Flows administrasjon: husker fargeskjemaet du valgte, så sidene åpnes med det.",
      sv: "I Kaizena Flows administration: kommer ihåg färgschemat du valde, så att sidorna öppnas med det.",
      da: "I Kaizena Flows administration: husker det farveskema, du valgte, så siderne åbner med det.",
    },
  },
  "kaizen_admin_lang": {
    // In local storage, not a cookie: set in Kaizen's admin for someone signed in, the language their account shows the admin in (D312 A0).
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    staff: true,
    purpose: {
      en: "In Kaizena Flow's admin: remembers the language your account shows the admin in, so pages open marked in it.",
      nb: "I Kaizena Flows administrasjon: husker språket kontoen din viser administrasjonen på, så sidene åpnes merket med det.",
      sv: "I Kaizena Flows administration: kommer ihåg språket ditt konto visar administrationen på, så att sidorna öppnas märkta med det.",
      da: "I Kaizena Flows administration: husker det sprog, din konto viser administrationen på, så siderne åbner mærket med det.",
    },
  },
  "kaizen-admin-shell-…": {
    // In Cache Storage, not a cookie: kept by the admin's service worker for someone signed in (D361), the offline page and the icon only.
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    staff: true,
    purpose: {
      en: "In Kaizena Flow's admin: keeps the page shown when you are offline, so the installed admin can say so. It holds none of your data.",
      nb: "I Kaizena Flows administrasjon: tar vare på siden som vises når du er frakoblet, så den installerte administrasjonen kan si fra. Den inneholder ingen av dine data.",
      sv: "I Kaizena Flows administration: sparar sidan som visas när du är offline, så att den installerade administrationen kan säga det. Den innehåller inga av dina uppgifter.",
      da: "I Kaizena Flows administration: gemmer den side, der vises, når du er offline, så den installerede administration kan sige det. Den indeholder ingen af dine data.",
    },
  },
  "kaizen-admin-pages-…": {
    // In Cache Storage, not a cookie (D946): copies of the admin pages someone signed in opened (orders, products, customers, invoices),
    // kept on their own device for 7 days to read offline; forgotten at sign-out and when another account signs in there.
    provider: "Kaizena Flow",
    days: 7,
    on: "platform",
    staff: true,
    purpose: {
      en: "In Kaizena Flow's admin: keeps the orders, products, customers and invoices you opened on this device for 7 days, so you can read them offline. Removed when you sign out.",
      nb: "I Kaizena Flows administrasjon: tar vare på ordrene, produktene, kundene og fakturaene du åpnet, på denne enheten i 7 dager, så du kan lese dem uten nett. Fjernes når du logger ut.",
      sv: "I Kaizena Flows administration: sparar de beställningar, produkter, kunder och fakturor du öppnade på den här enheten i 7 dagar, så att du kan läsa dem offline. Tas bort när du loggar ut.",
      da: "I Kaizena Flows administration: gemmer de ordrer, produkter, kunder og fakturaer, du åbnede, på denne enhed i 7 dage, så du kan læse dem offline. Fjernes, når du logger ud.",
    },
  },
  "kaizen-admin-static-…": {
    // In Cache Storage, not a cookie (D946): the admin's own script, style and font files the offline copies need. No one's data.
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    staff: true,
    purpose: {
      en: "In Kaizena Flow's admin: keeps the admin's own script, style and font files, so pages saved for offline reading open. It holds none of your data.",
      nb: "I Kaizena Flows administrasjon: tar vare på administrasjonens egne skript-, stil- og skriftfiler, så sider lagret for lesing uten nett kan åpnes. Den inneholder ingen av dine data.",
      sv: "I Kaizena Flows administration: sparar administrationens egna skript-, stil- och typsnittsfiler, så att sidor som sparats för läsning offline kan öppnas. Den innehåller inga av dina uppgifter.",
      da: "I Kaizena Flows administration: gemmer administrationens egne script-, stil- og skrifttypefiler, så sider gemt til offline-læsning kan åbnes. Den indeholder ingen af dine data.",
    },
  },
  "kaizen-admin-pictures-…": {
    // In Cache Storage, not a cookie (D946): the product pictures and team pictures the saved admin pages show, from the public storage
    // buckets only; forgotten with the saved pages.
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    staff: true,
    purpose: {
      en: "In Kaizena Flow's admin: keeps the product and team pictures the pages saved on this device show, so they appear offline. Removed when you sign out.",
      nb: "I Kaizena Flows administrasjon: tar vare på produkt- og teambildene som sidene lagret på denne enheten viser, så de vises uten nett. Fjernes når du logger ut.",
      sv: "I Kaizena Flows administration: sparar produkt- och teambilderna som sidorna som sparats på den här enheten visar, så att de syns offline. Tas bort när du loggar ut.",
      da: "I Kaizena Flows administration: gemmer de produkt- og teambilleder, som siderne gemt på denne enhed viser, så de vises offline. Fjernes, når du logger ud.",
    },
  },
  kaizen_native_launch: {
    // In the phone app's session storage, not a cookie (D908): the last address handed to the app, so a sign-in link is opened once and
    // never spent twice. Only inside the app; gone when it closes.
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    staff: true,
    purpose: {
      en: "In Kaizena Flow's phone app: remembers the last link the app was opened with, so it is opened once. Gone when the app closes.",
      nb: "I Kaizena Flows mobilapp: husker den siste lenken appen ble åpnet med, så den åpnes én gang. Forsvinner når appen lukkes.",
      sv: "I Kaizena Flows mobilapp: kommer ihåg den senaste länken som appen öppnades med, så att den öppnas en gång. Försvinner när appen stängs.",
      da: "I Kaizena Flows mobilapp: husker det seneste link, appen blev åbnet med, så det åbnes én gang. Forsvinder, når appen lukkes.",
    },
  },
  "kaizen_admin_rail": {
    // In local storage, not a cookie: set in Kaizen's admin by someone signed in who shows the rail's names (D262).
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    staff: true,
    purpose: {
      en: "In Kaizena Flow's admin: remembers that you chose to see the sections' names beside their icons.",
      nb: "I Kaizena Flows administrasjon: husker at du valgte å se navnene på seksjonene ved siden av ikonene.",
      sv: "I Kaizena Flows administration: kommer ihåg att du valde att se avsnittens namn bredvid ikonerna.",
      da: "I Kaizena Flows administration: husker, at du valgte at se afsnittenes navne ved siden af ikonerne.",
    },
  },
  "kaizen_admin_builder_…": {
    // In local storage, not a cookie: set in the admin's page builder by someone signed in who folds a sidebar or drags its edge, or the CSS panel's (D125, D262, D394).
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    staff: true,
    purpose: {
      en: "In Kaizena Flow's page builder: remembers whether you folded a sidebar away and how wide you made it and the CSS panel.",
      nb: "I Kaizena Flows sidebygger: husker om du skjulte et sidepanel og hvor bredt du gjorde det og CSS-panelet.",
      sv: "I Kaizena Flows sidbyggare: kommer ihåg om du fällde ihop en sidopanel och hur bred du gjorde den och CSS-panelen.",
      da: "I Kaizena Flows sidebygger: husker, om du foldede et sidepanel sammen, og hvor bredt du gjorde det og CSS-panelet.",
    },
  },
  "kaizen_site_css_panel": {
    // In local storage, not a cookie: set on the live site by signed-in staff who move or resize the Custom CSS panel (D394).
    provider: "Kaizena Flow",
    days: null,
    on: "both",
    staff: true,
    purpose: {
      en: "For a site's own signed-in staff: remembers where you moved the Custom CSS panel and how big you made it.",
      nb: "For nettstedets egne innloggede ansatte: husker hvor du flyttet panelet for egen CSS og hvor stort du gjorde det.",
      sv: "För webbplatsens egna inloggade medarbetare: kommer ihåg var du flyttade panelen för egen CSS och hur stor du gjorde den.",
      da: "For webstedets egne loggede ansatte: husker, hvor du flyttede panelet til egen CSS, og hvor stort du gjorde det.",
    },
  },
  "kaizen_chat": {
    // In the tab's session storage, not a cookie: only once a visitor writes to the chat agent (D81).
    provider: "Kaizena Flow",
    days: null,
    on: "both",
    chat: true,
    purpose: {
      // legal: needs review (D216, docs/support.md 8).
      en: "Remembers which chat conversation is yours and a copy of it while you move between pages; gone when you close the tab. The conversation itself is kept by the site for a limited time.",
      nb: "Husker hvilken chatsamtale som er din og en kopi av den mens du går mellom sidene; forsvinner når du lukker fanen. Selve samtalen lagres av nettstedet en begrenset tid.",
      sv: "Kommer ihåg vilken chattkonversation som är din och en kopia av den medan du går mellan sidorna; försvinner när du stänger fliken. Själva konversationen sparas av webbplatsen en begränsad tid.",
      da: "Husker, hvilken chatsamtale der er din, og en kopi af den, mens du går mellem siderne; forsvinder, når du lukker fanen. Selve samtalen gemmes af webstedet i en begrænset tid.",
    },
  },
  "kaizen_rec": {
    // In the tab's session storage, not a cookie: only on a store whose recommendations are on, and only what the visitor does in this tab (D139).
    provider: "Kaizena Flow",
    days: null,
    on: "store",
    recommendations: true,
    // The online shop's (D178 step 5): a website sets none of it.
    feature: "shop",
    purpose: {
      en: "Remembers in this tab which products you looked at, what you searched for and which recommended products you opened, so the store can suggest products that suit you; gone when you close the tab, never joined to who you are.",
      nb: "Husker i denne fanen hvilke produkter du så på, hva du søkte etter og hvilke anbefalte produkter du åpnet, slik at butikken kan foreslå produkter som passer deg; forsvinner når du lukker fanen og kobles aldri til hvem du er.",
      sv: "Kommer ihåg i den här fliken vilka produkter du tittade på, vad du sökte efter och vilka rekommenderade produkter du öppnade, så att butiken kan föreslå produkter som passar dig; försvinner när du stänger fliken och kopplas aldrig till vem du är.",
      da: "Husker i denne fane, hvilke produkter du så på, hvad du søgte efter, og hvilke anbefalede produkter du åbnede, så butikken kan foreslå produkter, der passer til dig; forsvinder, når du lukker fanen, og knyttes aldrig til, hvem du er.",
    },
  },
  "kaizen_touch_…": {
    // Only in a store that counts visits and already asks about statistics, once a visitor has allowed it (D303 I3).
    provider: "Kaizena Flow",
    days: 30,
    on: "store",
    touch: true,
    purpose: {
      en: "Remembers where your first visit in the last 30 days came from (an ad, a search, another site), so the store can see which of its campaigns bring customers; no number that identifies you, never joined to who you are.",
      nb: "Husker hvor ditt første besøk de siste 30 dagene kom fra (en annonse, et søk, et annet nettsted), slik at butikken kan se hvilke kampanjer som gir kunder; ingen nummer som identifiserer deg, og kobles aldri til hvem du er.",
      sv: "Kommer ihåg var ditt första besök de senaste 30 dagarna kom från (en annons, en sökning, en annan webbplats), så att butiken kan se vilka kampanjer som ger kunder; inget nummer som identifierar dig, och kopplas aldrig till vem du är.",
      da: "Husker, hvor dit første besøg de seneste 30 dage kom fra (en annonce, en søgning, et andet websted), så butikken kan se, hvilke kampagner der giver kunder; intet nummer, der identificerer dig, og knyttes aldrig til, hvem du er.",
    },
  },
  "kaizen_ab_…": {
    // Two cookies and one item of session storage, only in a store with a running A/B test (D148) and only once a visitor has allowed statistics.
    provider: "Kaizena Flow",
    days: 90,
    on: "store",
    experiments: true,
    purpose: {
      en: "Remembers which version of a page the store is trying on you (an A/B test), by a random number that belongs to this store only, so you see the same version each time and the store can learn which works better; never joined to who you are.",
      nb: "Husker hvilken versjon av en side butikken prøver ut på deg (en A/B-test), med et tilfeldig tall som bare hører til denne butikken, slik at du ser samme versjon hver gang og butikken kan lære hva som fungerer best; kobles aldri til hvem du er.",
      sv: "Kommer ihåg vilken version av en sida butiken testar på dig (ett A/B-test), med ett slumptal som bara hör till den här butiken, så att du ser samma version varje gång och butiken kan lära sig vad som fungerar bäst; kopplas aldrig till vem du är.",
      da: "Husker, hvilken version af en side butikken afprøver på dig (en A/B-test), med et tilfældigt tal, der kun hører til denne butik, så du ser den samme version hver gang, og butikken kan lære, hvad der virker bedst; knyttes aldrig til, hvem du er.",
    },
  },
  "kaizen_ab_preview": {
    // Only in the browser of someone who opened a preview link of an A/B test's version the store shared with them (D148 phase 20).
    provider: "Kaizena Flow",
    days: 1,
    on: "store",
    experiments: true,
    purpose: {
      en: "Shows you the version of a page the store's preview link named, for a day; while it is there nothing about your visit is counted in the store's tests.",
      nb: "Viser deg versjonen av en side som butikkens forhåndsvisningslenke pekte på, i en dag; så lenge den er der, telles ingenting om besøket ditt i butikkens tester.",
      sv: "Visar dig den version av en sida som butikens förhandsgranskningslänk pekade på, i en dag; så länge den finns räknas inget om ditt besök i butikens tester.",
      da: "Viser dig den version af en side, som butikkens forhåndsvisningslink pegede på, i en dag; så længe den er der, tælles intet om dit besøg i butikkens tests.",
    },
  },
  "kaizen_replay_…": {
    // In the tab's session storage, only in a store that records visits and once a visitor allowed recordings (D656).
    provider: "Kaizena Flow",
    days: null,
    on: "store",
    recordings: true,
    storage: "session",
    purpose: {
      en: "A random number for this tab that ties a recording of your visit together; gone when you close the tab, never joined to who you are.",
      nb: "Et tilfeldig nummer for denne fanen som holder et opptak av besøket ditt sammen; forsvinner når du lukker fanen og kobles aldri til hvem du er.",
      sv: "Ett slumpat nummer för den här fliken som håller ihop en inspelning av ditt besök; försvinner när du stänger fliken och kopplas aldrig till vem du är.",
      da: "Et tilfældigt nummer for denne fane, der holder en optagelse af dit besøg sammen; forsvinder, når du lukker fanen, og knyttes aldrig til, hvem du er.",
    },
  },
  "kaizen_replay_ids_…": {
    // In local storage, only in a store that records visits and once a visitor allowed recordings (D656).
    provider: "Kaizena Flow",
    days: 31,
    on: "store",
    recordings: true,
    storage: "local",
    purpose: {
      en: "The numbers of the recordings this browser made in the last 31 days, so you can delete them; never sent anywhere else.",
      nb: "Numrene på opptakene denne nettleseren har laget de siste 31 dagene, slik at du kan slette dem; sendes aldri noe annet sted.",
      sv: "Numren på inspelningarna som den här webbläsaren har gjort de senaste 31 dagarna, så att du kan radera dem; skickas aldrig någon annanstans.",
      da: "Numrene på de optagelser, denne browser har lavet de seneste 31 dage, så du kan slette dem; sendes aldrig andre steder hen.",
    },
  },
  "kaizen_modal_…": {
    // In the tab's session storage or local storage, not a cookie: only once a visitor who allowed preferences closes a
    // pop-up (a modal in a page, D121) that opens by itself, and only for one shown once per visit or every so many days.
    provider: "Kaizena Flow",
    days: null,
    on: "both",
    modals: true,
    purpose: {
      en: "Remembers that you closed a pop-up window, so it does not open again straight away; kept until you close the tab, or for the number of days the site has chosen.",
      nb: "Husker at du lukket et popup-vindu, slik at det ikke åpnes igjen med en gang; lagres til du lukker fanen, eller i så mange dager nettstedet har valgt.",
      sv: "Kommer ihåg att du stängde ett popup-fönster, så att det inte öppnas igen direkt; sparas tills du stänger fliken eller så många dagar som webbplatsen har valt.",
      da: "Husker, at du lukkede et popup-vindue, så det ikke åbner igen med det samme; gemmes, til du lukker fanen, eller i det antal dage, webstedet har valgt.",
    },
  },
  "kaizen_visit_…": {
    // Only once a visitor allowed preferences, on a site whose published pages ask about a first visit (D933, `FirstVisitKeeper`).
    provider: "Kaizena Flow",
    // As long as a consent choice (`FIRST_VISIT_DAYS`, not imported here: the cookie list stays out of the pages' load).
    days: CONSENT_DAYS,
    on: "both",
    firstVisit: true,
    purpose: {
      en: "Remembers when this browser last opened a page here, to tell a first visit from a later one.",
      nb: "Husker når denne nettleseren sist åpnet en side her, for å skille et første besøk fra et senere.",
      sv: "Kommer ihåg när den här webbläsaren senast öppnade en sida här, för att skilja ett första besök från ett senare.",
      da: "Husker, hvornår denne browser sidst åbnede en side her, for at skelne et første besøg fra et senere.",
    },
  },
  "kaizen_free_…": {
    // Only once a visitor allowed preferences, on a site with a published lock that lets readers open pages free each month (D990).
    provider: "Kaizena Flow",
    // Past the end of a month (`FREE_READS_DAYS`, not imported here: the cookie list stays out of the pages' load).
    days: 32,
    on: "both",
    freeReads: true,
    purpose: {
      en: "Remembers which locked pages you opened free this month, so the site can count your free pages; it holds the month and short marks of the pages, nothing else.",
      nb: "Husker hvilke låste sider du har åpnet gratis denne måneden, slik at nettstedet kan telle dine gratis sider; den inneholder måneden og korte merker for sidene, ikke noe annet.",
      sv: "Kommer ihåg vilka låsta sidor du har öppnat gratis den här månaden, så att webbplatsen kan räkna dina gratis sidor; den innehåller månaden och korta märken för sidorna, inget annat.",
      da: "Husker, hvilke låste sider du har åbnet gratis denne måned, så webstedet kan tælle dine gratis sider; den indeholder måneden og korte mærker for siderne, intet andet.",
    },
  },
  "kaizen_lang_hint": {
    // In local storage, not a cookie: only once a visitor who allowed preferences closes the bar suggesting the site in their browser's
    // language (D312, `LanguageHint`); without that choice the bar is closed for the page view only.
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    languages: true,
    purpose: {
      en: "Remembers that you closed the suggestion to read Kaizena Flow's site in another language, so it is not shown again; kept in your browser until you clear it.",
      nb: "Husker at du lukket forslaget om å lese Kaizena Flows nettsted på et annet språk, slik at det ikke vises igjen; lagres i nettleseren til du sletter det.",
      sv: "Kommer ihåg att du stängde förslaget att läsa Kaizena Flows webbplats på ett annat språk, så att det inte visas igen; sparas i webbläsaren tills du rensar det.",
      da: "Husker, at du lukkede forslaget om at læse Kaizena Flows websted på et andet sprog, så det ikke vises igen; gemmes i browseren, til du sletter det.",
    },
  },
  "kaizen_ref": {
    // In a cookie, set by the sign-up page and only once a visitor who allowed marketing arrives by a referral link (D131).
    provider: "Kaizena Flow",
    days: 30,
    on: "platform",
    referrals: true,
    purpose: {
      en: "Remembers which Kaizena Flow store owner's referral link you came from, so they are credited if you ask for a store; kept for the number of days the referral program sets.",
      nb: "Husker hvilken Kaizena Flow-butikkeiers anbefalingslenke du kom fra, slik at vedkommende får æren hvis du ber om en butikk; lagres i så mange dager som anbefalingsprogrammet bestemmer.",
      sv: "Kommer ihåg vilken Kaizena Flow-butiksägares rekommendationslänk du kom från, så att hen krediteras om du ber om en butik; sparas i så många dagar som rekommendationsprogrammet bestämmer.",
      da: "Husker, hvilken Kaizena Flow-butiksejers anbefalingslink du kom fra, så vedkommende krediteres, hvis du beder om en butik; gemmes i det antal dage, anbefalingsprogrammet bestemmer.",
    },
  },
  "kaizen_aff_…": {
    // A cookie, written by the browser and only once a visitor has allowed marketing, in a store whose referral program
    // is on and only for a visitor who opened a friend's link (D131).
    provider: "Kaizena Flow",
    days: 90,
    on: "store",
    affiliate: true,
    feature: "referrals",
    purpose: {
      en: "Remembers which friend's referral link you came from, so the store can give you a welcome discount and thank them; the number of days is the store's choice, at most 90.",
      nb: "Husker hvilken venns tipslenke du kom fra, slik at butikken kan gi deg velkomstrabatt og takke vennen; antall dager bestemmer butikken, høyst 90.",
      sv: "Kommer ihåg vilken väns tipslänk du kom från, så att butiken kan ge dig välkomstrabatt och tacka vännen; antalet dagar bestämmer butiken, högst 90.",
      da: "Husker, hvilken vens anbefalingslink du kom fra, så butikken kan give dig velkomstrabat og takke vennen; antallet af dage bestemmer butikken, højst 90.",
    },
  },
  "cart_…": {
    provider: "Kaizena Flow",
    days: 30,
    on: "store",
    // The online shop's (D178 step 5): a website sets none of it.
    feature: "shop",
    purpose: {
      en: "Keeps your shopping cart while you shop.",
      nb: "Husker handlekurven din mens du handler.",
      sv: "Kommer ihåg din varukorg medan du handlar.",
      da: "Husker din kurv, mens du handler.",
    },
  },
  "account_…": {
    provider: "Kaizena Flow",
    days: 60,
    on: "store",
    purpose: {
      en: "Keeps you signed in to your account when you choose to sign in.",
      nb: "Holder deg innlogget på kontoen din når du velger å logge inn.",
      sv: "Håller dig inloggad på ditt konto när du väljer att logga in.",
      da: "Holder dig logget ind på din konto, når du vælger at logge ind.",
    },
  },
  "wishlist_…": {
    provider: "Kaizena Flow",
    days: 365,
    on: "store",
    // The online shop's (D178 step 5): a website sets none of it.
    feature: "shop",
    purpose: {
      en: "Keeps the products you save to your wishlist.",
      nb: "Husker produktene du lagrer i ønskelisten.",
      sv: "Kommer ihåg produkterna du sparar i önskelistan.",
      da: "Husker de produkter, du gemmer på ønskelisten.",
    },
  },
  "kaizen_mine_…": {
    provider: "Kaizena Flow",
    days: 365,
    on: "store",
    // The online shop's (D178 step 5): a website sets none of it.
    feature: "shop",
    purpose: {
      en: "Tells the page that you have a cart, saved products or an account here, so it asks for them only then. It holds no identifier.",
      nb: "Forteller siden at du har en handlekurv, lagrede produkter eller en konto her, slik at den bare spør etter dem da. Den inneholder ingen identifikator.",
      sv: "Talar om för sidan att du har en varukorg, sparade produkter eller ett konto här, så att den bara frågar efter dem då. Den innehåller ingen identifierare.",
      da: "Fortæller siden, at du har en kurv, gemte produkter eller en konto her, så den kun spørger efter dem da. Den indeholder ingen identifikator.",
    },
  },
  "buyer_…": {
    provider: "Kaizena Flow",
    days: 365,
    on: "store",
    buyers: true,
    feature: "business",
    purpose: {
      en: "Remembers whether you shop privately or for a business, to show the right prices and products.",
      nb: "Husker om du handler privat eller for en bedrift, for å vise riktige priser og varer.",
      sv: "Kommer ihåg om du handlar privat eller för ett företag, för att visa rätt priser och varor.",
      da: "Husker, om du handler privat eller for en virksomhed, for at vise de rigtige priser og varer.",
    },
  },
  "consent_…": {
    provider: "Kaizena Flow",
    days: CONSENT_DAYS,
    on: "both",
    purpose: {
      en: "Remembers your choice about cookies on this site.",
      nb: "Husker valget ditt om informasjonskapsler på dette nettstedet.",
      sv: "Kommer ihåg ditt val om kakor på den här webbplatsen.",
      da: "Husker dit valg om cookies på dette websted.",
    },
  },
  "sb-…-auth-token": {
    provider: "Kaizena Flow (Supabase)",
    days: 400,
    on: "platform",
    purpose: {
      en: "Keeps store owners and staff signed in to the admin.",
      nb: "Holder butikkeiere og ansatte innlogget i administrasjonen.",
      sv: "Håller butiksägare och personal inloggade i administrationen.",
      da: "Holder butiksejere og ansatte logget ind i administrationen.",
    },
  },
  "kaizen_life_link": {
    // Only while an owner connects Kaizen Life for the assistant (D96).
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    purpose: {
      en: "Checks, for the ten minutes it takes, that a store owner connecting Kaizen Life comes back from the sign-in they started.",
      nb: "Sjekker, i de ti minuttene det tar, at en butikkeier som kobler til Kaizen Life kommer tilbake fra innloggingen de startet.",
      sv: "Kontrollerar, under de tio minuter det tar, att en butiksägare som ansluter Kaizen Life kommer tillbaka från inloggningen de startade.",
      da: "Kontrollerer, i de ti minutter det tager, at en butiksejer, der forbinder Kaizen Life, kommer tilbage fra det login, de startede.",
    },
  },
  "kaizen_slack_connect": {
    // Only while an owner adds Kaizen's Slack app to a channel (D101).
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    purpose: {
      en: "Checks, for the ten minutes it takes, that a store owner connecting Slack comes back from the Slack page they started from.",
      nb: "Sjekker, i de ti minuttene det tar, at en butikkeier som kobler til Slack kommer tilbake fra Slack-siden de startet fra.",
      sv: "Kontrollerar, under de tio minuter det tar, att en butiksägare som ansluter Slack kommer tillbaka från Slack-sidan de startade från.",
      da: "Kontrollerer, i de ti minutter det tager, at en butiksejer, der forbinder Slack, kommer tilbage fra den Slack-side, de startede fra.",
    },
  },
  "kaizen_google": {
    // Only while a customer signs in to a store with Google (D375), on Kaizena Flow's own address the sign-in passes through; closed to scripts.
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    purpose: {
      en: "Checks, for the ten minutes it takes, that a customer signing in with Google comes back from the Google page they started from.",
      nb: "Sjekker, i de ti minuttene det tar, at en kunde som logger inn med Google kommer tilbake fra Google-siden de startet fra.",
      sv: "Kontrollerar, under de tio minuter det tar, att en kund som loggar in med Google kommer tillbaka från Google-sidan de startade från.",
      da: "Kontrollerer, i de ti minutter det tager, at en kunde, der logger ind med Google, kommer tilbage fra den Google-side, de startede fra.",
    },
  },
  "kaizen_mollie_connect": {
    // Only while an owner connects the store's Mollie account to Kaizena Flow (D292).
    provider: "Kaizena Flow",
    days: null,
    on: "platform",
    purpose: {
      en: "Checks, for the ten minutes it takes, that a store owner connecting Mollie comes back from the Mollie page they started from.",
      nb: "Sjekker, i de ti minuttene det tar, at en butikkeier som kobler til Mollie kommer tilbake fra Mollie-siden de startet fra.",
      sv: "Kontrollerar, under de tio minuter det tar, att en butiksägare som ansluter Mollie kommer tillbaka från Mollie-sidan de startade från.",
      da: "Kontrollerer, i de ti minutter det tager, at en butiksejer, der forbinder Mollie, kommer tilbage fra den Mollie-side, de startede fra.",
    },
  },
  "kaizen_sandbox": {
    // The page builder's sandbox (D457): set when a visitor presses Start building, only on `/admin/try`; closed to scripts. Only a hash of
    // the key it holds is kept on the server.
    provider: "Kaizena Flow",
    days: 30,
    on: "platform",
    purpose: {
      en: "Holds the key to the store you are trying the page builder in, so that only you can open it, without an account.",
      nb: "Inneholder nøkkelen til butikken du prøver sidebyggeren i, slik at bare du kan åpne den, uten konto.",
      sv: "Innehåller nyckeln till butiken där du provar sidbyggaren, så att bara du kan öppna den, utan konto.",
      da: "Indeholder nøglen til butikken, hvor du prøver sidebyggeren, så kun du kan åbne den, uden konto.",
    },
  },
  "kaizen_edit": {
    // Only for signed-in staff who press "Edit text" on a store's own domain, where the admin's sign-in cannot be seen (D193); closed to scripts.
    provider: "Kaizena Flow",
    days: null,
    on: "store",
    staff: true,
    purpose: {
      en: "Lets a store's own signed-in staff change the words of a page they are looking at, for half an hour after the admin gave them the pass.",
      nb: "Lar butikkens egne innloggede ansatte endre ordene på en side de ser på, i en halvtime etter at administrasjonen ga dem tilgang.",
      sv: "Låter butikens egna inloggade medarbetare ändra orden på en sida de tittar på, i en halvtimme efter att administrationen gav dem tillgång.",
      da: "Lader butikkens egne loggede ansatte ændre ordene på en side, de ser på, i en halv time, efter at administrationen gav dem adgang.",
    },
  },
  "kaizen_unlock_…": {
    // A private store's pass (D339): set only when a visitor enters the store's password, or staff press Preview the store; closed to scripts.
    provider: "Kaizena Flow",
    days: 30,
    on: "store",
    private: true,
    purpose: {
      en: "Lets a visitor who entered the password of a store that is not open yet see its pages, without asking again on every page.",
      nb: "Lar en besøkende som har skrevet inn passordet til en butikk som ikke er åpnet ennå, se sidene uten å bli spurt på nytt for hver side.",
      sv: "Låter en besökare som har skrivit lösenordet till en butik som inte har öppnat ännu se sidorna, utan att bli tillfrågad igen på varje sida.",
      da: "Lader en besøgende, der har skrevet adgangskoden til en butik, som ikke er åbnet endnu, se siderne uden at blive spurgt igen på hver side.",
    },
  },
  "kaizen_gift_…": {
    // Gift links (D992): set only when a visitor follows a link the site gave them to a locked page; closed to scripts.
    provider: "Kaizena Flow",
    // As long as the longest gift (`GIFT_COOKIE_DAYS`, not imported here: the cookie list stays out of the pages' load).
    days: 366,
    on: "both",
    gifts: true,
    purpose: {
      en: "Keeps the gift links you followed to locked pages here, so those pages open for you while the gift lasts.",
      nb: "Tar vare på gavelenkene du har fulgt til låste sider her, slik at de sidene er åpne for deg så lenge gaven varer.",
      sv: "Sparar gåvolänkarna du har följt till låsta sidor här, så att de sidorna är öppna för dig så länge gåvan varar.",
      da: "Gemmer de gavelinks, du har fulgt til låste sider her, så de sider er åbne for dig, så længe gaven varer.",
    },
  },
  "kaizen_paid_…": {
    // Back on the page after paying (D994): set only when Stripe brings a buyer back to the locked page they paid for; closed to scripts.
    provider: "Kaizena Flow",
    // `PAID_COOKIE_DAYS`, not imported here: the cookie list stays out of the pages' load.
    days: 366,
    on: "store",
    paid: true,
    purpose: {
      en: "Keeps the orders you paid for locked pages in this browser, so those pages open for you without signing in.",
      nb: "Tar vare på bestillingene du har betalt for låste sider i denne nettleseren, slik at de sidene er åpne for deg uten å logge inn.",
      sv: "Sparar beställningarna du har betalat för låsta sidor i den här webbläsaren, så att de sidorna är öppna för dig utan att logga in.",
      da: "Gemmer de ordrer, du har betalt for låste sider i denne browser, så de sider er åbne for dig uden at logge ind.",
    },
  },
  "__stripe_mid, __stripe_sid": {
    provider: "Stripe",
    days: 365,
    on: "both",
    purpose: {
      en: "Used by Stripe to take payments safely and prevent fraud.",
      nb: "Brukes av Stripe for å ta imot betaling trygt og hindre svindel.",
      sv: "Används av Stripe för att ta emot betalningar säkert och förhindra bedrägerier.",
      da: "Bruges af Stripe til at modtage betalinger sikkert og forhindre svindel.",
    },
  },
  "_ga": {
    provider: "Google Analytics",
    days: 730,
    on: "both",
    tool: "ga4",
    purpose: {
      en: "Tells visits apart, to count how the site is used.",
      nb: "Skiller besøk fra hverandre, for å telle hvordan nettstedet brukes.",
      sv: "Skiljer besök åt, för att räkna hur webbplatsen används.",
      da: "Skelner besøg fra hinanden for at tælle, hvordan webstedet bruges.",
    },
  },
  "_ga_…": {
    provider: "Google Analytics",
    days: 730,
    on: "both",
    tool: "ga4",
    purpose: {
      en: "Keeps the state of a visit, to count how the site is used.",
      nb: "Holder styr på et besøk, for å telle hvordan nettstedet brukes.",
      sv: "Håller reda på ett besök, för att räkna hur webbplatsen används.",
      da: "Holder styr på et besøg for at tælle, hvordan webstedet bruges.",
    },
  },
  "_gcl_au": {
    provider: "Google Ads",
    days: 90,
    on: "both",
    tool: ["gtm", "googleAds"],
    purpose: {
      en: "Measures which ads lead to visits and purchases.",
      nb: "Måler hvilke annonser som fører til besøk og kjøp.",
      sv: "Mäter vilka annonser som leder till besök och köp.",
      da: "Måler, hvilke annoncer der fører til besøg og køb.",
    },
  },
  "_fbp": {
    provider: "Meta",
    days: 90,
    on: "both",
    tool: "metaPixel",
    purpose: {
      en: "Lets Meta show and measure ads to people who visited the site.",
      nb: "Lar Meta vise og måle annonser til folk som har besøkt nettstedet.",
      sv: "Låter Meta visa och mäta annonser för personer som har besökt webbplatsen.",
      da: "Lader Meta vise og måle annoncer til personer, der har besøgt webstedet.",
    },
  },
  "_fbc": {
    provider: "Meta",
    days: 90,
    on: "both",
    tool: "metaPixel",
    purpose: {
      en: "Remembers the Meta ad a visitor came from.",
      nb: "Husker hvilken Meta-annonse en besøkende kom fra.",
      sv: "Kommer ihåg vilken Meta-annons en besökare kom från.",
      da: "Husker, hvilken Meta-annonce en besøgende kom fra.",
    },
  },
  "_ttp": {
    provider: "TikTok",
    days: 390,
    on: "store",
    tool: "tiktokPixel",
    purpose: {
      en: "Lets TikTok show and measure ads to people who visited the site.",
      nb: "Lar TikTok vise og måle annonser til folk som har besøkt nettstedet.",
      sv: "Låter TikTok visa och mäta annonser för personer som har besökt webbplatsen.",
      da: "Lader TikTok vise og måle annoncer til personer, der har besøgt webstedet.",
    },
  },
  "_pin_unauth": {
    provider: "Pinterest",
    days: 365,
    on: "store",
    tool: "pinterestTag",
    purpose: {
      en: "Lets Pinterest show and measure ads to people who visited the site.",
      nb: "Lar Pinterest vise og måle annonser til folk som har besøkt nettstedet.",
      sv: "Låter Pinterest visa och mäta annonser för personer som har besökt webbplatsen.",
      da: "Lader Pinterest vise og måle annoncer til personer, der har besøgt webstedet.",
    },
  },
};

export const KNOWN_COOKIES: KnownCookie[] = COOKIE_PATTERNS.map((c) => ({ ...c, ...DETAILS[c.name] }));

/** What Kaizen knows about a cookie by its name, if anything. */
export const knownCookie = (name: string) => KNOWN_COOKIES.find((cookie) => cookie.pattern.test(name)) ?? null;

/** A cookie's purpose in a language, English when there is none. */
export const cookiePurpose = (cookie: Pick<KnownCookie, "purpose">, lang: string) =>
  cookie.purpose[lang as keyof Texts] ?? cookie.purpose.en;

/**
 * The cookies a site's cookie page lists before any scan (D58): Kaizen's
 * own for that kind of site, and those of the tools switched on.
 */
export function declaredCookies(
  site: "platform" | "store",
  tracking: TrackingSettings,
  {
    buyers = false,
    chat = false,
    colorMode = false,
    modals = false,
    firstVisit = false,
    freeReads = false,
    gifts = false,
    paid = false,
    referrals = false,
    affiliate = false,
    recommendations = false,
    experiments = false,
    recordings = false,
    languages = false,
    touch = false,
    privateStore = false,
  }: { buyers?: boolean; chat?: boolean; colorMode?: boolean; modals?: boolean; firstVisit?: boolean; freeReads?: boolean; gifts?: boolean; paid?: boolean; referrals?: boolean; affiliate?: boolean; recommendations?: boolean; experiments?: boolean; recordings?: boolean; languages?: boolean; touch?: boolean; privateStore?: boolean } = {},
): KnownCookie[] {
  return KNOWN_COOKIES.filter(
    (cookie) =>
      (cookie.on === site || cookie.on === "both") &&
      (!cookie.buyers || buyers) &&
      (!cookie.chat || chat) &&
      (!cookie.colorMode || colorMode) &&
      (!cookie.modals || modals) &&
      (!cookie.firstVisit || firstVisit) &&
      (!cookie.freeReads || freeReads) &&
      (!cookie.gifts || gifts) &&
      (!cookie.paid || paid) &&
      (!cookie.affiliate || affiliate) &&
      (!cookie.recommendations || recommendations) &&
      (!cookie.experiments || experiments) &&
      (!cookie.recordings || recordings) &&
      !cookie.staff &&
      (!cookie.referrals || referrals) &&
      (!cookie.languages || languages) &&
      (!cookie.touch || touch) &&
      (!cookie.private || privateStore) &&
      (cookie.tool ? [cookie.tool].flat().some((tool) => Boolean(tracking[tool])) : cookie.provider !== "Stripe"),
  );
}
