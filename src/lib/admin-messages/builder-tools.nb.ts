/**
 * The page builder's newer tools (D978 to D987: layers, edit together, snapping, the spacing scale, a locked layout, editing together) and
 * who reads past a page's lock line (D974, D979, D981), in a file of their own so the builder's catalogue stays under the source-size
 * ratchet. `builder.nb.ts` spreads them, so BUILDER_WORDS still holds every group.
 */
export const builderToolsNb = {
  /** A locked layout (D986): the page settings' switch, the note in place of the sidebar and the bar over the canvas. */
  layoutLock: {
    title: "Lås oppsettet",
    hint: "Andre som redigerer siden, endrer bare tekst, bilder og lenker. Du kan fortsatt endre alt.",
    note: "Bare tekst og bilder",
    how: "Oppsettet på denne siden er låst. Trykk på en tekst på siden for å skrive i den, eller på en del for å endre tekst, bilde eller lenke.",
    whoChanges: "Oppsettet endres av noen som kan endre innstillingene for nettstedet.",
    change: "Endre oppsettet",
    changeHint: "Alle verktøy, for dette besøket. Siden forblir låst for de andre.",
    open: "Du har alle verktøy. Oppsettet forblir låst for de andre.",
    back: "Tilbake til tekst og bilder",
  },
  together: {
    button: "Rediger samlet",
    hint: "Velg to eller flere deler av samme slag, som tre overskrifter, for å redigere dem samlet.",
    on: "Du redigerer {n} deler samlet: hver endring her gjøres på alle. Tekst, bilder og lenker forblir deres egne.",
    stop: "Rediger bare denne",
  },
  spaceScale: {
    none: "Ingen",
    inside: "Luft inni",
    outside: "Over og under",
    gap: "Luft mellom kolonnene, i trinn",
    pixels: "{n} px",
  },
  snap: {
    move: "Dra for å flytte den. Den fester seg til kantene og midtene på delene rundt: hold Alt for å plassere den fritt, Shift for å holde den rett, Esc for å sette den tilbake.",
  },
  /** Lag (D978): siden som et tre i sidepanelet. */
  layers: {
    intro: "Alle delene av siden. Velg en for å finne den, dra den for å flytte den, dobbeltklikk navnet for å gi den nytt navn.",
    tree: "Sidens deler",
    column: "Kolonne {n}",
    hide: "Skjul {what} for besøkende",
    show: "Vis {what} for besøkende",
    hidden: "Skjult for besøkende",
    some: "Vises for noen besøkende eller på noen skjermstørrelser: se Synlighet",
    rename: "Navn på {what}",
    moved: "Flyttet {what}.",
    empty: "Ingen deler ennå. Legg til en rad fra Byggeklosser.",
    keys: "Piltastene går gjennom delene, Enter åpner innstillingene, F2 gir nytt navn, Ctrl eller ⌘ + ↑ eller ↓ flytter én plass.",
  },
  /** Who reads past a page's lock line (D974, D979): the *Who may read it* card's lock field, handed with the settings panel's words. */
  lock: {
    legend: "Etter låselinjen",
    none: "Alle leser alt",
    email: "Alle som oppgir e-posten sin",
    members: "Medlemmer med en plan",
    hint: "Starten er gratis for alle, også søkemotorer. Leserne skriver e-posten sin og koden de får tilsendt, og leser videre.",
    membersHint: "Eller hold den for medlemmer: de logger inn med e-posten sin, og andre får se planene dine.",
    line: "En stiplet linje på siden viser hvor leserne stopper. Flytt porten for å flytte den; e-postboksen i den har egne ord.",
    anyPlan: "Hvilken som helst plan",
    somePlans: "Bare disse planene",
    accountsOff: "Leserne åpner en lås ved å logge inn, og kundekontoene dine er slått av.",
    accountsLink: "Slå på kundekontoer",
    pass: "Lesere som betaler for siden",
    passHint: "Leserne betaler én gang i kassen din og leser videre. Prisen lagres med en gang; låsen vises når du publiserer.",
    price: "Pris i {country}",
    usePrice: "Lås med denne prisen",
    savePrice: "Lagre prisen",
    saving: "Lagrer …",
    saved: "Lagret",
    noPrice: "Bare noen som kan endre produkter, setter prisen på siden.",
    customise: "Tilpass",
    stays: "Hvor lenge den er åpen",
    forGood: "For alltid",
    forDays: "Et antall dager",
    days: "Dager",
    otherPrices: "Priser i andre land",
    byRule: "Prisregelen din",
    sameAs: "Som i {country}",
    notSold: "Selges ikke der",
    free: "La lesere åpne noen låste sider gratis hver måned",
    freeCount: "Gratis sider i måneden",
    freeHint: "Telles på hele nettstedet, for lesere som tillater informasjonskapsler for preferanser. Alle andre møter låsen.",
  },
  /** Editing a page together (D987): who else has the page open, and a newer version saved since it was read. */
  coEdit: {
    here: "Også på denne siden: {names}",
    someone: "Noen",
    newer: "{name} lagret denne siden etter at du åpnet den.",
    newerMine: "Du lagret denne siden i et annet vindu etter at dette åpnet den.",
    load: "Hent den nyere versjonen",
    saveOver: "Lagre min over den",
    saveOverHint: "Den nyere versjonen blir liggende i Versjoner.",
  },
};
