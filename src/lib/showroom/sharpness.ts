// With how many dots this device draws the photoreal room, on a walk and at rest (D1080): what "Auto" found out by timing it, and then what the visitor's own walk shows. A phone that has power to
// spare says so on its first steps, and comes to rest as sharp as its screen. Plain numbers, no three.js.

import { MOST_DOTS, SMOOTH_DRAW, TOP_RATIO } from "./options";
import { paced, paceFrom } from "./pace";

/** Beyond so many dots a screen held in the hand shows no more to the eye, and each million takes some eighty megabytes. */
const FINEST = 2.4e6;
/** Fewer than this many times the dots each way are not worth a picture of another size. */
const WORTH = 1.1;
/** A phone's browser closes a page that takes too much memory: only one with so many gigabytes, or more, has pictures as fine as its screen. A browser that does not say has them as they were. */
const AMPLE = 8;
/** A walk that is drawn with this share of the dots each way for so many pictures has room for more at rest, and one that comes down to this share has not. */
const HOLDS = 0.95;
const HOLDS_FOR = 30;
const FAILS = 0.75;
/** Milliseconds a picture takes at most where sixty are shown in a second. */
const IN_TIME = 16.7;

/** What of a device counts here: its memory in gigabytes, and the dots of its screen for a point of the page. */
export interface Device { memory: number; density: number }
export const thisDevice = (): Device => ({ memory: (navigator as { deviceMemory?: number }).deviceMemory ?? 0, density: window.devicePixelRatio || 1 });
export const ample = ({ memory }: Device): boolean => memory >= AMPLE;

/** How many times the best step's dots each way a page of so many points is drawn with at rest, where the device is quick enough: as many as its screen has. */
export function finest({ memory, density }: Device, points: number): number {
  const times = ample({ memory, density }) ? Math.min(density, Math.sqrt(Math.min(FINEST, MOST_DOTS) / Math.max(1, points))) / TOP_RATIO : 1;
  return times < WORTH ? 1 : times;
}

/**
 * How long the graphics card itself takes over the larger of two pictures that were timed, the smaller with `share` of its dots each way. The rest of the time is the same for both: a phone answers a
 * question only after some ten milliseconds, whatever it has drawn, and by that alone the quickest of them walked with a quarter of its dots.
 */
export const dotsTook = (small: number, large: number, share: number): number => Math.max(0, large - Math.max(0, (small - large * share ** 2) / (1 - share ** 2)));

/** `share` of the best step's dots each way: what a step of the room at rest has (`LEVELS`), or a walk. */
export function sharpness(device: () => Device = thisDevice) {
  let pace = paceFrom(1);
  let page = 1; // how many times the best step's dots each way the page has now, which are those of the picture at rest
  let strong = false; // a whole picture is done in time
  let holds = 0; // for so many pictures the walk has been drawn with nearly all of them
  let most = Infinity; // milliseconds a walk's picture with all of the best step's dots takes at most, by the walk itself
  return {
    pace: () => pace,
    /** How many times as many dots each way as the best step has are drawn at rest. */
    finer: () => Math.max(1, page),
    atMost: () => most,
    /** For a picture that is timed: the page has no more than the best step's dots. */
    trial(share: number) {
      [pace, page, strong, holds, most] = [paceFrom(share), 1, false, 0, Infinity];
    },
    /** "Auto" has timed a walk's picture with this share: so long it takes. `rest`: the share at rest. */
    timed(share: number, took: number, rest: number) {
      pace = paceFrom((share / rest) * Math.min(1, Math.sqrt(SMOOTH_DRAW / Math.max(1, took))));
      page = rest;
      strong = share >= 1 && took <= SMOOTH_DRAW;
    },
    /** One more picture of a walk, `gap` milliseconds after the last. */
    walked(gap: number) {
      pace = paced(pace, gap);
      const share = pace.share * page;
      if (pace.good >= HOLDS_FOR) most = IN_TIME / share ** 2;
      holds = share >= HOLDS ? holds + 1 : 0;
      if (holds >= HOLDS_FOR) strong = true;
      else if (share <= FAILS) strong = false;
    },
    /** The visitor stands still: only now the page may get another size, for on a walk it would be seen. The next walk goes on with as many dots as this one had. */
    stands(points: number, rest: number) {
      const next = rest * (strong && rest >= 1 ? finest(device(), points) : 1);
      pace = { ...pace, share: Math.min(1, (pace.share * page) / next) };
      page = next;
    },
  };
}
