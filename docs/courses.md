# Courses (D995)

Written 14 December 2026. The working plan for Courses, a paid extension (D748): a store's courses of lessons in order on its site, under
one lock (the pages' lock of `docs/locked-content.md`), each learner's place kept on their account. The owner's words, 14 December 2026:
"Since courses is a valuable product service in its own, make it into a standalone product like Projects and other extensions."

## 1. What Homer sees

- **The owner.** *Courses* in the menu: an empty page that says what a course is, a name box and *Make the course*. The course's page lists
  its lessons, an *Add lesson* box under them, and one button, *Publish*. A lesson is a title, a video link and the text, saved with *Save*.
  A new course is free to anyone and a draft; it is listed on the site once published.
- **Lisa's depth**, one step away on the course's page: *Who may take it* (anyone, anyone who gives their email, members with any plan
  or the plans picked, or *Paid*: one price, with the days and other countries' prices under *Customise the sale*), the address, the summary and picture, each lesson's minutes and whether it is a free preview, the order (up and
  down) and deleting. *Students*, a tab beside *Lessons*, lists who started or bought the course and how far each is.
- **The learner.** `/courses` lists the published courses with their size and who they are for. A course's page has its summary, a bar
  of their progress, *Start* (then *Continue*, then *Take it again*) and the lessons, each a link where they may read it. Behind a lock the
  page shows the gate: the email box (a code by email, as a locked page), the plans and a members' sign-in, or the price and *Buy the
  course* (straight to payment, then back on the course). A lesson has its video,
  its text, *Done, next lesson* (or *Finish the course*) and the links to the previous and next. *Your courses* on their account lists
  each course they started or bought, how far they are, and where they stopped.

## 2. Rules

- **One lock for the whole course.** `courses.gate` is a `RowGate` (D974): absent for anyone, `email`, `members` with plans, or `pass`
  with the course's own pass (D998: a product of the kind `pass`, made by `savePagePass()`; a store's only, by someone who may change products). It is read
  by `holdsKey()` with the store as the owner, so who reads a locked page reads a course with the same key. `/api/unlock` takes `course`
  (its id) in place of `page`. A lesson marked as a preview is read by anyone; a lesson behind the lock tells search engines not to index it.
- **Progress is a signed-in customer's.** *Done* is a plain form to `/api/courses/done` (same site, a path to go back to that starts
  with one `/`), so it works without script. It is refused for a reader who may not take the course; marking a lesson not done removes
  the row. A lesson must be in the course it is marked in: the database refuses it otherwise (`course_progress_same_course`).
- **Addresses.** A course's address is its own in the store, a lesson's in its course, both in the site's shape. `courses` is a reserved
  page address on every store's site (`reserved-slugs.ts`, the content routes, the signal paths), refused in code.
- **The extension and the feature.** Courses is shown only while the store has the extension (`storeExtensionOn`) and its feature
  `courses` is on (`coursesOn()`). The feature needs nothing, so a site without the shop teaches too. The permission area `courses`
  (read, write) is in the Content role (write) and the Read-only role (read).
- **Admin writes** go through one server action, `courseAction(store, op, state, form)`, bound per form (the server-reference budget).

## 3. The model

| Table | What |
|---|---|
| `courses` | A store's course: title, address, summary, picture, `gate`, draft or published (`published_at`), order |
| `course_lessons` | A lesson of a course: title, address, video link, rich text (`body`), minutes, preview, position, when it opens (`open_days` or `open_on`, C5.2), its quiz (`quiz`, C5.3) |
| `course_progress` | A lesson a customer marked done, and when: one row per lesson and customer |
| `course_sections` | A heading over the lessons that follow it (C5.1), placed in the course's one order with them |
| `course_starts` | A learner's start of a course (C5.2): when, the market and language of its emails, whether they go, the day one last went, the stop link's token |
| `course_quiz_results` | A learner's result in a lesson's quiz (C5.3): their best try, whether they passed and when, how many tries; never their answers |
| `course_certificates` | A learner's certificate of a course (C5.4): its page's token, the name on it, the course's title then, when made, renamed, withdrawn |

