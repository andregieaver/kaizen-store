// What is known of each photographed garden (D1080) beside its pictures: how the look's camera has it by day, and what is left of its light later on. The measures of
// the terrace before it, and the day it was taken on, are in `outdoors.ts`. No three.js.

import { ample, thisDevice } from "../sharpness";
import type { MoodKey, OutsideKey, Triple } from "../options";

export type PhotographedKey = Exclude<OutsideKey, "drawn">;

/**
 * What is left of a day's light, in the same measure. The photograph is the only light there is, so dusk is made of it: `sky` is what the sky gives then, and with a sun in it the shades
 * are opened, the more the smaller `flat` is (1 leaves them as they are), for after sunset nothing throws one. `colour`: how much of its colours an eye still tells. `room`: what the room's lamps throw
 * out through the glass, on what lies near it. `high` and `low` are the sky itself, overhead and along the trees.
 */
export interface Hour { sky: Triple; flat: number; colour: number; room: Triple; high: Triple; low: Triple }

export interface Place {
  /** Where in the garden's measure the place lies that the photograph was taken from: about where one stands first, so that this view is the photograph itself. */
  stand: Triple;
  /** How far the roof runs out over the glass, in metres: under a white sky alone, for a sun shines in under it. */
  eaves: number;
  /** Whether there is a picture of it as fine as the panorama is (`large.webp`). */
  large: boolean;
  /** By how much the pane has it brighter than its pictures hold it, by day; and how many times as bright what mirrors it in the room has it as the pane does. */
  lit: Triple;
  rays: number;
  /** How much more there is between light and dark in it than in the photograph, about the lawn's own light: a panorama is put together of many pictures until its shade is as easy to look into as its lawn; one picture taken out of a room is not. */
  depth: number;
  /** How much of its light the terrace keeps under the house, at the glass, and how many of its leaves the wind has taken from the places it has swept (`drifts` in `outdoors.ts`). */
  shade: number;
  swept: number;
  /** How much of its light broad patches of thicker cloud take as they drift over it: under a white sky alone, for with a sun the look's own clouds do. */
  drifts: number;
  /** How much of what its green has over its other colours is taken from it. */
  calm: number;
  /** What the sky is where nothing was photographed, straight overhead, as the pictures hold it. */
  over: Triple;
  hours: Record<Exclude<MoodKey, "daylight">, Hour>;
}

/** And how many times brighter the pane has it than that, once the day is over: the look's evening is told in numbers this small. */
export const LATE: Triple = [3, 3, 3];

/** Where a photographed garden's pictures lie for this device, in the garden's own folder: those that come first, and the photograph as fine as it is to have it at last. A computer's screen shows it as fine as the
 * panorama is; whatever is held in the hand some twenty dots a degree, and a phone has the first ones at half the size: they come sooner, and take a quarter of the room. */
export function picturesOf(key: PhotographedKey, most: number): { hand: boolean; folder: string; fine: string; horizon: string | null } {
  const hand = matchMedia("(pointer: coarse)").matches;
  const large = PLACES[key].large && !hand && most >= 8192;
  return { hand, folder: hand && Math.min(innerWidth, innerHeight) < 500 ? "small/" : "", fine: large ? "large.webp" : "colour.webp", horizon: PLACES[key].large && !large && most >= 6144 && ample(thisDevice()) ? "horizon.webp" : null };
}

/**
 * What stands at the lawn's far end, the feet of the trees and the stairs behind them, is what whoever closes in with two fingers looks at, and a phone's photograph is too coarse for it. The whole of it
 * as fine as the panorama is would take more memory than a phone has, so one that has some to spare has this strip of it: from which row to which of a picture of 2304.
 */
export const HORIZON = [1364, 1748] as const;

export const PLACES: Record<PhotographedKey, Place> = {
  /** A wide lawn in autumn before a wood, under an even white sky. */
  lawn: {
    stand: [0.4, 1.46, 0.3], eaves: 1.25, large: true, lit: [4.8, 4.27, 3.33], rays: 0.65, depth: 1.5, shade: 0.72, swept: 0.85, drifts: 0.12, calm: 0.45, over: [0.56, 0.62, 0.84],
    hours: {
      evening: { sky: [0.06, 0.085, 0.125], flat: 1, colour: 0.45, room: [0.14, 0.09, 0.05], high: [0.026, 0.042, 0.078], low: [0.083, 0.092, 0.11] },
      spotlight: { sky: [0.0193, 0.0273, 0.0383], flat: 1, colour: 0.4, room: [0.1133, 0.0733, 0.04], high: [0.01, 0.015, 0.03], low: [0.025, 0.0227, 0.025] },
    },
  },
  /** The quadrangle of a college on a sunny noon late in summer, its first leaves down. */
  court: {
    stand: [0.4, 1.46, 0.3], eaves: 0, large: true, lit: [6.1, 5.65, 4.85], rays: 0.75, depth: 1, shade: 1, swept: 0, drifts: 0, calm: 0.15, over: [0.3, 0.42, 0.62],
    hours: {
      evening: { sky: [0.042, 0.06, 0.088], flat: 0.5, colour: 0.45, room: [0.09, 0.06, 0.032], high: [0.026, 0.042, 0.078], low: [0.083, 0.092, 0.11] },
      spotlight: { sky: [0.0193, 0.0273, 0.0383], flat: 0.6, colour: 0.4, room: [0.0567, 0.0367, 0.02], high: [0.01, 0.015, 0.03], low: [0.025, 0.0227, 0.025] },
    },
  },
};
