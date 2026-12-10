# KaizenaLabs' site: the light design and its copy (10 December 2026)

kaizenalabs.com is the store *KaizenaLabs* (`0501787f-f8bc-476b-bfe0-c7467b443f05`, slug `kaizenalabs`). The site has two jobs: present
KaizenaLabs and its projects (Kaizena Flow, Kaizena Life, more to come), and draw investors and build the brand. The owner asked on
10 December for two phases:
- **Phase 1, design.** The same palette, type and style as Flow and Life, but light, so the lab looks different from its two dark apps.
- **Phase 2, copy.** New pages for what is missing, and the existing pages rewritten and illustrated.

Both phases are live since 10 December 2026. Phase 1 restyled the five pages, the header and the footer and kept their copy except for
the corrections listed below; phase 2 rewrote the copy, added four pages and opened the site to search engines (*Phase 2* below).

## The look: Flow's ink by daylight

- **Palette.** Paper `#f3f2ee` (the page), raised `#fbfaf7` (bands), shade `#ebe9e3` (the footer), line `#dcdad3`, ink `#0c0d12` (headings
  and buttons), words `#464854` (body), quiet `#62656f` (second halves of headings, small print), iris `#444cc0` (links and icons). Every
  text pair is at least 4.5:1, which `chrome.test.ts` checks.