Every row carries `store_id`, with foreign keys on `(store_id, id)`, so a course, a lesson and a progress row stay in one store. Deleting a
course takes its lessons and their progress; deleting a customer takes their progress, starts, quiz results and certificates.

## 4. Steps

| Step | What | Migration |
|---|---|---|
| C1 | The extension (catalogue, price, trial, bundle, plans), the feature and permission area, the tables, the admin (list, course, lesson), the site (`/courses`, a course, a lesson, *Your courses*), free, email and members locks, progress, Kaizena Flow's academy (D995) | `bouncy_thanos`, `courses_extension` |
| C2 | Paid courses: one course bought on its own (the page pass of D981, a `pass` product for the course); the course's *Students* tab (who started or bought, how far, last lesson) (D998) | none |
| C3 | The AI manager's tools (list, write and publish courses and lessons, read progress); courses in the sitemap, llms.txt and the site's search (D1000) | none |
| C3b | The AI course studio: the AI manager writes a course, with narration, slides and an optional presenter from a vendor that processes in the EU. Research (vendors, prices, EU processing, consent, AI Act article 50): section 10. C3b.1 lessons read aloud (D1001); C3b.2 slides (D1002); C3b.3 a stock presenter (D1004) | `course_narrations`, `course_audio_bucket`, `course_presenters`, `course_video_bucket` |
| C4 | Courses on its own (section 11). C4.1 a workspace's course site: the extension standalone, every workspace with the feature, its learners signed in, a new workspace named from its business (D1005); C4.2 selling courses from it (payments in the workspace, a checkout for course passes only, Course sales); C4.3 the product page on kaizenaflow.com (`/online-courses`, a draft for the owner) and sign-up `?with=courses` | `courses_workspace_site`, `course_site_orders` |
| C5 | What a course is made of (the owner, 15 December 2026). C5.1 sections in the course's one order (D1015); C5.2 lessons that open over time, from the learner's start or on a date, with an email the morning one opens (D1016); C5.3 quizzes at a lesson's end, checked on the server (D1018); C5.4 a certificate on finishing, printed or saved as PDF, its link the learner's (D1019) | `course_sections`, `course_openings`, `course_quizzes`, `course_certificates` |

## 5. Kaizena Flow's own academy

