// What the photoreal room asks of a device (D1080): how many looks at each dot smooth its edges on the move, how large the works' small
// pictures are, how many pictures make the one at rest and how fast they come, and the memory all of that takes on the graphics card. A
// phone's browser closes a page that takes too much of it. Plain numbers, no three.js.

/** Two of these look the same on a phone: its dots are smaller than an eye can tell apart, and it has a quarter of a computer's memory for them: with this limit no phone's garden takes more than the largest phone's. */
const EDGES_MOST = { phone: 0.75e6, computer: 2.2e6 } as const;
/** The pictures at rest: beyond these the eye sees no more of the grain, on a phone's small dots sooner. */
const PICTURES = { phone: 110, computer: 200 } as const;
/** After the first ones, which take the walk's place, a device that runs on its battery draws one so many milliseconds after the last: it stays cool, and a visitor who walks on has spent less of it. */
const GENTLY = 45;
/** The dots each way the garden behind the windows is drawn with, as a share of the page's: it lies far off and behind glass, and takes as much memory as the room does. */
const GARDEN = { phone: 0.69, computer: 1 } as const;
/**
 * A mirror floor or ceiling shows the garden as sharp as the window beside it, for which the garden is drawn once more, from the eye behind the
 * mirror: on the move with this share of the window's dots each way (a phone has the garden's picture of itself in the mirror until the visitor
 * stands still), and once with all of them for the pictures at rest. `fine`: in numbers finer than a screen's, or a dusk sky would show steps on a
 * large one. `dull`: the most dots a page may have for that picture to be held beside the small ones that a dull floor and a mirror floor need on a walk (glsl/dull.ts).
 */
const MIRRORED = { phone: { move: 0, fine: false, dull: 1.55e6 }, computer: { move: 0.5, fine: true, dull: Infinity } } as const;
/** The sky over the roof is soft: half as many dots each way do, but for a computer's picture of fewer dots than this, whose own are large enough to tell. */
const SKY_WHOLE = 2.2e6;
/** Once the room is finished only the clouds, and what else is seen through its glass, are drawn anew: so many milliseconds after the last time, on a battery and off one. */
const OUTSIDE = { battery: 100, mains: 50 } as const;
/**
 * The sun takes a quarter of a minute to come or go (`sunBy` in photo-sky.ts), and a finished picture follows it: one more so many milliseconds after the last, for a tenth of what a walk asks of
 * the device. Each counts for as much as one of the first `KEEPS`, so nobody sees a step, and no more grain than when so many had been added up twice over.
 */
const FOLLOW = { battery: 160, mains: 80 } as const;
const KEEPS = { phone: 36, computer: 60 } as const;

export interface DevicePlan {
  /** Looks at each dot's edges in a picture on the move with so many dots. */
  edges: (dots: number) => 2 | 4;
  /** The side of each work's small picture, which the floor and the lacquer mirror. A mirror shows them as large and as sharp as they hang, so a computer keeps the finer ones for it. */
  small: (works: number, mirrors?: boolean) => number;
  pictures: number;
  /** Milliseconds between two pictures at rest on a battery, once the first are there. */
  gently: number;
  garden: number;
  /** And, as a share of that, the garden in a mirror floor or ceiling: at rest, for a page of so many dots, where the floor is a dull mirror or none. */
  mirrored: { move: number; rest: (dots: number, dull: boolean) => 0 | 1; fine: boolean };
  /** The same share for the sky alone, in a picture with so many dots. */
  sky: (dots: number) => 0.5 | 1;
  /** The side of the clouds' picture, less than half of it on a phone. */
  clouds: 576 | 1280;
  /**
   * How large a material's picture goes to the graphics card. The marble's eight slabs make it twice as wide as any other: a phone has it half as
   * large, for a quarter of the memory, and in whole thirds, for it is a field of three by three (glsl/floor.ts).
   */
  scan: (wide: number, high: number) => [number, number];
  /** And between two of what is outside, in a finished room. */
  outside: (battery: boolean) => number;
  /** And between two pictures at rest that are added to a finished one, for the sun has come or gone since it was begun; and of how many pictures each is one then. */
  follow: (battery: boolean) => number;
  keeps: number;
}

/** `phone`: a phone or a tablet, whatever is held in the hand. `roomy`: one with memory to spare (`ample` in sharpness.ts). */
export function planFor(phone: boolean, roomy = false): DevicePlan {
  const kind = phone ? "phone" : "computer";
  return {
    edges: (dots) => (dots > EDGES_MOST[kind] ? 2 : 4),
    small: (works, mirrors = false) => (phone || (works > 12 && !mirrors) ? 256 : 512),
    pictures: PICTURES[kind],
    gently: GENTLY,
    garden: GARDEN[kind],
    mirrored: { ...MIRRORED[kind], rest: (dots, dull) => (dull && !roomy && dots > MIRRORED[kind].dull ? 0 : 1) },
    sky: (dots) => (phone || dots > SKY_WHOLE ? 0.5 : 1),
    clouds: phone ? 576 : 1280,
    scan: (wide, high) => (phone && wide > 2048 ? [3 * Math.floor(wide / 6), 3 * Math.floor(high / 6)] : [wide, high]),
    outside: (battery) => (phone || battery ? OUTSIDE.battery : OUTSIDE.mains),
    follow: (battery) => (phone || battery ? FOLLOW.battery : FOLLOW.mains),
    keeps: KEEPS[kind],
  };
}
