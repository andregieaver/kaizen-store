// The measures and the light of what the house has built outside its window before a photographed garden (D1080; `terrace.ts`, `seam.ts`), and what their shaders
// have in common. The garden's own measure is that of a window wall in the east that ends at a corner in the south (`views.ts`).

import type { OutsideKey, Triple } from "../options";

/** The glass: the window wall, and the corner's other pane. */
export const GLASS = { x: 3.25, z: 4.39 };
/** A third of a pane, so that every third joint meets a post. */
export const SLAB = 0.585;
export const GRATING = 0.22;
export const TOP = -0.09;
/** The lawn: where its photograph lies (`stand` in `places.ts`). */
export const LAWN = -0.14;
/** Where a slab's corner lies, the terrace's outer edges, and its end along the corner's other pane, which nobody sees from the room but from close to the glass. */
export const CORNER = { x: GLASS.x + GRATING, z: -4.3875 };
export const EDGE = { x: CORNER.x + 4 * SLAB, z: CORNER.z + 19 * SLAB };
export const END = CORNER.x - 18 * SLAB;
/** Where the terrace ends to the left, by how many slabs long it is. */
export const startOf = ({ long }: Pick<Outdoors, "long">) => CORNER.z - long * SLAB;
/** The bench: its lowest and its highest corner. It stands over the joint of the second and the third row, past the corner, where it does not take the lawn from whoever looks out. */
export const BENCH = { low: [CORNER.x + 2 * SLAB - 0.21, TOP, 4.75], high: [CORNER.x + 2 * SLAB + 0.21, TOP + 0.4, 6.55] } as const;
/** Where water stands after rain: the middle of each pool, and half of its width each way. Only where whoever looks out of the room sees the sky in it: under the trees it is a brown stain. */
export const POOLS = [[5.36, 0.7, 0.24, 0.78]] as const;
/** How high the house stands over it, and how far its roof stands out under a white sky (`eaves.ts`): they take that much of the sky from what lies near. */
export const HOUSE = 3.8, EAVES = 1.25;

/**
 * How thick the leaves lie at a place on the ground, from 0 to 1. No lawn has them evenly: the wind sweeps one place bare and leaves them in drifts beside it, and most lie along the kerb. By sines
 * alone, so that the page, which lays leaves of its own, and the graphics card, which takes those of the photograph away, reckon the same.
 */
export function drifts(x: number, z: number): number {
  const { sin } = Math;
  const a = x + 1.3 * sin(0.53 * z + 1.3) + 0.5 * sin(1.7 * z + 0.4) + 0.16 * sin(5.3 * z + 1.9 * x), b = z + 1.3 * sin(0.47 * x + 4.1) + 0.5 * sin(1.45 * x + 2.2) + 0.16 * sin(6.1 * x - 2.3 * z);
  const lie = sin(0.27 * a + 0.19 * b + 0.5) * sin(0.31 * b - 0.12 * a + 1.1) + 0.75 * sin(0.71 * a + 1.7) * sin(0.63 * b + 0.6) + 0.5 * sin(1.83 * a + 0.9 * b + 2.9) * sin(1.67 * b - 0.8 * a + 5.2);
  return Math.min(Math.max(0.45 + 0.62 * lie + 0.5 * Math.exp(-Math.max(x - EDGE.x, z - EDGE.z, 0) / 0.4), 0), 1);
}
/** The same for the shaders, and how much of a place is swept. */
export const DRIFTS = /* glsl */ `
float drifts(float x, float z) {
  float a = x + 1.3 * sin(0.53 * z + 1.3) + 0.5 * sin(1.7 * z + 0.4) + 0.16 * sin(5.3 * z + 1.9 * x), b = z + 1.3 * sin(0.47 * x + 4.1) + 0.5 * sin(1.45 * x + 2.2) + 0.16 * sin(6.1 * x - 2.3 * z);
  float lie = sin(0.27 * a + 0.19 * b + 0.5) * sin(0.31 * b - 0.12 * a + 1.1) + 0.75 * sin(0.71 * a + 1.7) * sin(0.63 * b + 0.6) + 0.5 * sin(1.83 * a + 0.9 * b + 2.9) * sin(1.67 * b - 0.8 * a + 5.2);
  return clamp(0.45 + 0.62 * lie + 0.5 * exp(-max(max(x - ${EDGE.x.toFixed(4)}, z - ${EDGE.z.toFixed(4)}), 0.0) / 0.4), 0.0, 1.0);
}
float swept(vec2 p) { return 1.0 - smoothstep(0.1, 0.7, drifts(p.x, p.y)); }`;
/**
 * What is grass and what is leaves in the lawn's picture, as light, and how many leaves the photograph has at a place: its red over its green there is 0.7 where none lie and 1.5 where nothing else is to
 * be seen, and in a line between them (`leaves.py`).
 */
export const FALLEN = /* glsl */ `
const vec3 BLADES = vec3(0.185, 0.251, 0.047), FALLEN = vec3(0.514, 0.339, 0.151), SEEN = vec3(0.25, 0.65, 0.1);
float strewn(vec3 there) { return clamp((there.r / there.g - 0.7) / 0.8, 0.0, 0.85); }`;