Built in the same change (the owner's rule of 6 November 2026): kaizenaflow.com is served from the house store, so its `/courses` is
Kaizena Flow's academy, with the same locks and progress. The platform admin's *Courses* (Platform → Website) sends a member of the house
store's team to that store's courses and tells anyone else where they live, as *Projects* does.

## 6. Personal data

A learner's progress is the shopper's personal data, kept for their account: it is in their export (section *courses*), erased with their
account, and moved to the kept account when two are merged (only lessons it had not done). Courses and lessons are the store's content:
exported with the store, never copied between stores (a copy would leave its learners behind).

## 7. Budgets

The menu's budget (`MENU_CHARS`) rose to 14,750 for the new section (14,711 measured). Letting a hub's address cover its pages was tried
first and refused: Settings' address must not cover `/settings/design`. The admin's words the store's home reaches fell: the platform's
words for *Courses* and *Projects* moved into their own areas. The surface budget rose by the section's link, the platform's link, the
feature and the three tables (D995's idle cost). The AI manager's rounds grew by the extension's and the feature's name in its enums.
The server-reference manifest's entries rose from 1,630 to 1,632 for `courseAction()`: main stood at the 4 % room's edge (1,696). C3
(D1000): the store tools' surface rose from 311 to 315; every round's `load_tools` grew by 28 characters, and the four tools' 5,273 are
sent only in a round that loads them. C3b.1 (D1001): the store tools' surface rose by `narrate_course`, the dispatcher's by its
`courseNarrations` job (an idle run is one statement), and the tables by `course_narrations`. C3b.2 (D1002): the store tools' surface
rose by `course_slides`; no table, job or bucket. C3b.3 (D1004): the store tools' surface rose by `present_course`, the dispatcher's by
its `coursePresenters` job (an idle run is two statements), and the tables by `course_presenters`.

## 8. Tests

`src/db/courses.test.ts` (the tables' rules: addresses, sizes, the progress's course, what goes with what; the feature and the area),
`src/lib/courses.test.ts` (the forms, the gate and access, the video link, progress, the order) and `src/server/courses.int.test.ts` (the
admin's writes, the site's reads, who may take a course, progress marked and taken back, the unlock with a course, the learner's export
and a merge). `src/server/course-sale.int.test.ts` (D998: the course's pass and gate, a buyer's access and a refund, *Your courses* before
the first lesson, Buy, the cart's consent, the order page, back on the course after paying, and *Students*).
`src/server/course-tools.int.test.ts` (D1000: a draft written with its lessons, text and gate; a bad video link refused before anything
is written; a draft's lessons added and changed, a published course's refused; publishing only with a lesson; the overview's counts, no
learner named; the sitemap's open lessons only, llms.txt and the search). `src/lib/simple-rich-text.test.ts` (a lesson's headings).
C3b.1 (D1001): `src/lib/narration.test.ts` (the words read, the pieces, the SSML, the voices), `src/lib/mp3-id3.test.ts` (the AI mark in
the file's tag, the audio untouched), `src/server/course-narration.int.test.ts` (read, kept, marked and counted; not read twice; out of
date and read again; Azure busy and refusing; the month's characters; no key; files removed with the lesson and course) and
`narrate_course` in `course-tools.int.test.ts`. C3b.2 (D1002): `src/lib/slides.test.ts` (the parts and the reading's lines alike, the
points, the outline both ways and its limits, what is read back, when the slides turn with the reading), the columns' checks in
`src/db/courses.test.ts`, the part marks in `course-narration.int.test.ts` and `course_slides` in `course-tools.int.test.ts`.
C3b.3 (D1004): `src/lib/mp4-box.test.ts` (captions read from a real ffmpeg file and hand-made `tx3g` and `wvtt` tracks, the AI mark
appended with every byte before it the video's own), `src/lib/presenter.test.ts` (presenters, poses and voices, the foreseen length, the
captions, where the parts begin), the table's checks in `src/db/courses.test.ts`, `src/server/course-presenter.int.test.ts` (sent once,
asked after, made, marked, kept and counted; not made twice; the place without a new video; out of date and made again; Azure busy,
refusing and failing; ten minutes a lesson, twenty a month; no key or no avatar region; files removed with the lesson and course) and
`present_course` in `course-tools.int.test.ts`. C5.1 (D1015): the one order, the outline and the moves in `src/lib/courses.test.ts`, the
table's checks in `src/db/courses.test.ts`, sections added, moved, renamed and removed and the site's lessons with their section in
`courses.int.test.ts`, and sections written by `write_course` and `write_lesson` in `course-tools.int.test.ts`.
C5.2 (D1016): days, dates and when a lesson opens in `src/lib/courses.test.ts`, the columns' and starts' checks in
`src/db/courses.test.ts`, `src/server/course-openings.int.test.ts` (a lesson closed until its day and refused; Start once; a section's
choice; the email once a day from seven, its stop link and the learner's switch; nothing for a draft or with courses off; *Students*),
starts in the export and a merge in `courses.int.test.ts`, and `opensAfterDays` in `course-tools.int.test.ts`.
C5.3 (D1018): reading, checking and the forms in `src/lib/course-quiz.test.ts`, the column's and results' checks in `src/db/courses.test.ts`,
`src/server/course-quiz.int.test.ts` (the owner's questions and rules; the AI's whole, new and shuffled ones; a guest's try kept nowhere,
a learner's best kept and passed for good; Done held back; *Students*; a merge and the export) and `course_quiz` in `course-tools.int.test.ts`.
C5.4 (D1019): the token, the name and when one is due in `src/lib/course-certificates.test.ts`, the table's checks in `src/db/courses.test.ts`,
`src/server/course-certificates.int.test.ts` (made by the last lesson, the last quiz or the button, never twice; the page by its token; the
switch; the name corrected by the learner only; withdrawn and given back; *Students*; a merge and the export).

## 9. Built

- **C1** (14 December 2026): see D995.
- **C2** (14 December 2026): paid courses and *Students*, see D998. No migration: a course's pass is a product row.
- **C3** (15 December 2026): the AI manager's `courses_overview`, `write_course`, `write_lesson` and `publish_course`; courses in the
  sitemap, llms.txt and the site's search, see D1000. No migration.
- **C3b.1** (15 December 2026): lessons read aloud by an AI voice, on the lesson's and the course's admin pages, the site's lesson page and
  the AI manager's `narrate_course`, see D1001. It works once the owner's Azure Speech key is in production's settings. A file whose
  words, voice and pace are unchanged is never read again.
- **C3b.2** (15 December 2026): lessons as slides in the store's theme, turning with the reading aloud, switched on per course, the
  owner's own outline under Customise and the AI manager's `course_slides`, see D1002. Slides are drawn as text in the theme's classes,
  never as pictures.
- **C3b.3** (15 December 2026): lessons presented by a stock AI presenter in a circle on the slides (or beside them), turning them by
  the video's captions, within 20 minutes a store a month; the AI manager's `present_course` with the owner's yes, see D1004. It works
  once the owner's Azure Speech resource is in an avatar region (North Europe is). Its bucket and admin cards share the reading's parts
  (`course-files.ts`, `making-parts.tsx`); the AI manager's course tools load where one runs (`import()`).
- **C4.1** (15 December 2026): a workspace's course site, free and email courses, its learners' accounts, a new workspace named from
  its business, and the short links of a workspace's emails served again, see D1005 and section 11.
- **C4.2** (15 December 2026): paid courses on a workspace's course site, its Payments, Stripe's own page, and *Course sales* with a
  refund of the whole order (a store's too), see D1008. Migration `course_site_orders`: a workspace with Courses takes orders.
- **C4.3** (15 December 2026): the product page `/online-courses` on kaizenaflow.com in ink (`docs/site-pages/online-courses.test.ts`),
  saved as a draft (`d882ae76`) for the owner to publish once the Azure Speech key is in production; its main action, `/sign-up/extensions?with=courses`,
  ticks Courses. No migration. On 16 December the draft gained C5: a row on the shape of a course and a question on certificates.
- **C5.1** (15 December 2026): sections, headings among a course's lessons in its one order (`course_sections`); on the course's
  page, the site's course and lesson pages and the AI manager's `write_course`, `write_lesson` and `courses_overview`, see D1015.
- **C5.2** (15 December 2026): lessons that open days after the learner starts (Start pressed or a first lesson done, not buying) or on
  a date, in the store's calendar days; a section's choice for all its lessons; the email the morning one opens (`courseOpenings`, from
  07:00 store time) with its stop link; the AI manager's `opensAfterDays`, see D1016. Migration `course_openings`.
- **C5.3** (15 December 2026): a quiz at a lesson's end, checked on the server in a plain form (the right choices never in the page),
  practice or a step before Done, its questions written by the store's AI from the lesson and changed one by one; *Students*' quizzes
  passed; the AI manager's `course_quiz`, see D1018. Migration `course_quizzes`.
- **C5.4** (16 December 2026): a certificate on finishing (every lesson done, every quiz passed), its own page by a token to share, printed
  or saved as PDF on one landscape page; the learner corrects the name; the owner's switch (on by default) and *Withdraw* on *Students*,
  see D1019. Migration `course_certificates`.

## 10. The studio (C3b): what the research found

Researched 15 December 2026 from vendors' public pages (prices are USD list prices; the full report, with its 61 sources, was the C3
session's). Every vendor must process in the EU or the EEA, as the platform's rule asks.

- **Narration and the presenter: Azure AI Speech, one resource in North Europe (Ireland).** It processes and keeps data in the resource's
  region, is pay as you go with no plan, and has Norwegian, Swedish, Danish, German and English voices (its HD voices in West Europe or
  Sweden Central, also EU). Its avatar (a stock presenter) runs in North Europe too. A course of about 6,000 words and 10 minutes of
  presenter costs about $11 (neural voice $15 per million characters, standard avatar $1 a minute), about $15 with the HD voice and avatar.
  C3b.3 found the batch avatar's price higher: about EUR 1.74 a minute quoted for West Europe (December 2026), so the price row says $1.9
  a minute until Azure's calculator for North Europe is read; 20 minutes a store a month is about $38 at most.
- **Not chosen.** HeyGen and D-ID (US hosting), Synthesia (Irish storage, US processing for video and voice), Colossyan (EU only on
  Enterprise, its terms allow processing outside the EEA). ElevenLabs keeps EU processing for Enterprise with zero retention; Mistral's
  Voxtral TTS is EU-native but in preview, without Swedish or Danish: both are worth a blind test of the Norwegian voice later.
- **OpenArt** is a creative tool for one person, not a service to build on: its terms forbid automated access and it processes in the US.
- **Slides** are drawn by us: the lesson's points in the store's theme, taken by headless Chromium, in Dublin, at no cost per slide.
- **The AI Act (article 50, in force since 2 August 2026).** We are the provider: every narration and video we make carries a
  machine-readable mark (signed C2PA content credentials, and a watermark), and the site says a lesson's voice or presenter is made by
  AI where it plays (the owner, as the deployer, may not switch that off for a presenter that looks like a real person). The Commission's
  code of practice expects both marks and a free way to check them. Azure documents no mark on its stock voices or avatars, so we add it.
- **A cloned voice or face** (the owner's own) is biometric data: explicit consent that can be withdrawn (the model deleted with it), a
  DPIA, the owner the controller, we the processor, Microsoft our sub-processor; Azure gates custom voices and avatars behind its own
  approval and a recorded consent. Not in C3b: stock voices and presenters first.
- **Open before building:** an Azure Speech resource and its key in production's settings (the owner's), whether the presenter is a
  deepfake for counsel, and whether Kaizena Flow signs the code of practice.

## 11. Courses without a store (C4)

An account that buys Courses without a store teaches from its workspace (D748 E7), which has no website and no shop. Since C4.1 (D1005):

- Courses is `standalone` and no longer `store_only`; every workspace has the `courses` feature, as it has Projects, so its course site
  opens once the account has the extension (`coursesOn()`). The workspace's admin has *Courses* (the area `courses` is one a workspace
  serves) and a card on its Home.
- The course site is the store's course pages, served for a workspace that teaches (`getCourseSiteStore()`, `resolveCourseShop()`): the
  courses, a course, a lesson, *Done*, signing in, *My account* with *Your courses* and *Privacy*, and the email gate's code. Everything
  that sells or shows a website still asks `getOpenStore()`/`resolveShop()`, so a workspace has no front page (it opens on `/courses`),
  products, cart or checkout. It is never private: the proxy reads a workspace's facts with no private version, which also serves the
  short addresses its emails' links use (they were a 404 before).
- A workspace made from a sign-up takes a free address from its business's name (`freeSlug()`, `commerce.name_workspace()` in the
  statement that makes it). One made before keeps its `ws-` address: its links are out in emails.
- Since C4.2 (D1008) a workspace sells its courses: Courses' key sets the price, *Settings → Payments* (no Mollie, no wallets) connects
  Stripe, learners pay on Stripe's own page and come back to the course, and *Course sales* lists and refunds each sale. The database
  takes a workspace's orders, and its cart offers only passes. *Members* still needs plans, which a workspace does not sell.
- Left for later: members-only courses in a workspace, the site's own domain and look, and moving its courses into a store opened later.
