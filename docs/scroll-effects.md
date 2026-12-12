# Scroll effects of their own sheet (D962)

Four scroll effects, a row that holds, and the articles' reading bar. Each is tied to the scroll by CSS scroll timelines, so scrolling
back runs it backwards. The scroll path (D961, `docs/scroll-paths.md`) works the same way.

## Where the code is

- The catalogue: `SCROLL_EFFECTS` in `src/lib/motion.ts` (`read`, `unveil`, `draw`, `sideways`); `MORE_SCROLL` names them,
  `DRAWN_BLOCKS` says where `draw` is offered (`scrollOffered()` in `motion-edit.ts`), `SCROLL_WITHOUT_INTENSITY` where no amount is asked.
- What a part carries: `partFx()` and `rowRoll()` in `src/lib/motion-attrs.ts`. Both renderers use them: the site's `RowMarkup`
  (`page-article.tsx`) and the canvas's `RowItem` (`page-builder.tsx`). Each marks a row's inner box `data-row-inner` and its grid
  `data-row-grid`.
- The CSS: `MORE_CSS` in `src/lib/motion-more-css.ts`. `PartStyles` loads it with `import()` where `hasMoreMotion()` (`part-css.ts`) says a
  part needs it. The canvas draws it with its motion preview (`drawMoreSheet`), and the Motion tab beside its sample.
- The runtime (`motion-runtime.ts`) splits a `read` text into words, with `--fx-n`. It sets `pathLength="1"` and `data-fx-d` on each
  stroked shape of a `draw` part's drawings, and places `data-fx-wp` waypoints where CSS has no timelines.
- The reading bar: `READING_CSS` in `src/components/article-view.tsx`, and the article's `readingBar` (`page-content.ts`), switched in
  the page editor's author card.
- Tests: `src/lib/scroll-effects.test.ts`; `motion-css.test.ts` finds each effect in its sheet.

## How each moves

- **Light up as you read**: each word animates its opacity from `--fx-dim` to 1 on the text's own view timeline (`--fx-read`). Its
  range is its share of the text's pass, from 12 % to 56 % of it. A stronger amount starts the words fainter.
- **Grow to full screen**: a `clip-path` from an inset card with round corners to the part's own box. It runs from the moment the part
  appears until it is wholly in view (`cover 0%` to `entry 100%`). The amount sets how small the card starts.
- **Draw with scroll**:
  - Each icon's `svg` is a view timeline of its own, and its strokes go from `stroke-dashoffset: 1` to 0 as it rises into the screen.
  - A separator's `hr` widens from its middle on its own view timeline.
  - A timeline's line (`data-fx-line`) grows down until its end is at the middle of the screen, on the part's timeline.
- **Scroll sideways**: the row's outer box (`data-fx-side`, `--fx-n` columns) is one screen plus the way its columns travel. The row's
  own box stays on the screen meanwhile (`sticky`, one screen tall, its columns in the middle). Its grid slides left by its width less
  the inner box's (`100cqw`), over the outer box's `contain` range. Its columns stay in one line on phones too (`flex-direction: row`
  outweighs the row's stacking, a `:where()` rule). With less motion, or with no scroll timelines, the columns are a strip to swipe.
- **Hold**: the row's own box is `sticky` at the top. Its outer box (`data-row-hold`) is one screen taller and gives that screen back
  with a negative margin, so the next row starts where it did and slides over it. What follows is `position: relative`, so it paints on
  top. The next row needs a background to cover it; the switch's hint says so.
- **The reading bar**: `scale` from 0 to 1 across, on the article's view timeline from its top at the top of the screen to its end at
  the bottom (`contain`). It is drawn twice: along the foot of the site's header (`[data-hiding-header]::after`, the timeline's name
  lifted to the document with `timeline-scope`), and `fixed` at the top of the screen under the header, seen once the header slides
  away. A theme whose accent is the colour of its announcement strip (the standard's black on black) still shows it.

## In the builder

The four effects are in the Motion tab's lists for the parts they suit; a row's *Hold* is a switch below them. The tab loads where it is
drawn (`MotionFields` in `lazy/builder-fields.tsx`), and so do the effects' hints (`MOTION_HINTS` in `motion-hints.ts`, keyed as the
admin's languages key theirs: `scroll.read`), so the canvas's first scripts carry neither. The runtime starts for a text that lights up
and for drawn icons even where CSS has scroll timelines (`WAITING` in `motion-runtime.tsx`): only it splits words and measures strokes.

## On the builder's canvas

The canvas's page is a container (`cqw` is its width). Its screen is what of its scroller is in view, which `canvas-window.ts` writes as
`--fx-vh` on the page while the motion preview is on. The sheet reads `var(--fx-vh, 100svh)` wherever it means one screen.
