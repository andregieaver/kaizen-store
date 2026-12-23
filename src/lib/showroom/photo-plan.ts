// What the photoreal room asks of a device (D1080): how many looks at each dot smooth its edges on the move, how large the works' small
// pictures are, how many pictures make the one at rest and how fast they come, and the memory all of that takes on the graphics card. A
// phone's browser closes a page that takes too much of it. Plain numbers, no three.js.

/** Two of these look the same on a phone: its dots are smaller than an eye can tell apart, and it has a quarter of a computer's memory for them. */
const EDGES_MOST = { phone: 0.8e6, computer: 2.2e6 } as const;
/** The pictures at rest: beyond these the eye sees no more of the grain, on a phone's small dots sooner. */
const PICTURES = { phone: 110, computer: 200 } as const;
/** After the first ones, which take the walk's place, a device that runs on its battery draws one so many milliseconds after the last: it stays cool, and a visitor who walks on has spent less of it. */
const GENTLY = 45;
/** The dots each way the garden behind the windows is drawn with, as a share of the page's: it lies far off and behind glass, and takes as much memory as the room does. */
const GARDEN = { phone: 0.72, computer: 1 } as const;
/** The sky over the roof is soft: half as many dots each way do, but for a computer's picture of fewer dots than this, whose own are large enough to tell. */
const SKY_WHOLE = 2.2e6;
/** Once the room is finished only the clouds, and what else is seen through its glass, are drawn anew: so many milliseconds after the last time, on a battery and off one. */
const OUTSIDE = { battery: 100, mains: 50 } as const;

export interface DevicePlan {
  /** Looks at each dot's edges in a picture on the move with so many dots. */
  edges: (dots: number) => 2 | 4;
  /** The side of each work's small picture, which the floor and the lacquer mirror. A mirror shows them as large and as sharp as they hang, so a computer keeps the finer ones for it. */
  small: (works: number, mirrors?: boolean) => number;
  pictures: number;
  /** Milliseconds between two pictures at rest on a battery, once the first are there. */
  gently: number;
  garden: number;
  /** The same share for the sky alone, in a picture with so many dots. */
  sky: (dots: number) => 0.5 | 1;
  /** The side of the clouds' picture, half of it on a phone. */
  clouds: 640 | 1280;
  /** And between two of what is outside, in a finished room. */
  outside: (battery: boolean) => number;
}

/** `phone`: a phone or a tablet, whatever is held in the hand. */
export function planFor(phone: boolean): DevicePlan {
  const kind = phone ? "phone" : "computer";
  return {
    edges: (dots) => (dots > EDGES_MOST[kind] ? 2 : 4),
    small: (works, mirrors = false) => (phone || (works > 12 && !mirrors) ? 256 : 512),
    pictures: PICTURES[kind],
    gently: GENTLY,
    garden: GARDEN[kind],
    sky: (dots) => (phone || dots > SKY_WHOLE ? 0.5 : 1),
    clouds: phone ? 640 : 1280,
    outside: (battery) => (phone || battery ? OUTSIDE.battery : OUTSIDE.mains),
  };
}

/**
 * The bytes on the graphics card of the pictures the room is drawn into: `walk` dots on the move, `page` dots at rest. `adds`: the card adds up
 * into fine numbers by itself (EXT_float_blend), so the sum need not be held twice. `garden`: the dots that what is behind the windows is drawn
 * with, and the looks at each (it is drawn by itself, then softened into the panes); a room without any draws only the sky over its roof, with
 * `sky` of the page's dots each way.
 */
export function drawnBytes({ page, walk, edges, adds, garden = null, sky }: { page: number; walk: number; edges: number; adds: boolean; garden?: { dots: number; edges: number } | null; sky: number }) {
  const colour = 8; // four half-precise numbers
  const depth = 4;
  const small = 4 / 3; // with all its smaller copies
  return {
    moving: walk * ((colour + depth) * edges + colour),
    // One dot in four: what is met, how far off, and the lamps; then the same blurred.
    dull: (walk / 4) * (3 * colour * small + depth + colour),
    shot: page * (colour + depth),
    sum: page * 16 * (adds ? 1 : 2),
    glow: page * colour * (1 / 4 + 1 / 16 + 1 / 64 + 1 / 256 + 1 / 1024),
    outside: garden ? garden.dots * ((colour + depth) * garden.edges + 2 * colour) : page * sky * sky * colour,
  };
}
/** The bytes of what is read: the light, the materials and the works' small pictures. The works' own come on top, as the ordinary look holds them too. */
export function readBytes({ light, works, small, clouds }: { light: number; works: number; small: number; clouds: number }) {
  const mips = 4 / 3;
  return {
    light: light * light * 8,
    floor: 2048 * 2048 * 4 * mips,
    oak: 1024 * 1024 * 4 * mips,
    plaster: 1024 * 1024 * 4 * mips,
    clouds: clouds * clouds * 4 * mips,
    works: works * small * small * 4 * mips,
  };
}
export const megabytes = (parts: Record<string, number>) => Object.values(parts).reduce((sum, bytes) => sum + bytes, 0) / 2 ** 20;