- **Type.** Mona Sans semibold for headings, Inter for text, as on Flow and Life. Headings keep the two-tone line ("Brewing the future.
  *With AI.*").
- **The app windows stay dark.** Flow's briefing and Life's Today are drawn as dark windows on a pale indigo glow (`#dfe2fb` to paper). The
  dark apps on light paper are the signature of the site: they show what the lab makes.
- **The bench.** Home and Projects show the projects side by side as exhibits (rounded, a hairline, the glow), each with its window, name,
  one line and a link, and a dashed *More to come* panel under them for the projects still in the lab.
- **Chrome.** A frosted paper header with a hairline: the logo, the menu in the middle (Projects, with Kaizena Flow and Kaizena Life under
  it, and The lab), and one button, *Stay in the loop*, that opens the newsletter. The footer is shade: the logo and line, the projects,
  the newsletter, then the business details, cookies, withdrawal and markets.

## How it is built

- `labs.ts` is the kit. It takes Flow's ink kit (`docs/site-pages`) and turns it to daylight: `daylight()` swaps every night colour for
  its day twin once, leaving the app windows alone; `wide()` gives every row full width; `labsSite()` adds the bench and the lines list;
  `SITE_CSS` is the store's site CSS.
- `pages.test.ts` builds Home, Projects, Kaizena Flow, Kaizena Life, About the lab, Investors, News, Contact, the contact form and the
  first story; `chrome.test.ts` builds the header, footer, menus and theme. Both check the build (no blocking findings, no night colour left, links only to the site, kaizenaflow.com and
  kaizenalife.com) and write the JSON to `/tmp/kaizena-site-pages`.
- Run: `pnpm exec vitest run --config docs/labs-pages/vitest.config.mts`.

## Publishing (as done three times on 10 December)

1. Read the seven rows, the two menus and the store from production; build; check that the build is deterministic.
2. Save each draft with `save-page.py` (`docs/site-pages`), guarded by the row's `updated_at` and draft md5; a new page with `--new`, a
   new story with `--new --type article`.
3. `python3 docs/labs-pages/publish.py PLAN.json OUTDIR` writes `check.sql`, `publish.sql` and `tags.txt`. Run `check.sql` (all true),
   then `publish.sql`: one DO block that checks every draft, the store and the menus, keeps what was live as a version, publishes the seven
   rows, writes the menus over (ids kept), keeps the old CSS as a version and sets the theme and CSS, each with its admin entry. Phase 2's
   plan adds the company details, search engines, the contact form, the blog's name and the News page's place, each guarded the same way.
4. Refresh the cache tags in `tags.txt`, then check kaizenalabs.com on a computer and a phone.

To undo: the old pages are published versions in `page_versions`, the old CSS is in `css_versions`, and the old theme is `THEME_NOW` in
`chrome.test.ts` (md5 `d9765b1bd64a71a55fe744d239b7097d`, as read from production).

Phase 2 went live the same day: eleven rows (the header, the footer, seven pages, News and the first story), both menus, the CSS, the
company details, the contact form (`c5383ee4`), the blog named News with the News page as its place, and search engines let in; the
sitemap lists every page. Each has its entry in the change log; the company details and search settings are undone on their admin pages.

Phase 2b, the site in Norwegian, went live the same day: the same eleven rows saved with `--from` (only the translations added), both menus
with their `nb-NO` labels and the contact form's words (`formChanges`, guarded by the md5 of its questions and words), published by one
`publish.py` run that left the theme and the CSS alone. Norway's market keeps English as its default, so the Norwegian is at `/nb/…`.

## Copy corrections made in phase 1

- Spelling and grammar fixed throughout.
- "End-to-end encrypted" became "encrypted and kept on servers in Ireland, in the EU", which is what is true.
- "At a lower cost" and "Extreme speed" (now "Speed and performance") toned down to what can be shown.
- Flow's questions pointed at Life's pages; they now point at kaizenaflow.com's pricing and sign-up.
- Flow's screenshot gallery became Flow's own window; the footer menu's broken links (`/flow`, `/life`) now reach the project pages.
- Dropped: a truncated advisory question, an empty maintenance question and an empty features-table pop-up.

## Phase 2: the copy (10 December 2026)

The owner's answers: keep the logo; no customers yet, so the copy is about the opportunity, not traction; the site shows KaizenaLabs' own
company details; add Investors, Team, News and Contact; the header's button goes to Contact; replace "by the end of this year" with
something lasting; Norwegian once the English is settled; keep the chat and the markets; open the site to search engines once it is live.

- **Norwegian (`nb-NO`).** Every text of the pages, the chrome, the menus and the contact form has its line in `nb-NO.json` (English to
  Norwegian, in two parts: `chrome` and `pages`). `translated()` in `labs.ts` builds each page's `translations` from it, as the editor's
  translation view saves them (D55); a line the table lacks fails the build, and so does a table line no page uses. Names stay as they are
  (Kaizena Flow, Kaizena Life, the founder's name). Words as Life's site says them: AI, AI-agenter, AI-manager; the lab is *Laben*.

- **Pages.** Home, Projects, Kaizena Flow, Kaizena Life and About the lab rewritten. New: Investors (`/investors`), News (the page `news`,
  given the store's `blog` place, so it is drawn at `/blog`; the blog is named News), Contact (`/contact`, a message form that goes to the
  lab's support inbox, `support@kaizenalabs.com`) and the first story (`/blog/two-products-one-engine`). The team is a section of About the
  lab (`#team`): the founder, the AI agents, and you.
- **Pictures.** The bench stays on Home and Projects. Investors draws the stack (`stack()`): Flow, Life and a dashed *What comes next* on a
  dark slab, the engine they share. About the lab and Investors show the lab's week in releases (`RELEASES`), a dark window with the real
  figures.
- **Chrome.** Menu: Projects (Flow, Life), The lab, Investors, News. Button: *Contact us*. Footer: a fourth column for the lab's pages.
- **Company.** KaizenaLabs, organisation number 915429777, support@kaizenalabs.com, Ekebergveien 255b, 1166 Oslo (the platform's own
  business details). `seo.hidden` is off.

### What the words rest on

No figure of money, users or customers. Each claim is one Flow's or Life's own pages make (docs/site-pages, docs/life-pages) or the code
shows: one agentic AI engine and Flow's AI manager modelled on Life's assistant (Flow's Investors page, D94); the assistants ask before what
matters; one sign-in and assistants that hand tasks to each other (Life); data in Ireland, processing in the EU (Flow's About page);
Zapier and Make (Flow's integrations); a store owner may choose their own AI provider (`src/lib/ai-provider.ts`). The one number, 63
releases, is Flow's production deployments from 2 to 8 December 2026 and always carries its dates.

Dropped from the old copy: "a global voice by the end of this year", "more than 9,000 services" (no site of ours says it), "your own
local models" (Flow takes only a provider's public address), and the advisory work for selected clients (the site is about the lab's own
products now; bring it back if the lab still sells it).
