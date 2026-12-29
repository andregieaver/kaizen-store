// Test support for the photoreal look (D1080): the memory it takes on the graphics card, which photo-plan.ts's numbers are chosen by. Not imported by the app.

import { PATCH } from "./glsl/patch";
import { ROUND } from "./glsl/round";

/**
 * The bytes on the graphics card of the pictures the room is drawn into: `walk` dots on the move, `page` dots at rest. `adds`: the card adds up
 * into fine numbers by itself (EXT_float_blend), so the sum need not be held twice. `garden`: the dots that what is behind the windows is drawn
 * with, the looks at each (it is drawn by itself, with how far off each dot is, then softened into the panes), and the bytes of each in the picture
 * a mirror has of it; a room without any draws only the sky over its roof, with `sky` of the page's dots each way. `dull`: the floor is a dull
 * mirror, not one polished until it is clear.
 */
export function drawnBytes({ page, walk, edges, adds, garden = null, sky, dull = true }: { page: number; walk: number; edges: number; adds: boolean; dull?: boolean; garden?: { dots: number; edges: number; mirrors?: number } | null; sky: number }) {
  const colour = 8; // four half-precise numbers
  const depth = 4;
  const small = 4 / 3; // with all its smaller copies
  return {
    moving: walk * ((colour + depth) * edges + colour),
    // One dot in four: what a dull floor meets, how far off, and the lamps; and that blurred. At rest: what is seen in a quarter of the picture, and that with what its rays find. A walk with
    // fewer dots has two of its own.
    quarters: ((page + (dull && walk < page ? walk : 0)) / 4) * (2 * colour + depth + colour),
    // What a dull floor mirrored as the visitor stopped, once more at half that size each way.
    last: dull ? (page / 16) * colour : 0,
    // The first of the two set out, but for the lamps, on a walk.
    dull: dull ? (walk / 4) * (colour + colour / 2) * small : 0,
    sum: page * 16 * (adds ? 1 : 2),
    glow: page * colour * (1 / 4 + 1 / 16 + 1 / 64 + 1 / 256 + 1 / 1024),
    outside: garden ? garden.dots * ((colour + depth) * garden.edges + 2 * colour + depth) : page * sky * sky * colour,
    mirrored: garden ? garden.dots * (garden.mirrors ?? 0) : 0,
  };
}
/** The bytes of what is read: the light and what falls straight on everything, the materials (`floor`: how large the floor's picture is) and the works' small pictures. The works' own come on top, as the ordinary look holds them too. */
export function readBytes({ light, works, small, clouds, floor }: { light: number; works: number; small: number; clouds: number; floor: [number, number] }) {
  const mips = 4 / 3;
  return {
    light: light * (light + ROUND) * 8,
    falls: light * (light + ROUND) * 4,
    floor: floor[0] * floor[1] * 4 * mips,
    oak: 1024 * 1024 * 4 * mips,
    plaster: 1024 * 1024 * 4 * mips,
    clouds: clouds * clouds * 4 * mips,
    patch: PATCH.wide * PATCH.high * 8,
    works: works * small * small * 4 * mips,
  };
}
export const megabytes = (parts: Record<string, number>) => Object.values(parts).reduce((sum, bytes) => sum + bytes, 0) / 2 ** 20;