/** The day of a photograph, for the terrace: in the photograph's own measure, but for `out`. */
export interface Outdoors {
  /** What a white thing lying there gives back by the sky alone, and by the sun if it faces it. */
  sky: Triple;
  sun: Triple | null;
  way: Triple;
  /** What a white thing that the photograph calls 1 comes to in its pictures. */
  out: number;
  /** How much of the scan's own colour the slabs have, what the bench gives back, how damp all of it is, and whether water stands on it. */
  stone: Triple;
  bench: Triple;
  damp: number;
  wet: boolean;
  /** How many slabs long it is, to the left of the window's first post. */
  long: number;
  /** How many leaves lie there, and which: the first and the last of the sheet. */
  leaves: { many: number; from: number; to: number; tint: Triple };
  /** And how many on the lawn's first metres, before those of the photograph, which are as bright as this makes them. */
  fallen: { many: number; tint: Triple };
  /** The lawn's first metres from straight above, as the photograph's own camera has them at its foot, if it stood on it. */
  lawn: string | null;
  /** The same for one the sun shines on, in the garden's own folder (`ground.ts`): it comes when the room has opened. */
  ground: string | null;
}
export const OUTDOORS_OF: Record<Exclude<OutsideKey, "drawn">, Outdoors> = {
  // Under tall trees. Its own leaves and its grass have a third of what the open sky over them would give: so have the slabs.
  lawn: { sky: [0.55, 0.578, 0.692], sun: null, way: [0, 1, 0], out: 8.6, stone: [0.63, 0.6, 0.535], bench: [0.31, 0.283, 0.222], damp: 0.5, wet: true, long: 17, leaves: { many: 230, from: 0, to: 24, tint: [1, 1, 0.92] }, fallen: { many: 460, tint: [1, 0.88, 0.66] }, lawn: "lawn.webp", ground: null },
  // In the sun, in summer: the limes have dropped a few. The slabs give back what the paving does that lies in this very photograph.
  court: { sky: [0.41, 0.449, 0.508], sun: [1.527, 1.499, 1.318], way: [0.365, 0.8545, 0.37], out: 5.4, stone: [0.46, 0.42, 0.37], bench: [0.23, 0.21, 0.178], damp: 0, wet: false, long: 9, leaves: { many: 60, from: 24, to: 27, tint: [1.65, 1.75, 1.2] }, fallen: { many: 70, tint: [1.65, 1.75, 1.2] }, lawn: null, ground: "ground.webp" },
};
/** The pane's own factor by day, which the pictures are kept without (`pane.ts`). */
export const PANE: Triple = [3.2, 2.98, 2.54];

export const HEAD = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 vPlace;
out vec4 outColor;
uniform vec3 uSky, uSunny, uSun;
uniform float uEaves, uShade;
float chance(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// How much of the sky the house leaves to what lies here, and how far it is from the glass.
float from_glass(vec2 p) { vec2 d = p - vec2(${GLASS.x.toFixed(3)}, ${GLASS.z.toFixed(3)}); return max(max(d.x, d.y), 0.0); }
float bare_(float off) { return 0.5 + 0.5 * off / sqrt(off * off + ${(HOUSE * HOUSE).toFixed(2)}); }
// Under the eaves it is darker than that alone: the wall over it is dark glass, and gives nothing back. That ends about under the gutter, as softly as a white sky draws a shadow's edge.
float open_(float off) { return bare_(off - uEaves) * mix(uShade, 1.0, 0.6 * smoothstep(0.85, 1.65, off) + 0.4 * smoothstep(1.5, 2.6, off)); }
// What the bench takes of it from the ground at its foot: of each of its sides as much as stands over the horizon there.
const vec3 LOW = vec3(${BENCH.low.map((v) => v.toFixed(4)).join(", ")}), HIGH = vec3(${BENCH.high.map((v) => v.toFixed(4)).join(", ")});
float side(float off, float from, float to) { return off <= 0.0 ? 0.0 : 0.159 * (1.0 - off / sqrt(off * off + ${((BENCH.high[1] - TOP) ** 2).toFixed(4)})) * (atan(to / off) - atan(from / off)); }
float benched(vec2 p) {
  vec2 a = LOW.xz - p, b = HIGH.xz - p, near = max(max(a, -b), 0.0);
  return (1.0 - side(a.x, a.y, b.y) - side(-b.x, a.y, b.y) - side(a.y, a.x, b.x) - side(-b.y, a.x, b.x)) * (1.0 - 0.4 * exp(-length(near) / 0.014));
}
// A ray and the bench: how far off it goes in, and how far out again.
vec2 through(vec3 from, vec3 way) {
  vec3 a = (LOW - from) / way, b = (HIGH - from) / way, near = min(a, b), far = max(a, b);
  return vec2(max(max(near.x, near.y), max(near.z, 0.0)), min(far.x, min(far.y, far.z)));
}
float even(vec2 p) {
  vec2 i = floor(p), v = p - i;
  v *= v * (3.0 - 2.0 * v);
  return mix(mix(chance(i), chance(i + vec2(1.0, 0.0)), v.x), mix(chance(i + vec2(0.0, 1.0)), chance(i + 1.0), v.x), v.y);
}
vec3 pressed(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }`;
/** The garden's own picture, for whoever takes light or colour from it. */
export const GARDEN = /* glsl */ `
uniform sampler2D uColour;
uniform vec4 uAcross, uUp;
uniform vec3 uStand;                 // how it is bent, and where in the room it was taken from
uniform float uTurn;                 // how far the photograph is turned round (views.ts)
uniform float uFine;                 // how many times twice as wide it is as one of 4096 dots
float bent(float a, vec4 by) { return (a / sqrt(1.0 + a * a * by.z * by.z) - by.x) * by.y; }
// What lies that way, in degrees to the right of straight out and over the horizon, as light. soft: which of its smaller copies, counted from a picture of 4096 dots, whichever is there.
vec3 garden(vec2 ways, float soft) {
  vec3 c = textureLod(uColour, vec2(bent(clamp(ways.x + degrees(uTurn), -94.0, 129.0), uAcross), 1.0 - bent(clamp(ways.y, -19.0, 44.0), uUp)), soft + uFine).rgb;
  return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.02);
}`;
/** As much of chance as is wanted, but the same leaves in the same places every time. */
export function dice(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
