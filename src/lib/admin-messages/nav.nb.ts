/**
 * The admin's navigation in Norwegian (D312 A2): every section's name and introduction, every sidebar heading and every page's label and
 * card line in the store's, the owner's and the platform's navigation (`store-nav.ts`, `owner-nav.ts`, `platform-nav.ts`), by the English
 * words they are written in there, read by `navWord()`. Hand-written; legal, tax, payment and privacy words from the glossary.
 * `admin-nav-words.test.ts` fails for an English text of the navigation with no Norwegian here, so a new page brings its words too.
 */
export const NAV_NB: Record<string, string> = {
  // Store: Orders
  Orders: "Bestillinger",
  "Everything that is bought: orders, returns and withdrawals, subscriptions and the emails the store sent about them.":
    "Alt som kjøpes: bestillinger, returer og bruk av angreretten, abonnementer og e-postene butikken har sendt om dem.",
  "Every order: search and filter them, save views, tag, archive, send and print in bulk, open one to fulfil or refund it.":
    "Alle bestillinger: søk og filtrer, lagre visninger, merk, arkiver, send og skriv ut mange samtidig, og åpne én for å sende den eller betale tilbake.",
  "Draft orders": "Utkast til bestillinger",
  "Orders you make for a customer: products, custom items and prices, a discount and shipping, sent as a pay link or recorded as paid outside Kaizena Flow.":
    "Bestillinger du lager for en kunde: produkter, egne varer og priser, rabatt og frakt, sendt som en betalingslenke eller registrert som betalt utenfor Kaizena Flow.",
  Returns: "Returer",
  "Customers' withdrawals and return requests: approve, receive, inspect and refund them in time.":
    "Kunders bruk av angreretten og ønsker om retur: godkjenn, ta imot, kontroller og betal tilbake i tide.",
  Invoices: "Fakturaer",
  "Invoices and credit notes for orders, the orders waiting for one, and a CSV for the accountant.":
    "Fakturaer og kreditnotaer for bestillinger, bestillingene som venter på en, og en CSV-fil til regnskapsføreren.",
  Subscriptions: "Abonnementer",
  "Customers' recurring subscriptions and their payments.": "Kundenes faste abonnementer og betalingene for dem.",
  "Subscription boxes": "Abonnementskasser",
  "Weekly delivery days, cutoffs, and the lists customers have set up.": "Ukentlige leveringsdager, frister og listene kundene har satt opp.",
  Emails: "E-poster",
  "Every email the store sent to customers and staff, and whether it arrived.": "Alle e-poster butikken har sendt til kunder og ansatte, og om de kom fram.",

  // Store: Products
  Products: "Produkter",
  Instagram: "Instagram",
  "What the store sells: the products, how their pages look and what more is said about them.":
    "Det butikken selger: produktene, hvordan sidene deres ser ut og hva mer som sies om dem.",
  "The catalogue: prices, stock, variants, pictures, categories and tags.": "Sortimentet: priser, lager, varianter, bilder, kategorier og stikkord.",
  Inventory: "Lager",
  "Stock for each variant and location: on hand, held by checkouts and owed on backorder, with counts, adjustments with a reason, history and files.":
    "Lager for hver variant og hvert sted: på lager, holdt av utsjekkinger og skyldt på restordre, med opptellinger, justeringer med begrunnelse, historikk og filer.",
  "Gift cards": "Gavekort",
  "Cards customers buy or you issue: what they hold, each card's history, issuing and changing one.":
    "Kort kundene kjøper eller du utsteder: hva de har igjen, hvert korts historikk, utstedelse og endring.",
  Reviews: "Omtaler",
  "What buyers say about your products: check new reviews, publish or hide them and answer.":
    "Hva kjøperne sier om produktene dine: se over nye omtaler, publiser eller skjul dem og svar.",
  "Product layouts": "Produktoppsett",
  "How a product's page is laid out, for all products, a category, a tag or one product.":
    "Hvordan en produktside er satt opp, for alle produkter, en kategori, et stikkord eller ett produkt.",
  "Custom fields": "Egendefinerte felt",
  "Your own groups of fields for products, pages, customers and more.": "Dine egne grupper av felt for produkter, sider, kunder og mer.",

  // Store: Customers
  Customers: "Kunder",
  "The people and companies who buy from the store.": "Personene og bedriftene som kjøper fra butikken.",
  "Everyone with an account, their orders and details.": "Alle med en konto, bestillingene deres og opplysningene om dem.",
  "Customer groups": "Kundegrupper",
  "Groups with a fixed discount, such as members or resellers.": "Grupper med fast rabatt, for eksempel medlemmer eller forhandlere.",
  "Price lists": "Prislister",
  "Prices of their own for customer groups and companies: a percentage off or fixed prices.": "Egne priser for kundegrupper og bedrifter: en prosent avslag eller faste priser.",
  Companies: "Bedrifter",
  "Company accounts with their employees and a group's discount.": "Bedriftskontoer med sine ansatte og en gruppes rabatt.",
  Deals: "Avtaler",
  "What each customer or company may buy, on a board from the first talk to won or lost.":
    "Hva hver kunde eller bedrift kan kjøpe, på en tavle fra første samtale til vunnet eller tapt.",
  Leads: "Leads",
  Contracts: "Kontrakter",
  "Every contract on your deals: who it is for, its version, and whether it is signed, waiting or declined.":
    "Alle kontrakter på avtalene dine: hvem den er til, versjonen, og om den er signert, venter eller er avslått.",
  "People who asked for something and are not customers yet: what they asked, a deal of those worth following up.":
    "Folk som har bedt om noe og ikke er kunder ennå: hva de ba om, og en avtale med dem som er verdt å følge opp.",
  Wishlists: "Ønskelister",
  "What customers have saved, and what they added to the cart from it.": "Det kundene har lagret, og hva de la i handlekurven derfra.",
  "Privacy requests": "Personvernforespørsler",
  "People's requests for a copy of their data or for it to be erased, with the one-month clock.":
    "Forespørsler om innsyn i eller sletting av personopplysninger, med fristen på én måned.",

  // Store: Marketing
  Marketing: "Markedsføring",
  "Ways to get people to buy, and to come back.": "Måter å få folk til å kjøpe, og til å komme tilbake.",
  // Discounts as one page (ecosystem plan E3.7, D718): the codes and the automatic offers are its tabs.
  "Money off for shoppers: codes they type at checkout, and automatic offers for a time, such as 3 for 2 or a free product.":
    "Rabatt for kundene: koder de skriver inn i kassen, og automatiske tilbud for en periode, som 3 for 2 eller et gratis produkt.",
  Recommendations: "Anbefalinger",
  "What the store suggests to each shopper, and how well it works.": "Det butikken foreslår for hver kunde, og hvor godt det virker.",
  "A/B tests": "A/B-tester",
  "Try two versions of a page on real visitors and keep the one that works better.": "Prøv to versjoner av en side på ekte besøkende og behold den som virker best.",
  "Email automations": "Automatiske e-poster",
  Flows: "Forløp",
  "Ads and conversions": "Annonser og konverteringer",
  "Product feeds": "Produktfeeder",
  "Your products for Google Shopping, Meta, TikTok and Pinterest, at a secret address.": "Produktene dine for Google Shopping, Meta, TikTok og Pinterest, på en hemmelig adresse.",
  "Checkouts and purchases sent to your ad platforms from the server, for shoppers who allowed marketing.": "Kasser og kjøp sendt til annonseplattformene dine fra serveren, for kunder som har tillatt markedsføring.",
  "Emails that go by themselves: a welcome, after a purchase, win-back, and back in stock.":
    "E-poster som går av seg selv: velkommen, etter et kjøp, for å vinne kunder tilbake og tilbake på lager.",
  "Emails one after another to each person from the moment something happens, read as a story.":
    "E-poster etter hverandre til hver person fra noe skjer, lest som en fortelling.",
  Broadcasts: "Nyhetsbrev",
  "Emails with news and offers to everyone who wants them, or to a segment, with what happened after.":
    "E-poster med nyheter og tilbud til alle som vil ha dem, eller til et segment, med hva som skjedde etterpå.",
  Segments: "Segmenter",
  "Who gets an email or a text message, chosen by rules on what people did and counted again as you open them.":
    "Hvem som får en e-post eller en SMS, valgt etter regler for hva folk har gjort og telt på nytt når du åpner dem.",
  Subscribers: "Abonnenter",
  "People who asked for your emails with news and offers, with what they agreed to and when.":
    "Personer som har bedt om e-poster med nyheter og tilbud, med hva de samtykket til og når.",
  "Social posts": "Innlegg i sosiale medier",
  "Posts for Instagram, Facebook, Pinterest, TikTok and LinkedIn, written in your brand from a product, to copy into each channel.":
    "Innlegg for Instagram, Facebook, Pinterest, TikTok og LinkedIn, skrevet i merkevarens stemme fra et produkt, til å kopiere inn i hver kanal.",
  "Text messages": "SMS",
  "Offers by text message to the numbers that asked for them at checkout, in their daytime.": "Tilbud på SMS til numrene som ba om det i kassen, på dagtid hos dem.",
  "Cart reminders": "Påminnelser om handlekurv",
  "Emails to people who left items in their cart.": "E-poster til folk som har lagt igjen varer i handlekurven.",
  "Bonus credits": "Bonuspoeng",
  "Credits customers earn on what they pay and use as a price reduction.": "Kreditt kundene tjener på det de betaler, og bruker som prisavslag.",
  "Refer a friend": "Tips en venn",
  "Customers who refer their friends, and what both get.": "Kunder som verver vennene sine, og hva begge får.",
  Creators: "Skapere",
  "People with a channel who sell your goods with a code of their own, and the commission they earn.": "Personer med en egen kanal som selger varene dine med en egen kode, og provisjonen de tjener.",

  // Store: Analytics
  Analytics: "Analyse",
  "How the store is doing: sales and profit, why they change, which customers and products drive them, and what needs doing today.":
    "Hvordan det går med butikken: salg og fortjeneste, hvorfor de endrer seg, hvilke kunder og produkter som driver dem, og hva som må gjøres i dag.",
  Overview: "Oversikt",
  "The store's main figures against the last period and last year, its funnel, best sellers, channels and what needs you today.":
    "Butikkens hovedtall mot forrige periode og i fjor, salgstrakten, bestselgerne, kanalene og hva som trenger deg i dag.",
  Finance: "Økonomi",
  "From gross sales to profit: discounts, refunds, costs, fees, marketing and what is left.":
    "Fra bruttosalg til fortjeneste: rabatter, tilbakebetalinger, kostnader, gebyrer, markedsføring og det som er igjen.",
  Payouts: "Utbetalinger",
  "What Stripe paid to your bank, what each payout settles and whether it adds up.":
    "Hva Stripe har betalt til banken din, hva hver utbetaling gjelder og om det stemmer.",
  VAT: "Merverdiavgift",
  "VAT by country and rate, the quarterly OSS and monthly IOSS return data, and how they agree with your invoices and Finance.":
    "Merverdiavgift per land og sats, tallene til EUs OSS-ordning hvert kvartal og EUs IOSS-ordning hver måned, og hvordan de stemmer med fakturaene og Økonomi.",
  "New and returning customers, repeat purchases, lifetime value, segments and cohorts.":
    "Nye og tilbakevendende kunder, gjenkjøp, livstidsverdi, segmenter og kohorter.",
  "What sells, what earns, what is refunded, and how fast each product moves.": "Hva som selger, hva som tjener, hva som betales tilbake, og hvor fort hvert produkt går.",
  "Stock, its value, how many days it lasts, what is about to run out and what does not sell.":
    "Lageret, verdien av det, hvor mange dager det rekker, hva som snart går tomt og hva som ikke selger.",
  "Channels, ad spend, cost to win a customer, return on ad spend, discounts and coupons.":
    "Kanaler, annonsekostnader, hva det koster å vinne en kunde, avkastning på annonser, rabatter og rabattkoder.",
  "Monthly recurring revenue, how it moves, churn and failed renewals.": "Faste månedlige inntekter, hvordan de endrer seg, frafall og fornyelser som feilet.",
  // Named apart from the pages they are about (ecosystem plan E3.7, D718), as the pages' own titles are.
  "Subscription analytics": "Abonnementsanalyse",
  "Customer analytics": "Kundeanalyse",
  "Product analytics": "Produktanalyse",
  "Inventory analytics": "Lageranalyse",
  "Marketing analytics": "Markedsføringsanalyse",
  Traffic: "Trafikk",
  "Visits, the way from visit to purchase, devices, countries, searches and the busiest hours.":
    "Besøk, veien fra besøk til kjøp, enheter, land, søk og de travleste timene.",
  "Your sales cut the way you need them: ready reports and your own, saved and downloaded.":
    "Salget ditt fordelt slik du trenger det: ferdige rapporter og dine egne, lagret og lastet ned.",
  Live: "Akkurat nå",
  "Who is in the store right now, carts and checkouts in progress, and today's orders so far.":
    "Hvem som er i butikken nå, handlekurver og kasser som er i gang, og dagens ordrer så langt.",
  "The store's day live on a TV or any screen: visitors, sales or leads, and campaigns.":
    "Butikkens dag direkte på en TV eller hvilken som helst skjerm: besøkende, salg eller henvendelser, og kampanjer.",
  Speed: "Hastighet",
  Heatmaps: "Varmekart",
  Recordings: "Opptak",
  "Visiting companies": "Besøkende bedrifter",
  Markets: "Markeder",
  "Your countries side by side: where you sell well and badly, and what each searched for and did not find.":
    "Landene dine side om side: hvor du selger godt og dårlig, og hva hvert land søkte etter uten å finne.",
  "Find companies": "Finn bedrifter",
  "Companies in the public register that fit whom you want to reach, and the list of those who asked not to be contacted.":
    "Bedrifter i Enhetsregisteret som passer dem du vil nå, og lista over dem som har bedt om ikke å bli kontaktet.",
  "Which companies' networks your visitors came from, how often they came back and what they looked at.": "Hvilke bedrifters nettverk de besøkende kom fra, hvor ofte de kom tilbake og hva de så på.",
  "Watch visits to your pages, for visitors who allow it, to see where they get stuck.":
    "Se besøk på sidene dine, for besøkende som tillater det, for å se hvor de står fast.",
  "Where visitors click, how far they scroll and what they look at, and where they get stuck.":
    "Hvor besøkende klikker, hvor langt de blar og hva de ser på, og hvor de står fast.",
  "How fast your pages load for your visitors, measured in their browsers, and what to fix.":
    "Hvor raskt sidene lastes for de besøkende, målt i nettleserne deres, og hva du kan rette.",
  "Analytics settings": "Innstillinger for analyse",
  "Costs, fees and targets that turn sales into profit, and whether visits are counted.":
    "Kostnader, gebyrer og mål som gjør salg om til fortjeneste, og om besøk telles.",

  // Store: Website
  Website: "Nettsted",
  "Everything that makes the store's site: its pages and blog, pictures, menus, header, footer, look and translations.":
    "Alt som utgjør butikkens nettsted: sidene og bloggen, bilder, menyer, topptekst, bunntekst, utseende og oversettelser.",
  Pages: "Sider",
  "The store's own pages, built in the page builder: draft, publish, and choose the front page and special pages.":
    "Butikkens egne sider, laget i sidebyggeren: utkast, publisering, og valg av forside og spesialsider.",
  Blog: "Blogg",
  "Dream Factory": "Dream Factory",
  "Say what you want and the AI does it: a new store, or changes to the one you have, shown to you before anything goes live.":
    "Si hva du vil ha, så gjør KI det: en ny butikk, eller endringer i den du har, vist til deg før noe publiseres.",
  "The store's blog: articles, their categories and tags.": "Butikkens blogg: artikler, kategoriene og stikkordene deres.",
  Blogs: "Blogger",
  "The store's blogs, each with its address, feed and comments setting, and the authors of its articles.":
    "Butikkens blogger, hver med sin adresse, feed og innstilling for kommentarer, og forfatterne av artiklene.",
  "Blog comments": "Bloggkommentarer",
  "Visitors' comments on the articles: approve, refuse or mark them as spam.": "Besøkendes kommentarer på artiklene: godkjenn, avvis eller merk dem som søppelpost.",
  Content: "Innhold",
  "Your own kinds of content, such as team members or locations: entries listed on pages, each with a page if you like.": "Dine egne typer innhold, som ansatte eller steder: oppføringer som vises på sider, og en egen side for hver om du vil.",
  Media: "Medier",
  "Pictures and videos for the store, searchable, with alt texts.": "Bilder og videoer for butikken, søkbare, med alternative tekster.",
  Menus: "Menyer",
  Forms: "Skjemaer",
  "Contact forms and newsletter sign-ups to place on any page, and what visitors sent with them.": "Kontaktskjemaer og påmeldinger til nyhetsbrev som kan plasseres på hvilken som helst side, og det besøkende har sendt med dem.",
  "Kaizena Flow's contact forms and newsletter sign-ups to place on any page, and what visitors sent with them.":
    "Kaizena Flows kontaktskjemaer og påmeldinger til nyhetsbrev som kan plasseres på hvilken som helst side, og det besøkende har sendt med dem.",
  "Lists of links for the header, footer and pages.": "Lister med lenker til toppteksten, bunnteksten og sider.",
  Redirects: "Omdirigeringer",
  "Redirects for addresses that changed and a report of the addresses shoppers could not find.":
    "Omdirigeringer for adresser som er endret, og en rapport over adressene kundene ikke fant.",
  Headers: "Topptekster",
  "Headers built from components; choose the one the store shows.": "Topptekster bygget av komponenter; velg den butikken viser.",
  Footers: "Bunntekster",
  "Footers built from components; choose the one the store shows.": "Bunntekster bygget av komponenter; velg den butikken viser.",
  Design: "Design",
  "The store's look: template, colours, fonts, buttons and corners.": "Butikkens utseende: mal, farger, skrifter, knapper og hjørner.",
  "Translate the store": "Oversett butikken",
  "Have AI suggest translations of the whole store, and read them before they are used.":
    "La KI foreslå oversettelser av hele butikken, og les dem før de tas i bruk.",

  // Store: Bookings
  Bookings: "Bookinger",
  "Appointments, stays and rentals: the calendar, who does them, and the rooms and items.":
    "Timeavtaler, opphold og utleie: kalenderen, hvem som utfører dem, og rommene og gjenstandene.",
  Calendar: "Kalender",
  "Every booking by week, with what can be done about it.": "Alle bookinger uke for uke, med hva som kan gjøres med dem.",
  "Staff and hours": "Ansatte og åpningstider",
  "The people who do appointments, their opening hours and capacity.": "Personene som tar timeavtaler, åpningstidene deres og kapasiteten.",
  "Stays and rentals": "Opphold og utleie",
  "Products booked by night or day, with seasons and fees.": "Produkter som bookes per natt eller dag, med sesonger og gebyrer.",
  "Rooms and items": "Rom og gjenstander",
  "The rooms and items stays and rentals are booked on, and their calendars.": "Rommene og gjenstandene opphold og utleie bookes på, og kalenderne deres.",
  Hosts: "Verter",
  "Outside hosts who list stays and rentals in the store, and the DAC7 report.": "Eksterne verter som legger ut opphold og utleie i butikken, og DAC7-rapporten.",

  // Store: Projects (D903)
  Projects: "Prosjekter",
  "Projects and checklists for the team's work.": "Prosjekter og sjekklister for teamets arbeid.",
  "Each project and where its tasks stand, as a list or a board.": "Hvert prosjekt og hvor oppgavene står, som liste eller tavle.",
  Checklists: "Sjekklister",
  "Lists to tick off, plain or with statuses, people and dates.": "Lister å krysse av, enkle eller med statuser, personer og datoer.",
  // Store: Courses (D995)
  Courses: "Kurs",
  "Courses of lessons on your site.": "Kurs med leksjoner på nettstedet.",
  "Each course, its lessons and who may take it.":
    "Hvert kurs, leksjonene og hvem som kan ta det.",
  // Store: Support
  Support: "Kundestøtte",
  "Conversations with the store's customers: the inbox, and the chat assistant that answers them first.":
    "Samtaler med butikkens kunder: innboksen, og chatassistenten som svarer dem først.",
  Inbox: "Innboks",
  "Every conversation with the store's customers as it happens: who is waiting, who is talking to the assistant, and what was said.":
    "Alle samtaler med butikkens kunder mens de pågår: hvem som venter, hvem som snakker med assistenten, og hva som ble sagt.",
  Requests: "Forespørsler",
  "What the chat assistant passed to your team (a refund, cancelling an order, a new address, an exception): decide each, and the customer is told.":
    "Det chatassistenten har sendt videre til teamet ditt (en tilbakebetaling, kansellering av en bestilling, en ny adresse, et unntak): avgjør hver, så får kunden beskjed.",
  Reports: "Rapporter",
  "Support reports": "Rapporter for kundestøtte",
  "How the store's conversations went: how many, how many the AI handled alone, how long customers waited, ratings, tone and topics.":
    "Hvordan butikkens samtaler gikk: hvor mange, hvor mange KI-en tok alene, hvor lenge kundene ventet, vurderinger, tone og emner.",
  "Saved replies": "Lagrede svar",
  "Website chat": "Chat på nettsider",
  "The chat on your other websites: widgets with their own look, each with a tag to paste on one or several sites.":
    "Chatten på de andre nettsidene deres: widgeter med eget utseende, hver med en tagg å lime inn på én eller flere sider.",
  "Kaizena Flow's chat on its other websites: widgets with their own look, each with a tag to paste on its sites.":
    "Kaizena Flows chat på de andre nettsidene: widgeter med eget utseende, hver med en tagg å lime inn på sidene.",
  "Texts your team puts in an answer with / in the inbox, filled in with the customer's and the person's names and the store's.":
    "Tekster teamet ditt setter inn i et svar med / i innboksen, fylt ut med kundens, personens og butikkens navn.",
  "Chat assistant": "Chatassistent",
  "The store's chat assistant for shoppers, and the knowledge it answers from.": "Butikkens chatassistent for kunder, og kunnskapen den svarer ut fra.",
  Settings: "Innstillinger",
  "Support settings": "Innstillinger for kundestøtte",
  "Who answers the store's customers (the assistant alone, the AI first, or people only), opening hours, email follow-up and how long conversations are kept.":
    "Hvem som svarer butikkens kunder (bare assistenten, KI først eller bare mennesker), åpningstider, oppfølging på e-post og hvor lenge samtaler lagres.",

  // Store: Settings
  "How the store is set up: its company, markets, payments, delivery, tools and team.":
    "Hvordan butikken er satt opp: virksomheten, markedene, betalinger, levering, verktøy og team.",
  Store: "Butikk",
  Company: "Virksomhet",
  "The business details, places and contact information shoppers and invoices show.":
    "Opplysningene om virksomheten, stedene og kontaktinformasjonen som kundene og fakturaene viser.",
  Books: "Regnskap",
  "Your own books, kept from your invoices and credit notes as you issue them: the trial balance, what waits, and locking a period.":
    "Ditt eget regnskap, ført fra fakturaene og kreditnotaene dine etter hvert som du utsteder dem: saldobalansen, det som venter, og låsing av en periode.",
  Domains: "Domener",
  "The addresses the store is reached at.": "Adressene butikken nås på.",
  "Moving in": "Flytt inn",
  "Bring a shop over from Shopify: connect it, check its old links, and import the rest.": "Flytt en butikk fra Shopify: koble den til, sjekk de gamle lenkene og importer resten.",
  Countries: "Land",
  "The countries the store sells to, and its own country.": "Landene butikken selger til, og dens eget land.",
  "Languages and currencies": "Språk og valutaer",
  "The languages and currencies the store offers, and the exchange rates.": "Språkene og valutaene butikken tilbyr, og valutakursene.",
  Features: "Funksjoner",
  "Switch the online shop and the store's features on or off: subscriptions, bookings, countries, languages, selling to businesses and more.":
    "Slå nettbutikken og butikkens funksjoner av eller på: abonnementer, bookinger, land, språk, salg til bedrifter og mer.",
  "Close store": "Steng butikken",
  "Stop sales and take the shop off the web. Nothing is deleted, and you can reopen it for thirty days.":
    "Stopp salget og ta butikken av nettet. Ingenting slettes, og du kan åpne den igjen i tretti dager.",
  Selling: "Salg",
  // The groups of Marketing, Analytics and Website (the code review's step 0.11).
  Email: "E-post",
  Channels: "Kanaler",
  Loyalty: "Lojalitet",
  "On the site": "På nettstedet",
  Money: "Penger",
  "Customers and products": "Kunder og produkter",
  "The site": "Nettstedet",
  Look: "Utseende",
  Structure: "Struktur",
  Payments: "Betalinger",
  "Take payments through Stripe, and the methods shoppers can use.": "Ta imot betalinger gjennom Stripe, og betalingsmetodene kundene kan bruke.",
  Shipping: "Frakt",
  "Flat rates, shipping methods with zones and profiles, pickup at your places, local delivery and carriers.":
    "Faste priser, fraktmetoder med soner og profiler, henting på stedene dine, lokal levering og fraktselskaper.",
  "Order settings": "Innstillinger for bestillinger",
  "Product settings": "Innstillinger for produkter",
  "Return settings": "Innstillinger for retur",
  "Gift messages at checkout, automatic archiving, how long a draft order's pay link lasts and who may record a payment taken outside Kaizena Flow.":
    "Gavehilsener i kassen, automatisk arkivering, hvor lenge betalingslenken til et utkast varer og hvem som kan registrere en betaling tatt utenfor Kaizena Flow.",
  Notifications: "Varsler",
  "The emails customers get about their orders and returns: which are sent, your own wording in each language, and who on the team is told of new orders.":
    "E-postene kundene får om bestillinger og returer: hvilke som sendes, din egen ordlyd på hvert språk, og hvem i teamet som får beskjed om nye bestillinger.",
  Automation: "Automatisering",
  "Rules that tag, hold or tell staff about paid orders that match conditions you choose, and the log of what they did.":
    "Regler som merker, holder igjen eller varsler ansatte om betalte bestillinger som oppfyller vilkår du velger, og loggen over hva de gjorde.",
  "How long customers have to return goods, who pays for sending them back, when refunds are made and the instructions they get.":
    "Hvor lenge kundene har på å returnere varer, hvem som betaler for å sende dem tilbake, når tilbakebetaling skjer og instruksjonene de får.",
  "Legal pages": "Juridiske sider",
  "Starter drafts of the terms, privacy statement, returns and shipping policies, withdrawal information and imprint, and what checkout says about the terms.":
    "Utkast til salgsbetingelser, personvernerklæring, retur- og fraktvilkår, opplysninger om angrerett og opplysninger om virksomheten, og hva kassen sier om vilkårene.",
  Tax: "Avgift",
  "VAT registration and number, OSS and IOSS, and how the store charges VAT.":
    "Registrering i Merverdiavgiftsregisteret og organisasjonsnummer, EUs OSS- og IOSS-ordning, og hvordan butikken beregner merverdiavgift.",
  "Producer responsibility": "Produsentansvar",
  "Duties and import VAT": "Toll og importmva.",
  "Who pays duties and import VAT in each country outside your customs area: your customer to the carrier on delivery, or with the order at checkout.":
    "Hvem som betaler toll og importmva. i hvert land utenfor tollområdet ditt: kunden til transportøren ved levering, eller sammen med bestillingen i kassen.",
  "Duty rates": "Tollsatser",
  "The duty rates and thresholds per country that stores' customs estimates are worked out from, each with its source and whether a person verified it.":
    "Tollsatsene og grensene per land som butikkenes anslag for toll regnes ut fra, hver med kilde og om en person har bekreftet den.",
  "Registrations for packaging, electrical equipment, batteries and other schemes in each country, and what is not sold without one.":
    "Registreringer for emballasje, elektriske og elektroniske produkter, batterier og andre ordninger i hvert land, og hva som ikke selges uten.",
  Invoicing: "Fakturering",
  "Switch on invoices, the numbering, the note printed on every invoice and credit note.":
    "Slå på fakturaer, nummereringen og merknaden som skrives på hver faktura og kreditnota.",
  Integrations: "Integrasjoner",
  Sales: "Salg",
  "Connect shipping carriers, Slack, accounting and other services.": "Koble til fraktselskaper, Slack, regnskap og andre tjenester.",
  Site: "Nettsted",
  "Header and footer": "Topptekst og bunntekst",
  "The store's logos, icon, business details and which menus its standard header and footer show.":
    "Butikkens logoer, ikon, opplysninger om virksomheten og hvilke menyer standard topptekst og bunntekst viser.",
  "SEO & Reach": "SEO og synlighet",
  "Private mode": "Privat modus",
  "Keep the store behind a landing page and a password while it is not ready, and preview it as staff.": "Hold butikken bak en landingsside og et passord mens den ikke er klar, og forhåndsvis den som ansatt.",
  "How search engines and AI crawlers see the store.": "Hvordan søkemotorer og KI-roboter ser butikken.",
  "Cookies and tracking": "Informasjonskapsler og sporing",
  "The cookies the store sets, its tracking tools and consents.": "Informasjonskapslene butikken setter, sporingsverktøyene og samtykkene.",
  Accessibility: "Universell utforming",
  "What has been checked against the accessibility requirements, and a draft accessibility statement for the site.":
    "Hva som er kontrollert mot kravene til universell utforming, og et utkast til tilgjengelighetserklæring for nettstedet.",
  Tools: "Verktøy",
  Search: "Søk",
  "How the store's search works: keywords, meaning and what shoppers searched for.": "Hvordan butikkens søk virker: søkeord, betydning og hva kundene har søkt etter.",
  AI: "KI",
  "Apps and API": "Apper og API",
  Workflows: "Arbeidsflyter",
  Automatic: "Automatisk",
  "Everything that happens by itself in the store, and when it last did: what follows a paid order, workflows, emails, alerts and connections.": "Alt som skjer av seg selv i butikken, og når det sist skjedde: det som følger en betalt bestilling, arbeidsflyter, e-poster, varsler og tilkoblinger.",
  "Checkout rules": "Regler i kassen",
  "What product tiles in your grids show: how many are left, and a quantity chooser with Add to cart.": "Hva produktflisene i rutenettene viser: hvor mange som er igjen, og en antallsvelger med Legg i handlekurven.",
  "Prices and quantity": "Priser og antall",
  "How shoppers see prices, with or without ,00 on whole amounts and your words before and after them, and how they choose how many.":
    "Hvordan kundene ser prisene, med eller uten ,00 på hele beløp og med dine ord før og etter dem, og hvordan de velger antall.",
  Staging: "Klargjøring",
  "Gather changes to pages, the look and menus, compare them with what visitors see, and make them live together.": "Samle endringer i sider, utseende og menyer, sammenlign dem med det besøkende ser, og publiser dem samtidig.",
  "Hide or rename a delivery option, leave a payment method out or stop an order when the basket matches; and questions the checkout asks.": "Skjul eller gi nytt navn til et leveringsvalg, hold en betalingsmåte utenfor eller stopp en bestilling når handlekurven passer; og spørsmål kassen stiller.",
  "When something happens in the store, or at a set time: check what you choose, then tag, tell staff, post to Slack, send to your endpoint or ask the AI manager.": "Når noe skjer i butikken, eller til en fast tid: sjekk det du velger, og merk, gi beskjed til ansatte, skriv i Slack, send til endepunktet ditt eller spør KI-assistenten.",
  "The AI provider and models the store uses, or its own key.": "KI-leverandøren og modellene butikken bruker, eller dens egen nøkkel.",
  "Tokens for your own apps, warehouse or accounting to read and change the store through the Admin API.": "Nøkler som lar dine egne apper, lageret eller regnskapet lese og endre butikken gjennom Admin-API-et.",
  Account: "Konto",
  Billing: "Abonnement og faktura",
  "The store's plan, what it costs and its invoices.": "Butikkens abonnement, hva det koster og fakturaene.",
  Team: "Team",
  "Who can work in the store's admin, their roles, collaborators with an end date, and two-step sign-in.":
    "Hvem som kan arbeide i butikkens administrasjon, rollene deres, samarbeidspartnere med sluttdato og totrinnsinnlogging.",
  "Change log": "Endringslogg",
  "Who changed what and when: products, prices, pages, discounts, shipping, staff and payment settings.":
    "Hvem som endret hva og når: produkter, priser, sider, rabatter, frakt, ansatte og betalingsinnstillinger.",

  // Platform
  "Kaizena Flow's own pages, built in the page builder: draft, publish, and choose the front page, blog page and 404 page.":
    "Kaizena Flows egne sider, laget i sidebyggeren: utkast, publisering, og valg av forside, bloggside og 404-side.",
  "Kaizena Flow's blog: articles, their categories and tags.": "Kaizena Flows blogg: artikler, kategoriene og stikkordene deres.",
  "Kaizena Flow's own kinds of content: entries listed on its pages, each with a page if you like.": "Kaizena Flows egne innholdstyper: oppføringer som vises på sidene, hver med en egen side om du vil.",
  "Pictures and videos for Kaizena Flow's pages, searchable, with alt texts.": "Bilder og videoer til Kaizena Flows sider, søkbare, med alternative tekster.",
  Templates: "Maler",
  "The marketplace's templates, store owners' and Kaizena Flow's own: hide one from every store's list, or show it again.":
    "Markedsplassens maler, butikkeiernes og Kaizena Flows egne: skjul en fra alle butikkers liste, eller vis den igjen.",
  "Lists of links for Kaizena Flow's header, footer and pages.": "Lister med lenker til Kaizena Flows topptekst, bunntekst og sider.",
  "Headers built from components; choose the one Kaizena Flow's site shows.": "Topptekster bygget av komponenter; velg den Kaizena Flows nettsted viser.",
  "Footers built from components; choose the one Kaizena Flow's site shows.": "Bunntekster bygget av komponenter; velg den Kaizena Flows nettsted viser.",
  Fonts: "Skrifttyper",
  "The self-hosted fonts Kaizena Flow's pages use.": "Skrifttypene Kaizena Flows sider bruker, lagret hos oss selv.",
  "The themes installed on Kaizena Flow's own site: add a published theme, switch the site to it and back.":
    "Temaene som er installert på Kaizena Flows eget nettsted: legg til et publisert tema, bytt nettstedet til det og tilbake.",
  "Docs feedback": "Tilbakemeldinger på dokumentasjonen",
  "What readers said under each page of the docs: whether it helped, and the sentence some add.":
    "Hva leserne sa under hver side i dokumentasjonen: om den hjalp, og setningen noen legger til.",
  "Docs guide": "Dokumentasjonsveileder",
  "Kaizena Flow's store": "Kaizena Flows butikk",
  "Who runs Kaizena Flow: the platform admins, whether each has two-step sign-in, and adding or removing one.":
    "Hvem som driver Kaizena Flow: plattformadministratorene, om hver har totrinnsinnlogging, og å legge til eller fjerne en.",
  "What the stores' plans earn every month, how that moved, and how many who ask for a store end up paying.":
    "Hva butikkenes abonnementer gir hver måned, hvordan det har endret seg, og hvor mange av dem som ber om en butikk som ender med å betale.",
  "Kaizena Flow's own store, with every page a store's admin has: its customers, subscribers, email and, step by step, its site.":
    "Kaizena Flows egen butikk, med alle sidene en butikks administrasjon har: kundene, abonnentene, e-postene og, steg for steg, nettstedet.",
  "The AI guide that answers readers in the docs from the docs alone: on or off, its name, picture, greeting and daily limit.":
    "KI-veilederen som svarer lesere i dokumentasjonen bare ut fra dokumentasjonen: av eller på, navn, bilde, hilsen og daglig grense.",
  Editor: "Redigering",
  "Plan features": "Funksjoner i planene",
  "Plan analytics": "Abonnementsanalyse",
  "TV board": "TV-tavle",
  "Kaizena Flow's day on a TV in the office: plan sales against the goal, the way from a visit to a paying store, sign-ups by channel, live.":
    "Kaizena Flows dag på en TV på kontoret: abonnementssalg mot målet, veien fra et besøk til en butikk som betaler, registreringer per kanal, direkte.",
  Extensions: "Utvidelser",
  "The paid extensions: their sizes and prices, the bundles, and what each plan includes.":
    "De betalte utvidelsene: størrelsene og prisene, pakkene, og hva hvert abonnement gir.",
  Accounts: "Kontoer",
  "Each account's billing, and the move of accounts billed store by store to one plan.":
    "Hver kontos fakturering, og flyttingen av kontoer som faktureres butikk for butikk til ett abonnement.",
  "Access requests": "Forespørsler om tilgang",
  "Search test": "Søketest",
  "VAT rates": "Mva-satser",
  "Kaizena Flow's plans, their prices and fees, synced to Stripe.": "Kaizena Flows abonnementer, prisene og gebyrene deres, synkronisert med Stripe.",
  "Every feature with a tick for each plan that includes it: the comparison stores see.":
    "Hver funksjon med en hake for hvert abonnement som har den: sammenligningen butikkene ser.",
  Reminders: "Påminnelser",
  "Emails to owners who left a plan checkout.": "E-poster til eiere som forlot kjøpet av et abonnement.",
  Discounts: "Rabatter",
  "Discount codes for stores' plans.": "Rabattkoder for butikkenes abonnementer.",
  Referrals: "Verving",
  "Kaizena Flow's referral program: commission, referrers, referred stores.": "Kaizena Flows vervekampanje: provisjon, ververe og vervede butikker.",
  "Kaizena Flow's support desk: conversations with visitors of Kaizena Flow's site and owners asking Kaizena Flow, live.":
    "Kaizena Flows kundestøtte: samtaler med besøkende på Kaizena Flows nettsted og eiere som spør Kaizena Flow, mens de pågår.",
  "How Kaizena Flow's own desk did: conversations, the AI alone, waiting times, ratings and topics.":
    "Hvordan det gikk med Kaizena Flows egen kundestøtte: samtaler, det KI-en tok alene, ventetider, vurderinger og emner.",
  Stores: "Butikker",
  "Each store's support in figures: counts and rates only, never a conversation.": "Hver butikks kundestøtte i tall: bare antall og andeler, aldri en samtale.",
  "Texts Kaizena Flow's people put in an answer with / in the inbox, filled in with names.":
    "Tekster Kaizena Flows folk setter inn i et svar med / i innboksen, fylt ut med navn.",
  "Kaizena Flow's public site chat assistant and its knowledge base.": "Chatassistenten på Kaizena Flows offentlige nettsted og kunnskapsbasen dens.",
  "Who answers Kaizena Flow's visitors (the assistant alone, the AI first, or people only), opening hours, email follow-up and how long conversations are kept.":
    "Hvem som svarer Kaizena Flows besøkende (bare assistenten, KI først eller bare mennesker), åpningstider, oppfølging på e-post og hvor lenge samtaler lagres.",
  "Kaizena Flow's logos, icon, business details and which menus its standard header and footer show.":
    "Kaizena Flows logoer, ikon, opplysninger om virksomheten og hvilke menyer standard topptekst og bunntekst viser.",
  "Every store's A/B tests: what is running, what needs a look and what waits for a decision.":
    "Alle butikkers A/B-tester: hva som pågår, hva som bør ses på og hva som venter på en avgjørelse.",
  "The search experiment: keyword against hybrid search.": "Søkeeksperimentet: søkeord mot hybridsøk.",
  SEO: "SEO",
  "How search engines and AI crawlers see Kaizena Flow's site.": "Hvordan søkemotorer og KI-roboter ser Kaizena Flows nettsted.",
  Cookies: "Informasjonskapsler",
  "Kaizena Flow's cookies, tracking tools and consents.": "Kaizena Flows informasjonskapsler, sporingsverktøy og samtykker.",
  "VAT categories and rates per country with history, the rates nobody has verified yet, and how shipping is taxed.":
    "Kategorier og satser for merverdiavgift per land med historikk, satsene ingen har bekreftet ennå, og hvordan frakt avgiftsberegnes.",
  "Data retention": "Lagringstid",
  "Record of processing": "Behandlingsprotokoll",
  "What Kaizena Flow does with personal data, purpose by purpose (GDPR Art. 30), drawn from the register.":
    "Hva Kaizena Flow gjør med personopplysninger, formål for formål (GDPR art. 30), laget fra registeret.",
  "How long each kind of personal data is kept, where each period comes from, and what the daily job removed.":
    "Hvor lenge hver type personopplysninger lagres, hvor hver periode kommer fra, og hva den daglige jobben har fjernet.",
  "Deals: what they may bring and when, how they move from stage to stage, who won and lost, and how long a deal takes to win.":
    "Avtaler: hva de kan gi og når, hvordan de går fra trinn til trinn, hvem som vant og tapte, og hvor lang tid det tar å vinne en avtale.",
  "Kaizena Flow's own news to Slack, Zapier or Make: a store asked for, made or opened, a plan started or ended, a notice of illegal content.":
    "Kaizena Flows egne nyheter til Slack, Zapier eller Make: en butikk det er bedt om, som er laget eller åpnet, et abonnement som startet eller sluttet, en melding om ulovlig innhold.",
  "When something happens on the platform, or at a set time: check and act. An email to the owners, a Slack message or a signed request.":
    "Når noe skjer på plattformen, eller til en fast tid: sjekk og gjør noe. En e-post til eierne, en melding i Slack eller en signert forespørsel.",
  "Google reviews": "Google-omtaler",
  "Kaizena Flow's own Google reviews for testimonials.": "Kaizena Flows egne Google-omtaler til anbefalinger.",
  "Kaizena Flow's own Instagram account, for the Instagram feeds on its pages.": "Kaizena Flows egen Instagram-konto, til Instagram-feedene på sidene.",
  Stripe: "Stripe",
  "Kaizena Flow's Stripe webhooks per mode, the default fee per sale and the checkout's look.":
    "Kaizena Flows Stripe-webhooks per modus, standardgebyret per salg og utseendet på kassen.",
  "Kaizena Flow's default AI provider and models.": "Kaizena Flows standard KI-leverandør og modeller.",
  "AI usage": "KI-bruk",
  "AI manager notices": "Varsler fra KI-assistenten",
  "100-day challenge": "100-dagersutfordringen",
  "Every store the autopilot runs alone for 100 days: what holds it up, what waits on its owner, its AI cost and the three ratios; setting and ending a challenge.":
    "Hver butikk autopiloten driver alene i 100 dager: hva som holder den igjen, hva som venter på eieren, KI-kostnaden og de tre forholdstallene; å sette og avslutte en utfordring.",
  "Usage and limits": "Bruk og grenser",
  "Status page": "Statusside",
  "Incidents": "Hendelser",
  "Admin use": "Bruk av adminen",
  "Where owners find the admin hard.": "Hvor eierne synes adminen er vanskelig.",
  "Kaizena Flow's own projects and checklists, in its store.": "Kaizena Flows egne prosjekter og sjekklister, i butikken.",
  "Kaizena Flow's own courses and lessons, in its store.": "Kaizena Flows egne kurs og leksjoner, i butikken.",
  "Every error and warning the platform meets and every improvement suggested: what needs you, what is being fixed and what was fixed.":
    "Alle feil og advarsler plattformen møter og alle forbedringer som foreslås: det som trenger deg, det som rettes og det som er rettet.",
  "Content notices": "Meldinger om innhold",
  "AI assistants and apps": "AI-assistenter og apper",
  "The AI assistants and apps people connected through Kaizena Flow's sign-in, to verify or block.": "AI-assistentene og appene folk har koblet til gjennom Kaizena Flows innlogging, til å bekrefte eller blokkere.",
  "App listings": "Appoppføringer",
  "Apps that ask to be listed in the app directory, to approve or decline.": "Apper som ber om å bli oppført i appkatalogen, til å godkjenne eller avslå.",
  "Connected apps and assistants": "Tilkoblede apper og assistenter",
  "The AI assistants and apps you let work with your stores, and Disconnect.": "AI-assistentene og appene du har latt jobbe med butikkene dine, og Koble fra.",
  Developer: "Utvikler",
  "Developer mode and your apps for many stores: make one, its secrets, and how many stores installed it.":
    "Utviklermodus og appene dine for mange butikker: lag en, hemmelighetene dens, og hvor mange butikker som har installert den.",
  "Notices people sent about illegal content on stores, each decided with its reason (DSA).": "Meldinger folk har sendt om ulovlig innhold i butikker, hver avgjort med begrunnelse (DSA).",
  "The public status page: each part's checks every five minutes, incidents to post and update, and their subscribers.": "Den offentlige statussiden: sjekkene av hver del hvert femte minutt, hendelser å legge ut og oppdatere, og abonnentene.",
  "Your domains": "Domenene dine",
  "Every domain you hold, which store uses it, renewal, DNS and moving it.": "Alle domenene du har, hvilken butikk som bruker dem, fornyelse, DNS og flytting.",
  "Domains stores buy through Kaizena Flow: prices per currency, which stores may buy, registrations and purchases that need a look.":
    "Domener butikker kjøper gjennom Kaizena Flow: priser per valuta, hvilke butikker som kan kjøpe, registreringer og kjøp som må ses på.",
  Limits: "Grenser",
  "What each plan includes of storage, products, staff, domains, emails, AI and traffic, and the default for stores without a plan.":
    "Hva hvert abonnement inkluderer av lagring, produkter, ansatte, domener, e-post, KI og trafikk, og standarden for butikker uten abonnement.",
  "What each store you own has used this month, against what its plan includes.": "Hva hver butikk du eier har brukt denne måneden, mot det abonnementet inkluderer.",
  "What every store used this month against its limits: storage, products, staff, visits, emails and AI.":
    "Hva hver butikk har brukt denne måneden mot grensene sine: lagring, produkter, ansatte, besøk, e-poster og KI.",
  "What every store, owner and Kaizena Flow itself used of the AI.": "Hva hver butikk, hver eier og Kaizena Flow selv har brukt av KI-en.",
  "AI prices": "KI-priser",
  "What each model costs per million tokens, per picture, per audio minute and per million characters, so the usage pages can show cost.":
    "Hva hver modell koster per million tokens, per bilde, per lydminutt og per million tegn, så sidene om bruk kan vise kostnaden.",
  "Every email Kaizena Flow and the stores sent, and email setup.": "Alle e-poster Kaizena Flow og butikkene har sendt, og oppsettet for e-post.",
  Languages: "Språk",
  "The languages stores can offer, and where each one's interface text stands.": "Språkene butikkene kan tilby, og hvor langt grensesnittekstene på hvert har kommet.",
  "What platform admins and the platform did: two-step sign-in events, approvals and settings, with who did it and when.":
    "Hva plattformadministratorene og plattformen har gjort: hendelser med totrinnsinnlogging, godkjenninger og innstillinger, med hvem som gjorde det og når.",
  "Everything that makes Kaizena Flow's own site: build its pages and blog, keep its pictures, menus, header, footer and fonts.":
    "Alt som utgjør Kaizena Flows eget nettsted: lag sidene og bloggen, og ta vare på bildene, menyene, toppteksten, bunnteksten og skrifttypene.",
  "Kaizena Flow's own site, money and tax, AI, apps and connections, privacy and law, and how the platform runs.":
    "Kaizena Flows eget nettsted, penger og avgifter, KI, apper og tilkoblinger, personvern og lovkrav, og hvordan plattformen drives.",
  // The platform's Settings in six groups (D884); Site and AI are the store's words above.
  "Money and tax": "Penger og avgifter",
  "Apps and connections": "Apper og tilkoblinger",
  "Privacy and law": "Personvern og lovkrav",
  "Running the platform": "Driften av plattformen",
  Home: "Hjem",
  Themes: "Temaer",
  Plans: "Abonnementer",

  // The owner's level; Account's three groups (D884).
  Personal: "Personlig",
  "Billing and usage": "Fakturering og bruk",
  "Apps and themes": "Apper og temaer",
  "Your account": "Din konto",
  "Your name, picture, password, light or dark, and Kaizen Life.": "Navnet ditt, bildet, passordet, lyst eller mørkt, og Kaizen Life.",
  Appearance: "Utseende",
  "Light or dark and the admin's colour scheme, with every scheme shown side by side.":
    "Lyst eller mørkt og fargeskjemaet til administrasjonen, med alle skjemaene vist side om side.",
  "Kaizena Flow support": "Kundestøtte fra Kaizena Flow",
  "Ask Kaizena Flow for help with your stores or your account, and read the answers.":
    "Be Kaizena Flow om hjelp med butikkene dine eller kontoen din, og les svarene.",
  "The plan of each store you own, what it costs and when it renews.": "Abonnementet til hver butikk du eier, hva det koster og når det fornyes.",
  "The extensions your account has, their trials and prices, and adding or ending one.": "Utvidelsene kontoen din har, prøveperiodene og prisene, og å legge til eller avslutte en.",
  "Add to your account": "Legg til på kontoen",
  "An online store or another extension, one press each to start its free trial.": "En nettbutikk eller en annen utvidelse, ett trykk hver for å starte den gratis prøveperioden.",
  "What the AI used for the stores you own, with what it cost.": "Hva KI-en har brukt for butikkene du eier, med hva det kostet.",
  "What the AI manager finished or waits on while you were away, in every store.": "Hva KI-assistenten gjorde ferdig eller venter på mens du var borte, i alle butikker.",
  "Your referral link, the stores that opened through it and your credit.": "Vervelenken din, butikkene som åpnet gjennom den og kreditten din.",
  "Your themes": "Dine temaer",
  "The looks you shared as themes, their review, and how many stores use your themes.": "Utseendene du har delt som temaer, gjennomgangen av dem, og hvor mange butikker som bruker temaene dine.",
  WordPress: "WordPress",
  "The WordPress plugin, and the sites connected to show your products.": "WordPress-utvidelsen, og nettstedene som er koblet til for å vise produktene dine.",
  Income: "Inntekter",
  Expenses: "Utgifter",
};
