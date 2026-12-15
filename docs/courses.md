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
| `course_lessons` | A lesson of a course: title, address, video link, rich text (`body`), minutes, preview, position |
| `course_progress` | A lesson a customer marked done, and when: one row per lesson and customer |

Every row carries `store_id`, with foreign keys on `(store_id, id)`, so a course, a lesson and a progress row stay in one store. Deleting a
course takes its lessons and their progress; deleting a customer takes their progress.

## 4. Steps

| Step | What | Migration |
|---|---|---|
| C1 | The extension (catalogue, price, trial, bundle, plans), the feature and permission area, the tables, the admin (list, course, lesson), the site (`/courses`, a course, a lesson, *Your courses*), free, email and members locks, progress, Kaizena Flow's academy (D995) | `bouncy_thanos`, `courses_extension` |
| C2 | Paid courses: one course bought on its own (the page pass of D981, a `pass` product for the course); the course's *Students* tab (who started or bought, how far, last lesson) (D998) | none |
| C3 | The AI manager's tools (list, write and publish courses and lessons, read progress); courses in the sitemap, llms.txt and the site's search (D1000) | none |
| C3b | The AI course studio: the AI manager writes a course from a topic or a document, with narration (text to speech), slides and an optional presenter (an avatar video) from a vendor that processes in the EU. Research first: vendors, prices, EU processing, consent for a cloned voice or face, AI Act labelling (article 50) | the studio's jobs |
| C4 | Courses on its own: a course site for an account without a store (`standalone`, not `store_only`), its sign-up and its landing page on kaizenaflow.com (`/courses`, a draft for the owner) | the catalogue row |
| Later | Sections, lessons released over time (drip), quizzes, certificates | |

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
sent only in a round that loads them.

## 8. Tests

`src/db/courses.test.ts` (the tables' rules: addresses, sizes, the progress's course, what goes with what; the feature and the area),
`src/lib/courses.test.ts` (the forms, the gate and access, the video link, progress, the order) and `src/server/courses.int.test.ts` (the
admin's writes, the site's reads, who may take a course, progress marked and taken back, the unlock with a course, the learner's export
and a merge). `src/server/course-sale.int.test.ts` (D998: the course's pass and gate, a buyer's access and a refund, *Your courses* before
the first lesson, Buy, the cart's consent, the order page, back on the course after paying, and *Students*).
`src/server/course-tools.int.test.ts` (D1000: a draft written with its lessons, text and gate; a bad video link refused before anything
is written; a draft's lessons added and changed, a published course's refused; publishing only with a lesson; the overview's counts, no
learner named; the sitemap's open lessons only, llms.txt and the search). `src/lib/simple-rich-text.test.ts` (a lesson's headings).

## 9. Built

- **C1** (14 December 2026): see D995.
- **C2** (14 December 2026): paid courses and *Students*, see D998. No migration: a course's pass is a product row.
- **C3** (15 December 2026): the AI manager's `courses_overview`, `write_course`, `write_lesson` and `publish_course`; courses in the
  sitemap, llms.txt and the site's search, see D1000. No migration.
