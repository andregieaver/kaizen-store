---
title: Bygg sider i sidebyggeren
summary: Lag en side av rader, kolonner og komponenter, rett tekstene der de står, lagre et utkast, publiser og velg forsiden.
track: owners
section: website
kind: how-to
areas: [website]
features: []
plans: []
admin: /admin/{store}/pages
order: 10
checked: 2026-11-04
sources: [D42, D46, D53, D54, D55, D83, D92, D98, D112, D113, D125, D126, D127, D179, D191, D192, D305, D338, D340, D432]
---

## Start en side

Åpne **Nettsted** i menyen og velg [Sider](/admin/{store}/pages). Trykk **Ny side** og skriv en tittel under **Tittel og adresse**.
Adressen til siden lages fra tittelen mens du skriver; du kan endre den hvis du vil.

En ny side er et utkast: besøkende ser ingenting av den før du publiserer den, så du kan lagre så ofte du vil underveis.

> [!TIP]
> **Lag med KI** på listen over sider spør deg om siden du vil ha, og skriver og bygger den som et utkast du kan endre.

## Slik er en side bygget opp

En side består av rader. En rad har kolonner side om side, og hver kolonne har komponenter: en tekst, en overskrift, et bilde, en knapp,
et rutenett med produktene dine og mer. På telefoner legges kolonnene i en rad under hverandre.

Sidebyggeren har tre deler:

- **Byggeklosser** til venstre, med fanene **Komponenter**, **Rader**, **Lagret**, **Maler** og **Kontroller**.
- Lerretet i midten: siden slik besøkende vil se den.
- Innstillingene for siden til høyre: tittel og adresse, bilde, søk og deling.

### Legg til en rad

Åpne **Rader** og dra et oppsett inn på siden: én til seks kolonner, eller kolonner med en sidekolonne. Du kan også trykke på den lille
**+** i hjørnet av et oppsett for å legge det til nederst på siden.

### Legg til en komponent

Åpne **Komponenter** og dra en komponent inn i en kolonne. Eller trykk på den lille **+** i hjørnet av den: den havner nederst i kolonnen
du sist arbeidet i, eller i en ny rad nederst på siden hvis du ikke har arbeidet i noen ennå. Innstillingene åpnes med en gang, klare til
å fylles ut.

### Endre, flytt og slett

Pek på en rad, en kolonne eller en komponent, eller trykk på den, så kommer verktøyene fram: et håndtak å dra i, skiftenøkkelen
(**Innstillinger**), **Dupliser** og **Slett**. Sletter du noe med tekst, blir du spurt først.

Skiftenøkkelen åpner innstillingene i fire faner: **Generelt**, **Stil**, **Bevegelse** og **Avansert**.

En klasse du skriver under **Avansert**, er til din egen CSS (**Egen CSS** i linjen nederst): skriv regelen der, så vises den både
på lerretet og på nettstedet. Et klassenavn fra byggerens eget verktøysett kan vises på lerretet uten å vises på det publiserte
nettstedet, så ikke stol på et slikt.

### Rett tekst der den står

Trykk én gang på en overskrift eller en tekst på lerretet og skriv: den ser ut slik den vil gjøre på nettstedet. **Esc** setter ordene
tilbake, og trykker du et annet sted, er du ferdig. Trykk to ganger, eller bruk skiftenøkkelen, for å åpne innstillingene i stedet.

## Lagre og publiser

Linjen nederst i sidebyggeren har det du trenger:

- **Lagre utkast** tar vare på arbeidet. Besøkende ser fortsatt siden slik den sist ble publisert.
- **Publiser** legger siden ut på nettstedet. Når den er publisert, står det **Publiser endringene** på knappen.
- **Forhåndsvis utkast** åpner utkastet slik nettstedet vil vise det; **Vis siden** åpner siden som er publisert.
- **Avpubliser** tar siden av nettstedet. Den er et utkast igjen.

Listen over sider viser hver side som *Utkast*, *Publisert* eller *Publisert, utkastet har endringer*.

Endrer du adressen til en publisert side, sørger publiseringen for at den gamle adressen fører til den nye for godt, så lenker og
søkeresultater fortsetter å virke.

Finner fanen **Kontroller** en feil som stopper publiseringen, velger du mellom **Rett først** og **Publiser likevel**. Publiserer du
likevel, skrives det i aktivitetsloggen.

### Publiser senere

Når siden er lagret, trykker du **Planlegg** ved siden av Publiser. Velg **Dag** og **Klokkeslett** etter butikkens klokke, og trykk
**Planlegg**: utkastet slik det er da, blir publisert. For et salg som slutter, åpner du først **Sett versjonen fra før tilbake senere**
og velger når siden skal bli som før. En plan venter så lenge butikken ikke er åpnet. **Avbryt planen** stopper den.

### Vis et utkast til noen

