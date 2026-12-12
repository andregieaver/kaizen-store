# Scroll paths

A scroll path (D961) moves a row, column or component between two waypoints as the page scrolls: across, down, its size, how much is
shown, its turn and its blur. Scrolling back up runs it backwards. It is the scroll effect `path` (`SCROLL_EFFECTS.path` in
`src/lib/motion.ts`), beside the fixed scroll effects of D128.

## What is stored

`motion.scroll = { effect: "path", path }`, checked by `scrollPath` in `src/lib/motion-schema.ts`:

- `in`: the pose the part starts from. Channels are `x` and `y` (pixels), `scale` and `opacity` (percent), `rotate` (degrees) and
  `blur` (pixels), each within `POSE_LIMITS`. A channel at its neutral value (0, or 100 for size and shown) is left out.
- `from`, `to`: the waypoints where it starts and where it is in place. Defaults: *comes into view*, *is in the middle of the screen*.
- `out`, `outFrom`, `outTo`: an optional way out. Defaults: *starts to leave*, *is gone from view*.
- `ease`: `smooth` (the default, an ease-out), `even` (keeps pace with the scroll), `snappy`, `soft` or `bounce`. The way out runs
  the curve backwards (`mirrored()` in `src/lib/motion-attrs.ts`).

The schema keeps each way's second point after its first. `patchPath` in `src/lib/motion-path.ts` also keeps the way out after the
way in, drops the way out when the part is in place only as it is gone, and leaves defaults out.

## Waypoints

| Waypoint (`SCROLL_WAYPOINTS`) | Words in the builder | CSS range | Share of the pass (fallback) |
| --- | --- | --- | --- |
| `enters` | comes into view | `cover 0%` | 0 |
| `inside` | is fully in view | `entry 100%` | min(h, s) / (h + s) |
| `centre` | is in the middle of the screen | `cover 50%` | 0.5 |
| `leaves` | starts to leave | `exit 0%` | max(h, s) / (h + s) |
| `gone` | is gone from view | `cover 100%` | 1 |

`h` is the part's height and `s` the screen's. *Fully in view* and *starts to leave* are reached by any part the page can show whole;
a part taller than the screen reaches them when it fills the screen. A part near the end of a page may never reach the middle of the
screen and then stops partway: *fully in view* fixes that.

## How it is drawn

```
partFx()  ──►  data-fx-scroll="path"   data-fx-wp="enters centre leaves gone"   data-fx-out
               --fx-range / --fx-orange (the two ranges)
               --fx-t* (pose in)   --fx-u* (pose out)   --fx-sease / --fx-oease (curves, when not smooth)
                      │
                      ▼
PATH_CSS      slot 2: fx-s-path-in   pose in ──► the part's own place   over --fx-range
              slot 3: fx-s-path-out  own place ──► pose out             over --fx-orange (fills forwards only)
                      │
          ┌───────────┴────────────┐
 scroll timelines (view())      no timelines (Firefox)
 runs off the main thread       motion-runtime's scroll() fallback sets --fx-p, and
 and backwards on the way up    --fx-r0/r1/q0/q1 from waypointShare(), per size
```

- A path's part has four animation slots: entrance, scroll, the way out, ambient; every other part keeps motion.css's three.
- Its rules are `PATH_CSS` (`src/lib/motion-path-css.ts`), not in motion.css: `PartStyles` draws them on a page with a path
  (`hasScrollPath()` in `part-css.ts`), the builder's canvas fetches them when Preview motion is turned on (`drawPathSheet()`),
  and the Motion tab's path panel draws them beside its preview. The stylesheet every page loads stays within its budget
  (`e2e/performance.spec.ts`).
- A keyframe that is left out takes the part's own value, so a path ends at the part's style.
- Each path channel is reset on the part, so a path never takes a parent path's numbers.
- `waypointShare` is its own module (`src/lib/motion-waypoint-share.ts`) so the runtime loads no catalogue.
- A path decides how its part comes in: the part's entrance and a parent's stagger are not drawn beside it (`hasPath()`), as with
  fade and focus with scroll.

## The Motion tab

`ScrollPathFields` (`src/components/admin/scroll-path-fields.tsx`), loaded when a path is chosen so the builder's first scripts stay
within their budget; the presets and edits it alone uses are in `src/lib/motion-path.ts` for the same reason. Homer's view: **Comes in** is one press from seven ways (from the right is the default), two choices for where it
starts and where it is in place, and **Goes out as it leaves** with five ways out. Lisa's view, under **Customise the path**: a slider
and number for every channel at each end, and the easing. Its words are the panel-only group `blocksPanel.scrollPath`.

The Motion tab's preview has a small box to scroll; it opens a little way in, so a sample that starts unseen (a path, a fade) shows at
first look, and scrolling it up reaches the start. On the canvas, every scroll effect plays as on the site once *Preview motion* is on
(checked effect by effect on 12 December 2026); it is off by default so parts hold still while a page is edited.

A show page of every effect: `/page-builder/scroll-motion` (`docs/site-pages/scroll-motion.test.ts`).

Tests: `src/lib/scroll-path.test.ts`, `e2e/signed-in/scroll-path.spec.ts`.
