# KaizenaLabs' site: phase 1, the light design (10 December 2026)

kaizenalabs.com is the store *KaizenaLabs* (`0501787f-f8bc-476b-bfe0-c7467b443f05`, slug `kaizenalabs`). The site has two jobs: present
KaizenaLabs and its projects (Kaizena Flow, Kaizena Life, more to come), and draw investors and build the brand. The owner asked on
10 December for two phases:
- **Phase 1, design.** The same palette, type and style as Flow and Life, but light, so the lab looks different from its two dark apps.
- **Phase 2, copy.** New pages for what is missing, and the existing pages rewritten and illustrated.

Phase 1 is live since 10 December 2026. It restyles the five pages, the header and the footer, and keeps their copy except for the
corrections listed below.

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
- `pages.test.ts` builds Home, Projects, Kaizena Flow, Kaizena Life and About the lab; `chrome.test.ts` builds the header, footer,
  menus and theme. Both check the build (no blocking findings, no night colour left, links only to the site, kaizenaflow.com and
  kaizenalife.com) and write the JSON to `/tmp/kaizena-site-pages`.
- Run: `pnpm exec vitest run --config docs/labs-pages/vitest.config.mts`.

## Publishing (as done on 10 December)

1. Read the seven rows, the two menus and the store from production; build; check that the build is deterministic.
2. Save each draft with `save-page.py` (`docs/site-pages`), guarded by the row's `updated_at` and draft md5.
3. `python3 docs/labs-pages/publish.py PLAN.json OUTDIR` writes `check.sql`, `publish.sql` and `tags.txt`. Run `check.sql` (all true),
   then `publish.sql`: one DO block that checks every draft, the store and the menus, keeps what was live as a version, publishes the seven
   rows, writes the menus over (ids kept), keeps the old CSS as a version and sets the theme and CSS, each with its admin entry.
4. Refresh the cache tags in `tags.txt`, then check kaizenalabs.com on a computer and a phone.

To undo: the old pages are published versions in `page_versions`, the old CSS is in `css_versions`, and the old theme is `THEME_NOW` in
`chrome.test.ts` (md5 `d9765b1bd64a71a55fe744d239b7097d`, as read from production).

## Copy corrections made in phase 1

- Spelling and grammar fixed throughout.
- "End-to-end encrypted" became "encrypted and kept on servers in Ireland, in the EU", which is what is true.
- "At a lower cost" and "Extreme speed" (now "Speed and performance") toned down to what can be shown.
- Flow's questions pointed at Life's pages; they now point at kaizenaflow.com's pricing and sign-up.
- Flow's screenshot gallery became Flow's own window; the footer menu's broken links (`/flow`, `/life`) now reach the project pages.
- Dropped: a truncated advisory question, an empty maintenance question and an empty features-table pop-up.

## Phase 2 (waiting for the owner's answers)

New pages (investors, team, news, contact), copy rewritten for investors and brand, and pictures. Open questions sent to the owner on
10 December: the logo, investor content, the company behind the site, the header's main action, the dated "by the end of this year",
Norwegian, the account and markets parts, and whether search engines should see the site (`seo.hidden` is on).
