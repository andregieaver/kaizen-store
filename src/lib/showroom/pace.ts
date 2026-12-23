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
/** So many pictures in time before a little more is tried, and how long it is left alone where that was too much. */
const TRIED_AFTER = 90;
const LEFT_ALONE = 900;

export interface Pace {
  /** The share of the dots each way that the next picture is drawn with. */
  share: number;
  /** The most it may be: what was too much a moment ago. */
  most: number;
  /** The mean time between the pictures looked at so far, and how many they are. */
  mean: number;
  seen: number;
  /** What a step down has to better, and how many went by in vain: a phone that saves power draws thirty a second whatever it is shown. */
  before: number;
  vain: number;
  /** Pictures in time since the last change, and until more is tried again. */
  good: number;
  wait: number;
}

export const paceFrom = (share: number): Pace => ({ share: Math.min(1, Math.max(LEAST, share)), most: 1, mean: 0, seen: 0, before: 0, vain: 0, good: 0, wait: 0 });

/** The pace after one more picture of a walk, `gap` milliseconds after the last. */
export function paced(pace: Pace, gap: number): Pace {
  // The first after a pause, or one the page held up, says nothing of the graphics card.
  if (!(gap > 0) || gap > 400) return { ...pace, mean: 0, seen: 0 };
  const next = { ...pace, mean: (pace.mean * pace.seen + gap) / (pace.seen + 1), seen: pace.seen + 1, wait: Math.max(0, pace.wait - 1), good: gap < SLOW ? pace.good + 1 : 0 };
  if (next.seen < LOOKED_AT) return next;
  const { mean } = next;
  const looked = { ...next, mean: 0, seen: 0 };
  if (mean > SLOW && pace.vain < 3) {
    // Three steps that made nothing quicker: the clock is held by something else. They are taken back, and the walk keeps its sharpness.
    const vain = pace.before > 0 && mean > pace.before * 0.96 ? pace.vain + 1 : 0;
    if (vain === 3) return { ...looked, share: Math.min(pace.most, pace.share / (1 - STEP) ** 3), vain, before: 0, good: 0 };
    // Mostly dots: with this share of them each way it would have taken just as long as it may.
    const wanted = Math.max(1 - STEP, Math.sqrt(16 / mean));
    return { ...looked, share: Math.max(LEAST, pace.share * wanted), most: pace.wait > 0 ? Math.min(pace.most, pace.share * wanted) : pace.most, before: mean, vain, good: 0 };
  }
  if (mean < SMOOTH && next.good >= TRIED_AFTER && next.wait === 0 && pace.share < pace.most) return { ...looked, share: Math.min(pace.most, pace.share * (1 + STEP / 2)), good: 0, before: 0, vain: 0, wait: LEFT_ALONE };
  return { ...looked, before: mean > SLOW ? pace.before : 0 };
}
