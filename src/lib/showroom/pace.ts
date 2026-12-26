// How sharp a walk through the photoreal room is drawn (D1080). A picture on the move may only take so long, and what it takes changes
// from place to place and as a phone gets warm. So its sharpness follows the clock, by steps too small to see and only while the visitor
// moves; the page's own picture keeps its size, and the one at rest is always as sharp as it comes. Plain numbers, no three.js.

/** The least share of the dots each way a walk is drawn with, of those the picture at rest has. */
const LEAST = 0.42;
/** The largest step from one sharpness to the next, and how many pictures are looked at before the next is taken. */
const STEP = 0.07;
const LOOKED_AT = 6;
/** The milliseconds from one picture to the next that a walk may take, and that say there is time to spare. */
const SLOW = 20;
const SMOOTH = 17.6;
/** A screen shows a picture that takes a little too long only every second time: it takes half the dots, so many steps, before one can tell whether fewer help. */
const IN_VAIN = 6;
/** So many pictures in time before a little more is tried, and how long it is left alone where that was too much. */
const TRIED_AFTER = 90;
const LEFT_ALONE = 900;
/** Until it was too much for the first time, a little more is tried after so many already. And each time it was, it is left alone twice as long, up to so many times: nothing pumps back and forth. */
const TRIED_FIRST = 24;
const LONGEST = 8;
/** On a quick screen pictures that follow one another within so many milliseconds tell by themselves that there is time to spare: sixty a second with all the dots are better than twice as many with a quarter. */
const QUICK = 11.6;
/** One picture that takes so many times as long as those before it was held up by something else than its dots. */
const HELD_UP = 4;

export interface Pace {
  /** The share of the dots each way that the next picture is drawn with. */
  share: number;
  /** The fewest dots were still too many: mirrors in mirrors are left out as well, and where that costs nothing else half of the smoothing of edges. */
  thrift: boolean;
  /** The mean time between the pictures looked at so far, and how many they are. */
  mean: number;
  seen: number;
  /** What a step down has to better, how many went by in vain, and the share before them: a phone that saves power draws thirty a second whatever it is shown. */
  before: number;
  vain: number;
  from: number;
  /** Pictures in time since the last change; those left in which a step up shows whether it was too much; and those until another is tried. */
  good: number;
  raised: number;
  wait: number;
  /** How often a step up was too much. */
  fails: number;
}

/** At rest pictures are added up. So many of them before the still one starts to take over from the walk's, and by which it is there. */
export const FIRST = 6;
export const FADED = 36;
/** And in no fewer milliseconds than this, however quick the screen: at 120 pictures a second it was there within a third of a second, and seen to come. */
const SOFTLY = 800;
/** How much of the walk's own picture is still on show, `count` pictures and `passed` milliseconds after the visitor came to rest. */
export function lingers(count: number, passed: number): number {
  const t = Math.min(1, Math.max(0, Math.min((count - FIRST) / (FADED - FIRST), passed / SOFTLY)));
  return 1 - t * t * (3 - 2 * t);
}

/** Where a picture takes this many milliseconds even with the fewest dots, no walk is one: a browser that draws without a graphics card takes a second. */
const NO_WALK = 100;
/**
 * Whether a device that takes `took` milliseconds over a picture with this share of the dots each way is too weak to walk at all. It keeps the
 * ordinary look; for whoever is shown the other nevertheless, or where a device gets slower later, whoever goes somewhere is there at once.
 */
export const tooWeak = (took: number, share: number): boolean => took * (LEAST / share) ** 2 > NO_WALK;

/**
 * A device without a graphics card makes the look's programs with the same few processors that draw the room: a garden drawn as often as they can
 * kept them from it for a quarter of an hour. So while the programs are made, what moves by itself waits this many milliseconds for its next
 * picture, by how many one takes. The visitor's own steps never wait.
 */
export const restraint = (took: number): number => (took > 100 ? 500 : took > 25 ? 250 : 0);

export const paceFrom = (share: number): Pace => ({ share: Math.min(1, Math.max(LEAST, share)), thrift: false, mean: 0, seen: 0, before: 0, vain: 0, from: 1, good: 0, raised: 0, wait: 0, fails: 0 });

/** The pace after one more picture of a walk, `gap` milliseconds after the last. */
export function paced(pace: Pace, gap: number): Pace {
  // The first after a pause, or one the page held up, says nothing of the graphics card.
  if (!(gap > 0) || gap > 400 || (pace.seen > 1 && gap > SLOW && gap > HELD_UP * pace.mean)) return { ...pace, mean: 0, seen: 0 };
  const next = { ...pace, mean: (pace.mean * pace.seen + gap) / (pace.seen + 1), seen: pace.seen + 1, good: gap < SLOW ? pace.good + 1 : 0, raised: Math.max(0, pace.raised - 1), wait: Math.max(0, pace.wait - 1) };
  if (next.seen < LOOKED_AT) return next;
  const { mean } = next;
  const looked = { ...next, mean: 0, seen: 0 };
  if (mean > SLOW && pace.vain < IN_VAIN) {
    const vain = pace.before > 0 && mean > pace.before * 0.96 ? pace.vain + 1 : 0;
    const from = vain > 0 ? pace.from : pace.share;
    const failed = next.raised > 0;
    const down = { ...looked, vain, from, good: 0, raised: 0, wait: failed ? LEFT_ALONE * Math.min(LONGEST, 2 ** pace.fails) : next.wait, fails: pace.fails + (failed ? 1 : 0) };
    if (pace.share === LEAST) return { ...looked, thrift: true, raised: 0, wait: down.wait };
    // All those steps made nothing quicker: the clock is held by something else. They are taken back, and the walk keeps its sharpness.
    if (vain === IN_VAIN) return { ...down, share: from, before: 0 };
    // Mostly dots: with this share of them each way it would have taken just as long as it may.
    return { ...down, share: Math.max(LEAST, pace.share * Math.max(1 - STEP, Math.sqrt(16 / mean))), before: mean };
  }
  const enough = mean <= QUICK ? LOOKED_AT : pace.fails > 0 ? TRIED_AFTER : TRIED_FIRST;
  if (mean < SMOOTH && next.good >= enough && next.wait === 0 && (pace.share < 1 || pace.thrift)) return { ...looked, share: pace.thrift ? pace.share : Math.min(1, pace.share * (1 + STEP / 2)), thrift: false, before: 0, vain: 0, good: 0, raised: TRIED_AFTER };
  return { ...looked, before: 0, vain: mean < SMOOTH ? 0 : pace.vain };
}