**Del** lager en lenke som viser utkastet til alle som har den, uten å logge inn, i 1, 7 eller 30 dager. Søkemotorer ser den aldri.
Kopier lenken når den er laget: den vises bare én gang. **Trekk tilbake** stopper den med en gang.

## Angre, gjør om og versjoner

Pilene ved siden av Publiser er **Angre** og **Gjør om**, det samme er Ctrl+Z og Ctrl+Shift+Z (⌘ på Mac). De går opptil 100 steg
tilbake og fram.

**Versjoner** viser hvordan siden var ved hver lagring, hver publisering og hver endring gjort på nettstedet, de 50 nyeste. Trykk **Bruk
denne versjonen** for å hente en inn i sidebyggeren som endringer som ikke er lagret: ingenting endres på nettstedet før du lagrer eller
publiserer, og **Angre** tar den bort igjen. **Sammenlign med redigeringen** viser først hva som er forskjellig.

## Vis en del bare en periode

Hver rad, kolonne og komponent har **Vis fra** og **Vis til** nederst i fanen **Generelt**, i butikkens tidssone. La ett av feltene stå
tomt for ingen grense. Utenom disse tidene utelates delen fra siden, og lerretet merker den *Tidsstyrt*. **Fjern datoene** tar dem bort.

## Velg forsiden

På listen over sider, under **Forside**, velger du hva butikken åpner med (**Butikken din åpner med**): **Alle produkter**, eller en av
de publiserte sidene dine. Trykk **Lagre**. Avpubliseres den siden senere, ser kundene produktene dine til du publiserer den igjen.

Vil du starte forsiden fra en demobutikk, bruker du **Forsider fra demobutikkene** på samme liste og trykker **Bruk denne forsiden**.
Den følger temaet ditt; ordene og bildene er demobutikkens til du endrer dem. **Sett tilbake forsiden din** henter fram den du hadde.

## Flere valg

### Bruk en del om igjen

- **Lagre en del.** Åpne skiftenøkkelen på en rad, kolonne eller komponent og velg **Lagre som …**. Den står da under **Lagret**, klar til
  å dras inn på hvilken som helst side. En global del er lik på alle sider som bruker den: endrer du den ett sted, endres den overalt.
- **Maler.** Fanen **Maler** viser malene du har slått på: Kaizena Flows egne, og de som er delt fra de andre butikkene dine eller av
  andre butikkeiere. Trykk **Forhåndsvis** for å se først, eller **Bruk** for å legge til en kopi. **Bla gjennom maler** slår på flere.
- **Oppsettet til en hel side.** **Lagre som mal** i linjen nederst tar vare på radene. Bruker du et sideoppsett, blir du spurt om det
  skal erstatte radene dine eller legges etter dem.
- **Dupliser** i linjen nederst, eller **Lag kopi** på listen over sider, lager en kopi med tittelen **Kopi av …** som et upublisert utkast.

### Skjermstørrelser

Trykk **Skjermstørrelser** for å redigere for én skjermstørrelse: **Liten** (telefoner), **Middels**, **Stor** eller **Ekstra stor**. En
innstilling du endrer da, gjelder den størrelsen og de mindre. For å skjule en del på en størrelse åpner du skiftenøkkelen, deretter
**Avansert**, **Synlighet**.

### Språk og land

I en butikk med flere språk bygges en side én gang, på hovedspråket. Velg et annet språk under **Språk** i innstillingene for siden for
å oversette ordene; **Oversett med KI** fyller inn det som mangler. En tekst du ikke oversetter, vises på hovedspråket.

I en butikk som selger i flere land, holder **Bare noen land** under **Land** siden til landene du krysser av for. Ellers vises, listes
og finnes den ikke.

### Søkemotorer og deling

Under **Søk og deling** gir du siden en egen tittel og beskrivelse til søkeresultatene; tomme felt bruker tittelen og starten av teksten.
**Søkemotorer** og **KI-assistenter** lar dem lese siden, eller ber dem holde seg unna. Butikken som helhet stilles inn under
[SEO og synlighet](/docs/owners/website/seo-redirects-and-domains).

### Spesialsider og alle produkter

Under **Spesielle sider** på listen over sider kan bloggsiden, søkesiden, 404-siden og arbeidssidene, som handlekurven, også bygges i
sidebyggeren. Velg en av de publiserte sidene dine for hver av dem, eller trykk **Start fra en ny side**: da lages en side som ligner
standardsiden, den publiseres på plassen og åpnes. Under **Side for alle produkter** kan en av sidene dine ta plassen til standardlisten over
produkter.

### Rett tekst på nettstedet

Logg inn, åpne en av de publiserte sidene dine på nettstedet og trykk **Rediger tekst** ved siden av **Rediger siden**. Trykk på en overskrift eller
en tekst, skriv, og trykk *Save*. Topptekster, bunntekster, oversettelser og deler som deles med andre sider, endrer du i sidebyggeren.
