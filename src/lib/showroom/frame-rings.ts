// A frame as the ordinary look draws it (D1080): rings of bars within one another, each in one colour. The room's own four are one ring each; a frame that suits its work can have a second one
// within, the gilded edge of a dark moulding or the dark between a canvas and the tray it stands in. Pure, and without three.js.

import { BARE } from "./hanging";
import { FRAME_LOOKS } from "./options";
import type { HungFrame, Triple } from "./options";

/** One ring: how far in from the frame's own edge it starts, how wide its bars are and how far its face stands off the wall, in metres; its colour, as it is written or as amounts of light; how rough it is, whether it has a wood's grain, and how dark its joints are. */
export interface Ring { inset: number; bar: number; depth: number; colour: string | Triple; rough: number; grain: boolean; joint: number }

/** What the picture of a wood's grain comes to (`oakStrip()` in `textures.ts`): a frame of another wood is painted in what its own colour is beside that. */
const GRAIN: Triple = [0.45, 0.32, 0.2];
/** How much of a room a gilded bar mirrors to whoever stands in it, taken as a whole: the ordinary look paints it in that. */
const MIRRORED = 0.18;
const gilded = (tone: Triple, leaf: Triple): Triple => tone.map((v, i) => v + MIRRORED * leaf[i]) as Triple;
const GOLD: Triple = [0.5, 0.33, 0.14];
const DARK: Triple = [0.012, 0.011, 0.01];

export function ringsOf(frame: HungFrame): Ring[] {
  if (!frame.bar) return [];
  if (!("make" in frame)) {
    return [{ inset: 0, bar: frame.bar, depth: frame.depth, ...FRAME_LOOKS[frame.key ?? "black"] }];
  }
  const { bar, depth, tone, wood = false, rough, leaf, gap = 0, slip = 0 } = frame, within = gap + slip;
  const outer = { inset: 0, bar: bar - within, depth, colour: leaf ? gilded(tone, leaf) : wood ? (tone.map((v, i) => v / GRAIN[i]) as Triple) : tone, rough: rough / 0.8, grain: wood, joint: 0.45 };
  if (gap) return [outer, { inset: bar - within, bar: within, depth: BARE.depth / 2, colour: DARK, rough: 0.9, grain: false, joint: 0 }];
  return slip ? [outer, { inset: bar - within, bar: within, depth: depth - 0.003, colour: GOLD, rough: 0.45, grain: false, joint: 0.45 }] : [outer];
}
