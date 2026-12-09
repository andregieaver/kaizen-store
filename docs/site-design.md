# Kaizena Flow's own site: the design

**Read this before making or changing any page of kaizenaflow.com.** It records the look of the platform's own site, so a new page is
built to match it. When the owner changes the look in the builder, this file is corrected to match: the site is the truth, this file
describes it.

**The site is ink since 9 December 2026** (the site switch the owner approved, `docs/site-pages/README.md`, *The switch*). Section 0
describes it and wins over everything after it. Sections 1 to 10 record the sand look the owner made before (read from production on
4 November 2026): kept for its history and for what still holds where section 0 says so (the words' rules in 2, the checks in 8, the steps in 9).

## 0. The ink look (live since 9 December 2026)

A deep, nearly neutral black with no glow; large, tight headlines in Mona Sans, each a sentence and a quieter continuation; the product
shown in its own windows, drawn in the page; hairlines rather than cards; one crafted thing per page. Every page is made by a generator in
`docs/site-pages` (its README says how to run one), never by hand in the builder, so the next change is a change to the generator.

### 0.1 Where it lives

The site is served from Kaizena Flow's own store (D484): the house store `kaizenaflow` (`316da88c-73eb-40c6-990e-792997cf21fe`).

| What | Where | Made by |
|---|---|---|
| The pages (42) | `commerce.pages` of the house store, `type` `page` | one generator each, `docs/site-pages/*.test.ts` (the table in its README) |
| The header and the footer | the house store's rows `a0baeeab-c965-4124-acb5-8637ce45c309` (`custom-header`) and `606825da-0673-46c4-a85b-1e01225b3093` (`custom-footer`) | `chrome.test.ts` |
| The main menu | `commerce.menus` `68c9d569-7903-405e-9ce9-efacaa869ff0`, the store's `header_menu_id` (the old menu `2d9c698a-…` is kept, unused) | `chrome.test.ts` |
| The theme | `commerce.stores.theme`: base *minimal*, mode **dark**, both modes in the ink colours (0.2), headings Mona Sans, words Inter | `chrome.test.ts` (`inkTheme`) |
| The site CSS | `commerce.stores.custom_css` (the old one kept in `commerce.css_versions`): the frosted header, the menus' panels, the footer's links | `chrome.test.ts` (`SITE_CSS`) |
| The theme store's two pages | `commerce.pages` with `store_id` null: `theme-store`, `theme-page` | their generators |

The menu: *Product* (a mega menu: *Sell*, *Build*, *Grow*, *Run*, and *The AI manager* as a raised card with *How to get started* and
*Try the builder*), *Pricing*, *Switch* (moving a store and the comparisons), *Company*, *Docs*; *Start your store* at the right. The footer:
the logo and the one-line promise, the newsletter, then the whole site map in six columns (three rows of two on a phone), then the company's
details, the legal pages and the languages. The pages and their order are in `docs/site-pages/site-map.md`; the 19 old addresses that
redirect, and where to, in `switch-plan.ts`.

The pages that are not the store's are ink too: the platform's own routes on the host (sign-up and its confirmation and extensions,
status, the notice form, support, get-domain, unsubscribe, the theme store) are drawn with the store's theme, CSS, header and footer
(`PlatformRoot`, D948), and the pages before signing in (sign-in, the two-step pages, a forgotten password, the OAuth consent) with the
ink colour roles of `src/components/admin/ui/focus-ink.ts`. A change of palette is made in all three: `ink.ts`, the store's theme and `focus-ink.ts`.

### 0.2 The palette

Two colours carry meaning and do nothing else: Indigo is the AI manager's, Saffron the owner's yes. Use these, never a new colour without the owner.

| Name | Colour | Used for | On Ink |
|---|---|---|---|
| Ink | `#0c0d12` | the page and every row, so rows meet without a seam; text on the Paper button | |
| Graphite | `#16171e` | raised: the app windows, a band that stands apart, the menus' panels, the mega menu's AI card | |
| Seam | `#272933` | hairlines: between parts, round windows and panels | |
| Deep | `#08090c` | the footer | |
| Paper | `#f3f2ee` | headlines, the bold lead of a paragraph, the main button | 17.3:1 |
| Mist | `#c5c7d0` | words | 11.5:1 |
| Stone | `#8b8e9a` | a headline's quieter half (`kf-quiet`), small print, the menu's group names | 5.9:1 |
| Indigo | `#a6aeff` | the AI manager: its icons and marks, text links | 9.4:1 |
| Saffron | `#ffc35c` | what waits for the owner's yes, nothing else | 12.2:1 |
| Backdrop | `#252950` → `#15162a` → `#0e0f15` | a window's panel only: a still radial blur behind the window's top (`BACKDROP`) | |

The values are in `docs/site-pages/ink.ts`; a change there is a change to every page the next time they are built.

### 0.3 Type and buttons

- **Headlines**: Mona Sans 600, set tight (-0.035em for the 64 px `h1`, -0.025em for the 48 px `h2`), 40 px on a phone. A headline is a short
  sentence and a quieter phrase in Stone: `quiet()` writes `<span class="kf-quiet">`. What more there is to say goes in the paragraph under it.
  No eyebrow over a headline (the dual heading of 5.1 is gone), no single word in another colour, no gradient text.
- **Words**: Inter, Mist, 17 to 19 px; a paragraph may start with a bold lead in Paper.
- **Left-aligned**, the hero too; only a page's last row is centred.
- **The main action**: one Paper pill (*Get Started with Flow* → `/sign-up`, or the page's own), with a text link in Indigo beside or under it
  for the closest way to try or see it. Never a second button.
- **Motion**: the hero's headline comes into focus as the page opens, the lead follows, a window settles as it comes into view. Nothing else
  moves by itself, and nothing moves with reduced motion.

### 0.4 The recipes

A page's generator calls `inkSite(key)` (`docs/site-pages/ink-rows.ts`), which gives the language switch (`L(en, nb)`: every line in English and
Norwegian), ids that stay the same every build, and the rows:

| Recipe | The row |
|---|---|
| `hero` | the headline at the left; the lead, the main action and a text link at the right |
| `win` and `stage` | the product as an `appPreview` window (a side list, parts of lists, chats or cards) on the Backdrop panel: the page's picture |
| `list` | a headline column that stays in view while a list of named parts (Indigo icon, Paper name, Mist line) passes beside it |
| `band` | a raised Graphite band of three or four facts side by side |
| `questions` | the questions, as hairline accordions |
| `worksWith` | the tools it works with, in pairs, and what the AI manager does with them |
| `end` | the last row, centred: a headline, a line and the main action |

`inkPageDoc()` puts a page together (title, slug, search texts, the rows, the page's CSS from `inkCss()`), and `bilingual()` builds it twice
and keeps the Norwegian as its `nb-NO` translation, as the builder's translation view saves it. Pictures are drawn windows of the real
screens, never stock photos, and each has its alt text.

### 0.5 The words

Section 2's rules hold, with these changes: features are named by what a person gets, as the menu names them (*Online store*, *Support
desk*, *The AI manager*), not *Kaizena …* product names; headlines are in sentence case; the voice is plain and calm rather than playful.
Every claim is what the product does today (the feature's file in `docs/` and its *What is built*); what is planned is left out rather than
marked *Coming soon*. Every line has its Norwegian beside it.

### 0.6 Checks and a new page

- The checks of section 8, without the sand rows' text-colour rule (every row is Ink).
- `switch.test.ts` fails when a published page links to an address that is not live or that redirects: link to the page itself.
- A new page: a generator from `inkSite`, run, then saved as a **draft** with `save-page.py` (the README); the owner publishes it. Add it to
  `site-map.md`, and to the menu and the footer in `chrome.test.ts` if the owner wants it there.

---

*The sand look, before 9 December 2026: sections 1 to 10 are history where section 0 says otherwise.*

## 1. Where the site lives

Nothing of the site's look or words is in code. All of it is data in the production database (Supabase `ybsozesfuxuitoacntfo`):

| What | Where | Edited at |
|---|---|---|
| Pages, header, footer | `commerce.pages` with `store_id` null (`type` `page`, `header`, `footer`) | Website → Pages, `/admin/platform/pages` |
| Theme, fonts, site CSS, which header, footer and menu | `commerce.platform_settings` (`theme`, `fonts`, `custom_css`, `header_id`, `footer_id`, `header_menu_id`) | Website → Design, and the builder's Theme tab |
| Text styles (`ts-…` classes) | `commerce.text_styles` with `store_id` null | The builder's *Style* menu |
| Main menu | `commerce.menus` *Main menu* (`f01f9fbd-0de9-46ca-9821-8734c542a7da`) | Website → Menus |
| Pictures | the media library, `product-media/platform/…` in Storage | Media |

A page's content is the JSON the builder saves (`PageContent`, checked by `pageInput` in `src/lib/page-content.ts`): rows of columns of
blocks, each with optional settings, and settings per screen size under `at` (`sm` is a phone, `md` a tablet; `lg` and `xl` are wide).
The rules for pages are in `docs/rules/admin/website.md` (*Pages*).

## 2. Who a page is for, and the words

Every page serves Homer first (CLAUDE.md, Conventions): one idea per row, one clear button, words for what he gets, nothing to understand
before pressing it. Lisa's detail goes in the documentation (`/docs`) or one link away, never in Homer's way.

- **The name** is *Kaizena Flow*, shortened to *Flow* (*Get Started with Flow*, *About Flow*). Products are named *Kaizena …*: *Kaizena
  Store Manager*, *Kaizena Page Builder*, *Kaizena Theme Store*, *Kaizena Growth Engine*, *Kaizena Dream Factory*. Never *Kaizen* or
  *Kaizen Store* in words a visitor reads.
- **The voice**: short, warm, confident, a little playful (*We got you covered!*, *Promote us equals money*). Second person (*your
  store*). No jargon a shop owner would not use (no *CSV*, *DNS*, *redirect*, *handle*, *API* on Homer's pages).
- **A section's text** is a bold lead sentence, then one or two plain sentences: ***No need to hire.*** *Your AI Store Manager takes care of
  business.* Keep each to about 25 words.
- **Headings** are in title case for product names and short claims (*Move Your Store for Free*, *Kaizena Theme Store*) and sentence case
  for questions and longer lines (*What is Kaizena Flow?*, *Do you need assistance?*).
- **Claims** are only what the product does today (check the feature's file in `docs/` and its *What is built* section). A claim that is
  not built yet says *(Coming soon)* in grey (`greyed-text`).

## 3. The theme

`platform_settings.theme`: base **minimal**, colour mode **auto** (follows the visitor's system; no visitor switch).

| Setting | Light | Dark |
|---|---|---|
| Background | `#ffffff` | `#1c1c1c` |
| Surface | `#f5f5f4` | `#1c1c1c` |
| Text | `#171717` | `#ededed` |
| Muted text | `#525252` | `#a3a3a3` |
| Accent / accent text | `#171717` / `#ffffff` | `#ededed` / `#0a0a0a` |
| Border | `#e5e5e5` | `#2e2e2e` |

- **Fonts**: headings **Montserrat**, semibold, normal case; body **Inter**, paragraphs **18 px**. *Waterfall* is used only through the
  class `artistic-text`.
- **Buttons**: filled, **pill** corners (radius 63), shadow `md`. Cards' corners medium, fields' small.
- **Layout**: content up to **1440 px**, rows full width, a row's padding 20 px unless set. Breakpoints `md` 768, `lg` 1024, `xl` 1280.
- **Product cards** (not used on the platform's pages): left, square, plain.

### 3.1 The palette

The theme's library holds the site's named colours; use these, never a new colour without the owner.

| Name | Colour | Used for |
|---|---|---|
| brown (*sand*) | `#908064` | the site's signature: every row's gradient, and cards at 6 to 26 % opacity |
| lux-purple | `#242a60` | every button (the site CSS, 3.3), the first part of a dual heading |
| (button hover) | `#394293` | the button's fill under the pointer |
| (icon purple) | `#3a4293` | icon lists' icons |
| green (text style) | `#557400` | the *Green text* style (`ts-green-text`), the word *Flow* |
| Forrest | `#5e7714` | a dual heading's first part where set |
| Dark | `#1c1c1c` | dark bands (the header's announcement row) |
| (card line) | `#c4bcad` | the line round a highlighted card (6.5) |
| (light greys) | `#ededed`, `#f9f7f6`, `#f3f1ec`, `#eae8e3`, `#e1dcd5` | gradients' second colour, the mega menu, the menu's hover |
| blue, blue-green | `#adfeff`, `#00b9be` | the front page's dark draft (8 December 2026), one version back |
| Sea | `#006a85` | kept in the library; the front page's first, light draft used it |
| Light-brown | `#c18a4a` | kept in the library, not used on the pages yet |
| (gradient text) | `#4BD9ED` → `#27B8F4` → `#137DEF` → `#0F4BDF` at 120° | `gradient-text`, `gradient-span`, `gradient-first` |

**The front page's palette** (8 December 2026, the draft of `home`, `docs/site-pages/home.test.ts`). The owner found the old front page's
colours muddy and pulling five ways (sand gradients, navy, green, purple icons, blue gradient text). A first redraw in light water colours
was "a bit dull and corporate"; a second, dark one (navy, cyan glows, a glowing orb) looked like "how we in the nineties pictured how beyond
2000 would be". After research into how pages are made now (`docs/site-pages/README.md`, *Ink*), the page is ink: a nearly neutral black with
no glow anywhere, large tight headlines, crisp product windows and one crafted thing. Two colours mean something and do nothing else:
Indigo, lux-purple lifted for the night, is the AI manager's (its icons, the octopus's pulses, links); Saffron is the owner's yes (the line
beside *always waits*, the boxes of what waits in a preview).

| Name in the generator | Colour | Used for | On Ink |
|---|---|---|---|
| Ink | `#0c0d12` | the page and every row, so rows meet without a seam; text on the Paper button (17.3:1) | |
| Graphite, Seam | `#16171e`, `#272933` | the app previews' windows and the octopus's head; hairlines over the parts, the facts and the last row | |
| Paper | `#f3f2ee` | headlines, the bold lead of a paragraph, the main button | 17.3:1 |
| Mist, Stone | `#c5c7d0`, `#8b8e9a` | words; a headline's quieter continuation (`kf-quiet`) | 11.5, 5.9:1 |
| Indigo | `#a6aeff` | icons, text links, the octopus's dots and pulses | 9.4:1 |
| Saffron | `#ffc35c` | what waits for the owner's yes, nothing else | 12.2:1 |
| Backdrop | `#252950`, `#15162a`, `#0e0f15` | the window's panel only: a still *Radial blur*, from behind the window's top to its corners | |

**Type.** Headlines are Mona Sans (from `commerce.fonts`, loaded by the typography's `family`), weight 600, set tight (-0.035em for the
64 px `h1`, -0.025em for the 48 px `h2`s); words stay Inter. Each headline is short: a sentence and a quieter phrase in Stone, written as
`<span class="kf-quiet">` in the heading's text (the two-tone headline replaces the dual heading, 5.1, on this page), with what more there
is to say in the paragraph under it (`kf-under`). Headlines and the hero are left-aligned; only the last row is centred.

**Layout.** The hero is two columns, the headline beside the lead and the main button, so the product's window shows on the first screen.
The parts are a two-column row whose headline column stays in view (*Stays in view while the row scrolls*) while the eight parts pass beside
it. The three levels are tabs that move on by themselves, each holding a chat of that level at work. Europe is a raised band of Graphite
with its four facts side by side, unlike the parts' list.

**The window's panel** (`kf-stage`) under the hero: the builder's *Radial blur* gradient, still, its focus behind the window's top (50 %,
18 %), a faint lift of indigo falling away to ink. No picture and no page CSS: it is the column's background. (The marbled lines were
tried there on 9 December; the owner found them too much behind the window and asked for a simple radial backdrop.)

**Motion.** All from the builder's own library but the briefing: the headline comes into focus as the page opens (*Blur and rise*), the
lead follows (*Fade up*, 0.3 s), the briefing's lines come in one by one and the week's bars grow (the page's CSS), and the window settles
as it comes into view (*Settle with scroll*). The octopus's arms draw out once as it comes into view, then one arm pulses every few seconds
while it is seen; the levels move on every 7 seconds until a visitor picks one. None of it runs with reduced motion.

The page's own CSS (`content.css`, D100) carries what the builder cannot: the theme's colours turned to Ink (on `html:root[data-store-theme]`
and its `.kz-on-dark` and `.kz-on-light` rows, as specific as the theme's rules and after them), so the header, the bottom bar, the menu and
the app previews are dark; the buttons in Paper over the site CSS's ink (`body .kz-btn`, 3.3); the header frosted (Ink at 78 % with a blur);
the shared footer's brown and sand hidden under `#08090c` with a Seam line; the previews' shadow, grey window dots and Saffron boxes; the
levels' tab names in Mona Sans; and `--kz-sticky-top` at 7rem, under the header. It is
drawn on the front page only: the header and footer elsewhere keep their look. The builder's canvas draws it as the site does: a rule
that starts at `html`, `:root` or `body` starts at the canvas there (`pageRootsAsScope()`). The button pairs' white text (the owner's,
8 December, set while the canvas still missed those rules) is under the page's rule on both. Rules: no glow, gradient text or second accent in a
headline; Saffron only where the owner decides. The other pages keep 3.1's sand until the owner wants them to follow.

## 4. Text styles and the site's CSS classes

### 4.1 Text styles (`commerce.text_styles`, applied with the *Style* menu)

| Class | Name | Look |
|---|---|---|
| `ts-green-text` | Green text | `#557400`, bold. The word *Flow* (*What is Kaizena <span class="ts-green-text">Flow</span>?*), a word to stress |
| `ts-colour` | Colour | `#242a60`, bold |
| `ts-button-in-text` | Button in text | a small green pill (`#53730f`, white line) inside a line, as the header's *NEW! Dream Factory* |
| `ts-gradient-test` | Gradient test | a trial; do not use |

### 4.2 Classes of the site CSS (`platform_settings.custom_css`)

Put these in a part's *Advanced → Classes*, or on words as `<span class="…">`.

| Class | On | Does |
|---|---|---|
| `heading-on-light` | a dual heading | its first part at 70 % size in `#242a60` (the eyebrow, 5.1) |
| `super-heading` with `light-color` or `dark-color` | the eyebrow's `<span>` | names the eyebrow; `dark-color` also gets a dark-mode colour. `green-text` is added on a hero's eyebrow |
| `border-image` | an image block | rounded 6 px with a 4 px see-through brown line: every screenshot |
| `compare-grid` | a brands block | each logo in a white-to-sand pill with a soft shadow |
| `greyed-text` | words | the theme's muted grey, for *(Coming soon)* |
| `gradient-text` | words | the blue gradient as the words' colour |
| `gradient-span`, `gradient-first` | a part with buttons | the blue gradient as the buttons' fill (all, or the first) |
| `artistic-text` | words | the *Waterfall* script |
| `hero` | the eyebrow's `<span>` on the front page | half size |
| `z-index-1` | a row | keeps it over the row after (the front page's hero overlaps the next row) |
| `display-screens` | a part with a frame | the screenshot's rounded line round an embedded frame |
| `white-bg` | a part | white behind its boxes |
| `over-footer` | a row before the footer | hides the footer's spacer |

The site CSS also makes every button `#242a60` with `#394293` under the pointer (`.kz-btn … !important`), so a fill chosen in a button's
settings does not show; leave buttons at the theme's fill. It styles the mega menu (6.8).

## 5. The building blocks

### 5.1 The dual heading (D425): every section's title

A heading with two parts, one under the other: a short **eyebrow** (one to three words) over the **title**. Always with `stack: true` and
the class `heading-on-light`, the eyebrow wrapped in `<span class="super-heading …">`:

```json
{ "type": "heading", "level": 2, "stack": true, "className": "heading-on-light",
  "text": "<span class=\"super-heading light-color\">Brand Yourself</span>",
  "second": "Kaizena Theme Store",
  "typography": { "text": { "color": "#171717" }, "first": { "size": { "unit": "px", "value": 18 } } } }
```

- **The page's `h1`** is the hero's: eyebrow `<span class="super-heading dark-color green-text">…</span>`, first part 30 px (*Switch* /
  *Move your store*).
- **A section's `h2`**: eyebrow 18 px, `light-color` and `dark-color` taking turns down the page.
- **An `h3` in a card** (*What is Kaizena Flow?*, *Sell Anything*): one part, 30 px, its first word in
  `<span class="green-text ts-colour">` (purple and bold in light mode).
- Older pages (`get-started-fast` and the feature pages copied from it) put the eyebrow and the title in one heading's text; new pages use
  the dual heading.

### 5.2 Text

Rich text, a **bold lead sentence** then plain sentences. Centred in a hero and in cards that are centred, left beside a picture.
Paragraphs are 18 px (the theme); the front page's hero lead is 25 px (22 px on a phone).

### 5.3 Buttons

- **The main action** is *Get Started with Flow* → `/sign-up`: a dual button, size `lg`, shape `pill`, the second side left empty,
  entering with the motion `blur-up`, gap 30, centred.
- **A second action is a text link, never a second button.** The site CSS paints every button `#242a60` (3.3), an outline or text-link
  button too, while those keep the page's dark text: on this site they cannot be read. So the second action is a rich-text link under the
  button (*Compare us to Shopify and others.* → `/compare`; *See how it works* → `#how-it-works`), centred, margin -20 above.
- **A section's link** is a single button (*Explore Themes*, *Explore the builder*) under the text. Beside a picture it is shown under the
  text on wide screens and under the picture on phones (two copies, each hidden at the other sizes, 6.9).

### 5.4 Icon lists

`icon: "check"`, `iconSize: "lg"`, `iconColor: "#3a4293"`, `gap` 20 to 21, words 18 to 20 px. Side by side (`layout: "row"`, centred) for
three or four short claims under a hero (*Build with AI · Automate everything · EU Compliant · Sell worldwide*), one under another in a card.

### 5.5 Pictures

Screenshots of the product, never stock photos: an image block with `className: "border-image"`, `shadow: "lg"`, `shadowOpacity: 20`, WebP or
AVIF from the media library, beside the section's text (6.3). **Always write the alt text** (what the screenshot shows); the pages made so far
left it empty, which the page checker flags.

### 5.6 Logos

A brands block for platforms and partners: `columns: 6`, `gap: 30`, `greyscale: true`, `colourOnHover: true`, `showNames: false`,
`className: "compare-grid"`. Logo files of 800 × 234.

## 6. Recipes: the parts of a page

Each recipe is the settings the owner's pages use; copy them as they are. Ids are new UUIDs for every row, column and block.

### 6.0 The owner's two rules (5 November 2026)

They hold for every new page and win over any older value below or on the pages made before them:

- **A column with a background** is always the *column box*: `background: { "type": "color", "color": "#ffffff", "opacity": 50 }`,
  `radius: 6`, `shadow: "md"` (cards, the highlighted card, the white card round a table). Its text keeps `#171717` (8).
- **A gradient background** is always at **35°** (`"angle": 35`): the hero, the section turns, the closing row.

Pages made before 5 November 2026 (the front page, *Move your store*, the move and comparison pages, Selling Products and Selling
Subscriptions) still have the older values (sand at 6 % with `radius: 20` cards, gradients at 215° and 240°) until they are made again.

### 6.1 The hero (every page starts with one)

```json
{ "type": "row", "layout": "1", "align": "middle", "height": 50,
  "style": { "padding": { "top": 150, "left": 20, "right": 20, "bottom": 100 } },
  "background": { "type": "gradient", "style": "shift", "flow": "still", "angle": 35, "colors": ["#908064", "#ffffff"], "opacity": 80 },
  "backgroundFixed": true, "contentMax": 968, "typography": { "text": { "align": "center" } },
  "at": { "sm": { "height": 100, "style": { "padding": { "top": 0, "left": 20, "right": 20, "bottom": 0 } } } } }
```

In it: the `h1` dual heading (5.1), a lead paragraph, and the main action (5.3) where the page asks for one. The front page's hero is the
exception: two columns (62/38) with the logo picture, `fullHeight`, gradient at 35°, `shadow: "xl"` at 12 %, and the class `z-index-1`.

### 6.2 Section backgrounds: sand gradients taking turns

Every row after the hero has a fixed (`backgroundFixed: true`), still, `shift` gradient from sand. Take them in turn down the page:

| Turn | Background |
|---|---|
| A | `{ "type": "gradient", "style": "shift", "flow": "still", "angle": 35, "colors": ["#908064", "#ededed"] }` |
| B | `{ "type": "gradient", "style": "shift", "flow": "still", "angle": 35, "colors": ["#908064", "#ffffff"] }` |
| C, a plain band | `{ "type": "color", "color": "#908064", "opacity": 9 }` (26 behind the logos on *Move your store*) |

### 6.3 A feature row: text beside a screenshot

```json
{ "type": "row", "layout": "2", "align": "middle", "gap": 70, "contentMax": 1000,
  "style": { "padding": { "top": 100, "left": 20, "right": 20, "bottom": 100 } },
  "background": "(turn A or B)", "backgroundFixed": true,
  "at": { "sm": { "contentMax": 320 } } }
```

Columns 40/60 (text/picture), or 50/50, or 38/62. The text column has `radius: 20` and `typography.text.color` `#171717` (8). Feature rows take turns: text left and picture right,
then picture left and text right with `at.sm.reverse: true` (the text comes first on a phone) and the text column padded 40 above and below.
On a phone the picture column moves up 40 px (`at.sm.style.margin.top: -40`).

### 6.4 Cards: a grid of short sections

A row of `layout: "2"` with `moreLines: ["2", "2"]` (six cards in three lines of two, the front page's last row) or `"3"` for three, `gap`
70, `contentMax` 1000, each column `radius: 20` holding a dual heading (eyebrow 18 px, title, text `#171717`) and its text. For cards with
their own box, the column takes the column box of 6.0 (white at 50 %, `radius: 6`, `shadow: "md"`) and padding 40 / 0 / 46 (*What is Kaizena
Flow?*), and the row `equalHeight: true`.

### 6.5 A highlighted card: the one thing to notice

One centred column with its own line, as *Do you need assistance?* on *Move your store*:

```json
{ "border": { "style": "solid", "color": "#c4bcad", "width": { "top": 5, "left": 1, "right": 1, "bottom": 1 } }, "radius": 6, "shadow": "md",
  "background": { "type": "color", "color": "#ffffff", "opacity": 50 },
  "style": { "padding": { "top": 20, "left": 30, "right": 30, "bottom": 30 } }, "typography": { "text": { "align": "center" } } }
```

### 6.6 Logos (*Select your current platform*)

A row of one column (`gap` 70, padding 100 / 20, `contentMax` 1000, background turn C at 26 %), the dual heading and the brands block (5.6).

### 6.7 The end of a page

The last row is a section like the others; the footer follows it. A page that sells ends on the main action (5.3) in a hero-like row
(turn B, centred, `contentMax` 968).

### 6.8 The header and the menu (shared; change only on request)

- **The header** (`custom-header`): an announcement row (dark `#1c1c1c`, 12 px white, *NEW! Dream Factory* in `ts-button-in-text`, now
  hidden) and the bar: `fit-sides`, full width, `shadow: "md"`, padding 10 / 16, a gradient at 205° from white to sand under 80 % white; the
  menu button and the logo (34 px) left, the main menu in the middle (18 px, weight 500, `#242a60`, a `#e1dcd5` background sliding under the
  pointer, hidden on phones), account and *Sign up* right.
- **The main menu**: *Explore* (a centred mega menu of six columns: *Build your store*, *Run your business*, *Sell anything*, *Sell
  anywhere*, *Marketing & Analytics*, *Get paid*, each a group of pages), then *Compare*, *Switch* (`move-your-store`), *Pricing*, *About
  Flow*. The site CSS draws the mega menu's groups as `#f3f1ec` tiles on `#f9f7f6`, the group names small and in capitals.
- A new page is linked from where a visitor would look for it: a feature page in its *Explore* group, a page under *Switch* from
  *Move your store*. Adding it to the menu is the owner's to approve.

### 6.9 Phones

Every page is checked at phone width in the builder. The owner's habits:

- Rows narrow to `contentMax` 320 to 390 on a phone (`at.sm.contentMax`), the hero loses its top and bottom padding (`at.sm`).
- A part shown in one place on wide screens and another on phones is two copies, each with `visibility.hideAt` (`["md", "sm"]` for the
  wide one, `["xl", "lg"]` for the phone's).
- Icon lists side by side become one under another; a dual button stacks (`at.sm.stack: true`) with margins 10 / 20 / 30.

### 6.10 A comparison table (the comparison pages, 5 November 2026)

A table block (D194) in a **white card** on a sand row, so its words read the same in both colour modes: the row is turn B, its second line
one column with the column box of 6.0 (white at 50 %, `radius: 6`, `shadow: "md"`), padding 24 (12 / 8 on a phone) and the text colour
`#171717`. The table:

```json
{ "type": "table", "header": true, "rowHeaders": true, "fixedHeader": "never",
  "headerColor": "#ffffff", "headerBackground": "#242a60",
  "sectionColor": "#171717", "sectionBackground": "#f3f1ec", "iconColor": "#3a4293",
  "caption": "Kaizena Flow and {platform}, read on {date}", "sections": ["(null, or a section's title above that row)"] }
```

Section rows set their own colours: left to the theme they would be the dark surface in dark mode under dark text. Cells start with
`{{check}}` where the thing is built in; on a phone each row stacks with its column names. Every page with a table says where each line
comes from (an accordion, `look: "boxed"`, at the foot).

### 6.11 A feature page (the owner's, 5 November 2026)

The feature pages published on 5 November (Selling Products, Campaigns, Discounts, Customer Care, Bonus Program and the others under
*Explore*) share one shape, read from production that day:

- **Gradients at 35°**, the hero's too (`angle: 35`, opacity 80), turns A and B taking turns, C (9 %) for a band of highlighted cards.
- **The hero** (6.1) with the main action, a text link to the first section (*See how it works* → `#{id}`) and three side-by-side checks.
- **Three cards under a heading**: one row of `layout: "1"` with `moreLines: ["3"]`, `contentMax` 1100, `equalHeight`; the first line the
  section's dual heading and lead, each card `radius: 6`, `shadow: "md"`, white at 50 % (`{ "type": "color", "color": "#ffffff", "opacity":
  50 }`), padding 40 / 24 / 46, an `h3` (5.1), a lead and three checks at 17 px, left-aligned.
- **Feature rows** (6.3) with a list of checks beside the words instead of a screenshot, taking turns side.
- **Highlighted cards**: a row of `layout: "3"` on turn C, each card as above with the line of 6.5 and an `h2` dual heading; one links on.
- **Questions** in one white card (`radius: 6`, `shadow: "md"`, padding 30 / 30 / 40), a `faq` block `look: "boxed"`, `single: true`, each
  answer a bold first sentence.
- **The end** (6.7) with the main action and *Compare us to others* → `/compare`.

## 7. A page's own settings

- **Title** as the menu would say it (*Move your store*, *Get started fast*). **Address** from the title (`pageSlugFromTitle()`); a page
  under another is `{parent}/{own part}` (up to four levels).
- **Search texts** (`seo.title`, `seo.description`) are always written: the title under 60 characters with *Kaizena Flow*, the description
  under 160, in plain words. Do not copy another page's.
- `searchEngines: true`, `aiAssistants: true`; a `thumbnail` (687 × 372 WebP) for pages that are shared.
- No page CSS: a look that is needed twice is a class in the site CSS (the owner's), or a text style.

## 8. Checks before a page is offered

- One `h1` (the hero's); `h2` for each section, `h3` inside cards, never skipping a level.
- Alt text on every picture; a button's and a link's words say where they go.
- Contrast holds in both colour modes. A row's sand gradient is the same in dark mode, but text left at the theme's colour turns
  `#ededed` there (3.3:1 on sand): **every column on a sand gradient sets its text colour to `#171717`** (`typography.text.color`), as
  the owner's columns do, and so does each section heading (5.1). The green `#557400` only where a light row is behind it (D408: the
  site CSS gives it another colour in dark mode where none is).
- The page passes `pageInput` and the page checker (`pageIssues()` in `src/lib/page-a11y.ts`, with the platform's theme, text styles and site
  CSS), as the builder's *Checks* do.
- Every claim is built (section 2).

## 9. How Claude makes a page

1. Read this file, the parent page and the feature's own file in `docs/` (for what is built).
2. Build the page's JSON from the recipes, with new UUIDs, and check it with `pageInput` and `pageIssues()` as the editor's save does.
3. Save it as a **draft** of Kaizena Flow (`commerce.pages`, `type` `page`, `published` null, `created_by` the owner who asked) with its
   `saved` version in `commerce.page_versions`, as `savePage()` does. Nothing visitors see changes. Since the site is served from Kaizena
   Flow's own store (D484, 7 November 2026) its pages are that store's (`store_id` the house store, edited at its Pages); before, `store_id` null.
4. The owner opens it at Website → Pages, looks at it on every screen size and presses **Publish**, which runs the checks, refreshes the
   site's pages and writes the audit.
5. Say what to add to the menu, and which pictures would make it better (screenshots of the screens it talks about).

### 9.1 Pages made this way

| Page | Address | Made | State |
|---|---|---|---|
| Move from Shopify | `/move-your-store/move-from-shopify` | 4 November 2026, for Homer: three steps, what comes with you, no stress, the free move, six questions, the main action. Claims from `docs/moving-from-shopify.md` 17 Published by the owner the same day with the owner's two rules (6.0) applied in the builder; the last gradient left (the hero, 215) set to 35 as a draft on 5 November 2026. | draft, for the owner to publish |
| Move from WooCommerce | `/move-your-store/move-from-woocommerce` | 4 November 2026, the Shopify page's twin, plus *Keep WordPress, or move everything* (two cards) and what comes *straight from WooCommerce* beside what *our free WordPress plugin* adds. Claims from `docs/moving-from-woocommerce.md` 17 Published by the owner the same day with the owner's two rules (6.0) applied in the builder; the last gradient left (215) set to 35 as a draft on 5 November 2026. | draft, for the owner to publish |

| Support Desk, Email Automation, Work, Deals and Contracts | `/support-desk`, `/email-automation`, `/work`, `/deals` | 20 November 2026, D748 E7 part four, by `docs/site-pages/standalone-products.test.ts`: the extensions sold on their own, each in the feature pages' shape (6.11) with *Start Your Free Trial* to the sign-up for extensions. No issues, no claims | drafts, for the owner to publish once the sign-up for extensions opens |
| Try the page builder | `/try-the-page-builder` | 5 November 2026, for the builder's sandbox (D457 S4): the hero with *Start building* (`/admin/try`) and signing up as the text link, three cards (start, change, keep), the real builder beside a list, five questions, the main action again. Built by `docs/site-pages/try-the-page-builder.test.ts` (no issues, no claims). Its button works once the owner turns the sandbox on | draft, for the owner to publish; then a link from the front page and the plans |
| The six comparison pages | `/kaizen-vs-{platform}` | 4 and 5 November 2026, made again by one generator (`docs/comparison-pages.md`): the hero, six reasons, the table (6.10), where the other is the better fit, moving over, questions, the main action, how we compared. `/compare` left as the owner made it The owner's two rules (6.0), as the owner applied them to the Shopify and WooCommerce pages, are now the generator's and were applied to all six on 5 November 2026: gradients at 35, cards in the white box at 50 %, the table and the questions in solid white boxes (radius 6, shadow md), the questions row on a slow sand-to-white gradient. Shopify and WooCommerce had been published by the owner; their new drafts wait for the owner. | drafts over the live pages, for the owner to publish |
| Store Manager | `/store-manager` | 5 November 2026, by `docs/site-pages/store-manager.test.ts` (`docs/site-pages/README.md`): what the AI Store Manager does for an owner, in the feature pages' shape (6.11) with *You stay in charge* (the three levels) and three highlighted cards | published by the owner, 5 November |
| Languages and Currencies | `/languages-and-currencies` | 5 November 2026, by `docs/site-pages/languages-and-currencies.test.ts`: selling across borders (languages, currencies, payments, VAT, EU rules, shipping and customs, country by country), in the feature pages' shape (6.11) | draft over the live page, for the owner to publish |

| Selling Products | `/selling-products` | 5 November 2026, for physical and digital products: two cards (ship it or send it), three feature rows without pictures (catalogue, stock and shipping, downloads), four cards (prices, checkout, being found, the EU's rules), questions, the main action. Each claim a Full row of `docs/parity/rows` (backorders, a Partial row, left out) The owner applied the two rules (6.0) in the builder and published it; nothing left to change. | draft over the live page, for the owner to publish |

| Selling Bookings | `/selling-bookings` | 5 November 2026, the first page with the owner's two rules (6.0): stays and rentals (the menu's *Bookings and rentals*; appointments have their own page), two cards, four feature rows (prices and seasons, calendars with Airbnb and Booking.com, payment, hosts), questions, the main action. Claims from D65 to D71 and `international.dac7-reporting` | draft over the live page, for the owner to publish |
| Selling Appointments | `/selling-appointments` | 5 November 2026, with the owner's two rules (6.0): one-to-one appointments and classes as two cards, three feature rows (your time, payment, no-shows), questions, the main action. Claims from D65, D66 and `docs/bookings.md` (B1, B2); gift cards in the same checkout not claimed | draft over the live page, for the owner to publish |
| Selling Drop Shipping | `/selling-drop-shipping` | 5 November 2026, with the owner's two rules (6.0): drop shipping as planned in `docs/drop-shipping.md` (D482), not built, so it is marked *Coming to Flow* and every line says how it **will** work: four steps as cards, your brand, staying in control, two bordered notes (you stay the seller; a warehouse connects today, linking the Admin API quickstart), questions, the main action. Correct it as each step of the plan is built | draft over the live page, for the owner to publish |
| Customer Accounts | `/customer-accounts` | 5 November 2026, with the owner's two rules (6.0), keeping the owner's own start (published 11:49 UTC: the eyebrow, spelled *Self-service*, the title and the bold line): two sides as cards, three feature rows (My account, your choice of accounts, your customers), two bordered notes (privacy; selling to companies, linking `/b2b-b2c`), questions, the main action. Sign in with Google (D375, not live) not claimed | draft over the live page, for the owner to publish |
| B2B // B2C | `/b2b-b2c` | 5 November 2026, with the owner's two rules (6.0), keeping the owner's opening words: private and business customers as two cards, four feature rows (what each buyer sees, company accounts, prices and catalogue, payment and VAT), two bordered notes (quotes, with the AI Store Manager sending only on the owner's yes; accounts, linking `/customer-accounts`), questions, the main action. Claims from D63, D108, D321, D323, D431, D437 | draft over the live page, for the owner to publish |
| Campaigns | `/campaigns` | 5 November 2026, with the owner's two rules (6.0), keeping the owner's eyebrow and title (*Growth*, *Advertisements and Campaigns*; the old bold line was the subscriptions page's): offers, email and ads as three cards, four feature rows (offers without a code, email, ads, results), three bordered notes (the AI Store Manager on the owner's yes; pages by the clock; links to `/discounts`, `/bonus-program`, `/affiliate-program`), questions, the main action. Claims from D114 to D116, D295 to D299, D302 (the built part), D303, D340, D352, D367, D380; Google Ads purchase conversions by API not claimed | draft over the live page, for the owner to publish |
| Discounts | `/discounts` | 5 November 2026, with the owner's two rules (6.0), keeping the owner's eyebrow and title (*Marketing*, *Discounts*; the old bold line was the subscriptions page's): codes, sale prices and quantity prices as three cards, four feature rows (codes, several codes together, single-use codes, prices), three bordered notes (the AI Store Manager on the owner's yes; the code report; offers without a code, linking `/campaigns`), questions, the main action. Claims from D31, D108, D299, D321, D323, D367, D380 and `customers.omnibus-30-day-lowest-price-reference`; gift cards (Partial) not claimed | draft over the live page, for the owner to publish |
| Bonus Program | `/bonus-program` | 5 November 2026, with the owner's two rules (6.0), keeping the owner's eyebrow and title (*Flexible*, *Bonus Programs*; the old bold line was the About page's): earn, use and levels as three cards, four feature rows (credits, levels, rewards, what customers see), three bordered notes (the AI Store Manager on the owner's yes; what the store owes; refer a friend, linking `/affiliate-program`), questions, the main action. Claims from D130, D392, D401, D381 and D131 (store level) | draft over the live page, for the owner to publish |
| Affiliate Program | `/affiliate-program` | 5 November 2026, with the owner's two rules (6.0), keeping the owner's eyebrow and title (*Valuable*, *Affiliate Program*; the old bold line was the About page's): refer a friend and creators as two cards, three feature rows (refer a friend, creators, what each side sees), three bordered notes (the AI Store Manager on the owner's yes; credits, linking `/bonus-program`; Kaizena Flow's own program for shop owners, on in production that day, without its rate), questions, the main action. Claims from D131 (store and platform levels) and D386 | draft over the live page, for the owner to publish |
| Customer Care | `/customer-care` | 5 November 2026, with the owner's two rules (6.0), keeping the owner's eyebrow and title (*Customer Care*, *Built-in Support Platform*; the old bold line was the subscriptions page's): chat, inbox and AI as three cards, four feature rows (who answers, self-service, the team's inbox, after the sale), three bordered notes (the AI Store Manager, reply words approved; privacy; accounts, linking `/customer-accounts`), questions, the main action. Claims from D216 (built; `ai.ai-customer-support-chat-agent` stays Partial until the consumer texts of `docs/support.md` section 8 are reviewed), D382, D153, D417 and the Full rows for tracking and editable emails; return labels and exchanges (Partial) not claimed | draft over the live page, for the owner to publish |
| Get started fast | `/get-started-fast` | 5 November 2026, with the owner's two rules (6.0), keeping the owner's eyebrow, title (its green italic *fast*) and bold line: a theme, the Dream Factory and moving as three cards, three feature rows (from request to an open shop, the Dream Factory, moving), three bordered notes (the AI Store Manager, opening on the owner's yes; themes, linking `/theme-store`; moves, linking `/move-your-store`), questions, the main action. Says Kaizena Flow is in a private beta, as the sign-up page does, because self-serve sign-up was off in production that day: change it when the switch is turned on. Claims from D175, D260, D339, D409, D419, D445, D384 and `setupStatus()` | draft over the live page, for the owner to publish |
| Custom Extensions | `/custom-extensions` | 5 November 2026, a new page (the owner: any feature a shop needs can be met, in place of an app store or plugins): ask us, build it yourself and set it up as three cards, four feature rows (what is built in, asking for a feature, developers, no code), three bordered notes (built with AI and checked by thousands of automated tests; the developer docs on `docs.kaizenaflow.com`; `/compare`), questions, the main action. Claims from the Full rows of `docs/comparison-pages.md`, D216 (asking from the admin), D355, D354, D362, D439, D441 (private apps; the directory at `/apps` waits for the legal texts, so it is called planned), D356, D118, D357, D100. The offer's terms (price, who gets the feature) are not stated: the owner's to add. When the app directory opens at `/apps` (the owner's choice, not a subdomain), link it here and change *Is there an app store?* | new, unpublished: the owner adds it to a menu and publishes |
| Investors | `/investors` | 7 November 2026, the owner's elevator pitch to investors in Kaizena Flow and KaizenaLabs' other projects, by `docs/site-pages/investors.test.ts`: the hero with *Talk to Us* (a mail), the pitch in three cards, what is built, the business model, the lab, its three projects, the ask, questions, the end. No revenue, users, round or valuation claimed | draft in Kaizena Flow's own store, for the owner to publish |
| Mission Statement | `/mission-statement` | 7 November 2026, from About us's words, by `docs/site-pages/mission-statement.test.ts`: the mission, three beliefs, Flow and Life, the team, the name and the home, where we are headed, the end. The footers' link corrected from `/mision-statement` in their drafts | draft in Kaizena Flow's own store, for the owner to publish |
| Selling Subscriptions | `/selling-subscriptions` | 5 November 2026: subscriptions and subscription boxes as two cards, then three feature rows (customers in charge, billing, the numbers), questions, the main action. Claims from D25, D29, D102 and `analytics.subscription-analytics`; payment retries and subscriptions of downloads or services not claimed The owner applied the two rules (6.0) in the builder and published it; nothing left to change. | draft over the live page, for the owner to publish |
| Integrations | `/integrations` | 25 November 2026: Canva and Figma (D898); then every available integration (the owner: "make sure the list matches"): eBay, Pipedrive, HubSpot (through Zapier), Instagram, Google reviews; Zapier's, Make's and Slack's words as the admin's; in Norwegian too. 22 cards, guarded by the draft's md5 (D901, D902) | published on the owner's word ("publish it for me"), 25 November 2026 |
| Christmas Calendar | `/christmas-calendar` | 3 December 2026, D928 (`docs/site-pages/README.md`) | draft, for the owner |
| Front page | `/` (`home`) | 8 December 2026, the owner: "the choice and use of colours, and the way it represents Kaizena Flow". Made again by `docs/site-pages/home.test.ts` in the front page's ink palette and layout (3.1); in Norwegian too. No issues, no claims (`docs/site-pages/README.md`) | draft over the live page, for the owner to publish |

A page for another platform (`move-from-{platform}`) is the same eight-part shape: the hero, the three steps, what is particular to that
platform (as WordPress's choice), what comes with you, no stress, the free move, its questions, the main action ending on *Compare us to
{platform}* (`/kaizen-vs-{platform}`). Its claims come only from that platform's `docs/moving-from-*.md` and what it says is built.

## 10. Found while reading the site (4 November 2026)

For the owner, not to copy:

- The pictures on the front page and feature pages have no alt text.
- *Move your store*'s search title and description are the comparison page's (*Kaizen compared with Shopify, WooCommerce, Wix and
  more*), with the old name: the page began as a copy of `/compare`.
- The Shopify logo on *Move your store* links nowhere; it can lead to `move-your-store/move-from-shopify` (brands' `href`, D205).
- *As your business grows - so does your Kaizena FLow.* (front page) and *KainzenaLabs* (the draft *Switch to Kaizena Flow*) are typos.
- (5 November) A second, published page at `/kaizena-store-manager` (*Kaizena Store Manager*) holds a copy of *About us* (*Products and
  Services*, *KaizenaLabs*, *Kaizen Life*) with no search texts, beside `/store-manager`; once the new Store Manager page is published it can
  be unpublished, or point to `/store-manager`.
- (8 December) The live front page said *Offer any language*, *Support any currency*, *Integrate with any system*, *Scale infinitely* and
  *24/7 customer service*, none of them true as written; one line's HTML was broken (`<span="greyed-text">`). The new draft replaces them.
  The shared header's button (*Start your store*, black) and the footer's brown gradient are still the sand look: the owner's to change.
  The ink draft recolours both on the front page only, with the page's own CSS (3.1): the header frosted Ink, the footer `#08090c`; its
  Norwegian label, *Start nettbutikken din*, broke onto two lines in the header's pill, kept on one there.
- (5 November) The shop's interface words are hand-written in Norwegian, Swedish, Danish and English only: `commerce.ui_translations` is
  empty, so a store in any of the other 23 languages shows its buttons, checkout and emails in English until a platform admin presses
  *Translate and review* at Platform → Languages. Pages say *27 languages* only of a store's own words until then (`docs/site-pages/README.md`).
