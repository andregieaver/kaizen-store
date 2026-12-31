// What lies between the glass and a photographed garden (D1080). A drain under a steel grating at the foot of the window and four rows
// of dark concrete slabs, a hand lower than the room's floor and a little higher than the lawn, with a bench cast in one piece and what the wind and the rain have left.
// It stands nearest of all that is outdoors, so it moves most as one walks, and it is real: nothing of it comes from the panorama but its light and what water mirrors. The pictures are scans (ambientCG, CC0), made ready by
// `services/light/outside/terrace.py`: 25 slabs, each of which fits beside any other, and 27 leaves.

import * as THREE from "three";

import type { Triple } from "../options";
import { BENCH, CORNER, dice, drifts, EAVES, EDGE, END, GARDEN, GLASS, GRATING, HEAD, LAWN, type Outdoors, PANE, POOLS, SLAB, startOf, TOP } from "./outdoors";
import { ground as groundOf, REACH } from "./ground";
import { GRASS, GRASS_VERTEX, LAWNS, tufts } from "./seam";

/** `nearer`: for the depth alone, or the photographed lawn would flicker through. */
const vertex = (nearer: number) => /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 projectionMatrix, viewMatrix;
out vec3 vPlace;
void main() {
  vPlace = position;
  gl_Position = projectionMatrix * vec4((viewMatrix * vec4(position, 1.0)).xyz * ${nearer.toFixed(3)}, 1.0);
}`;
const SLABS = /* glsl */ `${HEAD}
uniform sampler2D uSlabs, uHigh;
${GARDEN}
uniform vec3 cameraPosition;
uniform float uDamp;
uniform bool uWet;
uniform vec3 uStone, uBench;
const vec4 POOLS[${POOLS.length}] = vec4[${POOLS.length}](${POOLS.map((pool) => `vec4(${pool.map((v) => v.toFixed(2)).join(", ")})`).join(", ")});
void main() {
  vec2 out_ = vPlace.xz - vec2(${GLASS.x.toFixed(3)}, ${GLASS.z.toFixed(3)});
  float off = from_glass(vPlace.xz), open = open_(off);
  vec3 v = vPlace - cameraPosition;
  float far = length(v);
  v /= far;
  // Each place has one of the scan's 25 slabs, as it is or turned round; where it is read has no jumps, or a line would stand in the joints.
  vec2 g = (vPlace.xz - vec2(${CORNER.x.toFixed(4)}, ${CORNER.z.toFixed(4)})) / ${SLAB.toFixed(4)}, n = floor(g), f = g - n;
  float pick = chance(n + vec2(3.0, 17.0)), other = chance(n + vec2(41.0, 5.0)), turn = other > 0.5 ? -1.0 : 1.0;
  vec2 at = (vec2(floor(pick * 5.0), floor(fract(pick * 37.7) * 5.0)) + 0.5 + turn * (f - 0.5)) / 5.0, dx = turn * dFdx(g) / 5.0, dy = turn * dFdy(g) / 5.0;
  vec3 c = textureGrad(uSlabs, at, dx, dy).rgb;
  float one = 1.5 / 512.0, high = textureGrad(uHigh, at, dx, dy).r;
  vec2 slope = vec2(textureGrad(uHigh, at + vec2(one, 0.0), dx, dy).r - textureGrad(uHigh, at - vec2(one, 0.0), dx, dy).r, textureGrad(uHigh, at + vec2(0.0, one), dx, dy).r - textureGrad(uHigh, at - vec2(0.0, one), dx, dy).r) * turn;
  // Where a dot is wider than a joint, the joint leans no way at all: it would shine there as a white dash.
  slope *= smoothstep(4.0, 1.2, length(max(abs(dx), abs(dy))) / one);
  // No two slabs came out of the same mix, and none lies quite level.
  float tone = chance(n + vec2(7.0, 29.0));
  c *= uStone * (0.84 + 0.32 * tone) * mix(vec3(1.03, 1.0, 0.95), vec3(0.97, 1.0, 1.04), other);
  // Damp from the night: dark where it stands in the pores and the joints, drying from the middle of a slab and where the wind gets at it. In the lowest places it still
  // stands as water, up to a rim that follows the joints and the pores, and round each of these the slabs are wet.
  float damp = 0.0, water = 0.0;
  if (uDamp > 0.0) {
    vec2 p = vPlace.xz, foot = max(max(LOW.xz - p, p - HIGH.xz), 0.0);
    float patches = 0.62 * even(p * 1.7 + 3.0) + 0.38 * even(p * 5.3), deep = -1.0;
    if (uWet) {
      for (int k = 0; k < ${POOLS.length}; k++) deep = max(deep, 1.0 - length((p - POOLS[k].xy) / POOLS[k].zw));
      deep += 0.9 * (even(p * 2.9 + 11.0) - 0.5) + 0.4 * (even(p * 8.0) - 0.5) + 0.5 * (0.6 - high) + 0.25 * (tone - 0.5);
      water = smoothstep(0.02, 0.4, deep);
    }
    damp = max(smoothstep(0.0, 1.0, (uDamp - 0.5) * 2.2 + 0.4 + (patches - 0.5) * 2.4 + (0.62 - high) * 1.1 + (tone - 0.5) * 0.5 + 0.7 * exp(-length(foot) / 0.05)), smoothstep(-0.55, 0.05, deep));
  }
  c = mix(c, c * c * 1.3 + c * 0.34, damp);
  vec3 up = normalize(vec3(-slope.x * 0.9, 1.0, -slope.y * 0.9) + vec3((pick - 0.5) * 0.012, 0.0, (tone - 0.5) * 0.012));
  // The frame's foot and the joints hold the light back.
  float shut = (1.0 - 0.45 * exp(-off / 0.03)) * mix(0.6, 1.0, smoothstep(0.05, 0.5, high)) * benched(vPlace.xz);
  vec2 shade = through(vPlace, uSun);
  vec3 light = c * mix(1.0, 0.8, water) * (uSky * open * shut + uSunny * max(dot(up, uSun), 0.0) * (1.0 - smoothstep(0.0, 0.03, shade.y - shade.x)));
  // What is damp mirrors the garden and the sky over it, drawn out long; and all concrete does a little, seen from the side.
  vec3 r = reflect(v, normalize(mix(vec3(0.0, 1.0, 0.0), up, 0.5)));
  vec2 ways = degrees(vec2(atan(r.z, r.x), atan(max(r.y, 0.02), length(r.xz))));
  float grazing = 0.022 + 0.978 * pow(1.0 - clamp(-v.y, 0.0, 1.0), 5.0), gloss = mix(0.05, 0.3, damp) * mix(0.5, 1.0, smoothstep(0.2, 0.7, high));
  vec3 seen = 0.3 * garden(ways, 5.0) + 0.25 * garden(ways * vec2(1.0, 0.55), 5.0) + 0.27 * garden(ways * vec2(1.0, 1.5) + vec2(0.0, 2.0), 5.5) + 0.18 * garden(ways * vec2(1.0, 2.1) + vec2(0.0, 5.0), 6.0);
  light += seen * grazing * gloss * shut * (1.0 - water);
  if (water > 0.0) {
    // Standing water is a mirror: the trees stand on their heads in it under where they stand, and the bench if it is in the way.
    vec3 back = normalize(vec3(v.x + 0.004 * (even(vPlace.xz * 9.0) - 0.5), -v.y, v.z + 0.004 * (even(vPlace.zx * 9.0) - 0.5))), to = vPlace + back * 24.0 - uStand.xyz;
    vec2 bench = through(vPlace, back);
    vec3 there = garden(degrees(vec2(atan(to.z, to.x), atan(to.y, length(to.xz)))), 0.8);
    // As a camera set for the room has it, a sky that lies in a puddle is pale and no more: as bright as it is, it was a white hole in the slabs.
    there /= 1.0 + 2.2 * max(there.r, max(there.g, there.b));
    light += mix(there, uBench * uSky * 0.3, smoothstep(0.0, 0.02, bench.y - bench.x)) * grazing * water;
  }
  // The grating at the glass: bars across it, a frame along both its sides.
  if (off < ${GRATING.toFixed(3)}) {
    float along = (out_.x > out_.y ? vPlace.z : vPlace.x) / 0.0225, wide = max(fwidth(along), 1e-4), thin = max(fwidth(off), 1e-5);
    float bars = mix(clamp((0.19 - abs(fract(along) - 0.5)) / wide + 0.5, 0.0, 1.0), 0.38, smoothstep(0.6, 1.6, wide));
    float rods = clamp((0.0035 - abs(abs(off - ${(GRATING / 2).toFixed(4)}) - 0.026)) / thin + 0.5, 0.0, 1.0), rim = clamp((abs(off - ${(GRATING / 2).toFixed(4)}) - ${(GRATING / 2 - 0.006).toFixed(4)}) / thin + 0.5, 0.0, 1.0);
    float steel = max(max(bars, rods), rim);
    vec3 below = uSky * 0.006, bar = (0.055 + 0.05 * even(vPlace.xz * 30.0)) * (uSky * open + uSunny * uSun.y) * (1.0 - 0.5 * exp(-off / 0.02)) + seen * grazing * 0.35;
    light = mix(below, bar, steel);
  }
  // Its outer edge is a little worn, and has the sky on it.
  float rim_ = min(${EDGE.x.toFixed(4)} - vPlace.x, ${EDGE.z.toFixed(4)} - vPlace.z);
  light *= 1.0 + 0.35 * smoothstep(0.012, 0.004, rim_);
  outColor = vec4(pressed(light), 0.0);
}`;
/** The bench: cast in one piece, its edges a little worn, its foot damp. Its corners are all it has; which way a dot faces follows from where it is. */
const BENCHES = /* glsl */ `${HEAD}
uniform sampler2D uSlabs;
uniform vec3 uBench;
uniform float uDamp;
// Concrete from the inside of one slab of the scan, folded, so that it goes on without a seam.
vec3 poured(vec2 p, vec2 cell) {
  vec2 s = p / ${SLAB.toFixed(4)}, at = (cell + 0.1 + 0.8 * abs(fract(s / 1.6) * 2.0 - 1.0)) / 5.0;
  return textureGrad(uSlabs, at, dFdx(s) / 5.0, dFdy(s) / 5.0).rgb;
}
void main() {
  vec3 half_ = (HIGH - LOW) * 0.5, m = vPlace - (HIGH + LOW) * 0.5, w = abs(m) / half_, s = sign(m), edge = half_ - abs(m);
  vec3 n = m.y / half_.y > max(w.x, w.z) ? vec3(0.0, 1.0, 0.0) : w.x > w.z ? vec3(s.x, 0.0, 0.0) : vec3(0.0, 0.0, s.z);
  float up = vPlace.y - LOW.y, along = n.z != 0.0 ? vPlace.x : vPlace.z;
  vec2 p = n.y > 0.5 ? vPlace.zx : vec2(along, vPlace.y);
  // The scan has more grit in it than a cast face.
  vec3 c = mix(poured(p + 0.13, vec2(2.0, 1.0)), poured(p.yx * 0.83 + 0.41, vec2(3.0, 2.0)), smoothstep(0.3, 0.7, even(p * 3.1)));
  float grey = dot(c, vec3(0.3, 0.55, 0.15));
  c = uBench * (0.62 + 0.38 * clamp(grey / 0.2, 0.0, 2.4)) * (0.86 + 0.28 * even(p * vec2(1.6, 2.3) + 5.0));
  // Small holes, where air stood against the mould.
  vec2 q = p * 55.0, cell = floor(q);
  float size = chance(cell);
  c *= 1.0 - 0.5 * step(0.95, size) * smoothstep(0.08, 0.0, length(q - cell - 0.5 - 0.6 * (vec2(chance(cell + 9.0), chance(cell + 27.0)) - 0.5)) - (size - 0.95) * 2.4) * smoothstep(1.2, 0.4, fwidth(q.x) + fwidth(q.y));
  // Rain has run down its sides, and its foot draws water from the slabs.
  if (n.y < 0.5) c *= 1.0 - 0.2 * smoothstep(0.35, 0.95, 0.6 * even(vec2(along * 9.0, up * 1.1)) + 0.4 * even(vec2(along * 31.0, up * 2.3))) * smoothstep(0.05, 0.35, up);
  float damp = uDamp > 0.0 ? smoothstep(0.02, -0.02, up - 0.035 - 0.05 * even(vec2(along * 5.0, 1.0)) - 0.02 * even(vec2(along * 23.0, 3.0))) * step(n.y, 0.5) : 0.0;
  // On top it dries from the edges; what still lies there is a thin film.
  float film = 0.0;
  if (uDamp > 0.0 && n.y > 0.5) film = smoothstep(0.42, 0.62, 0.6 * even(p * vec2(2.6, 5.0) + 21.0) + 0.4 * even(p * 11.0) + 0.12 * smoothstep(0.02, 0.12, min(edge.x, edge.z)));
  c = mix(c, c * 0.52, max(damp, 0.75 * film));
  // Its edges are round, here more and there less.
  float round_ = 0.007 + 0.007 * even(vec2(along * 13.0, 7.0));
  vec3 turned = clamp(1.0 - edge / round_, 0.0, 1.0);
  vec3 faces = normalize(n + s * turned * turned * (1.0 - abs(n)));
  // The sky from above and from the garden; toward the house there is little of it, and the slabs give some back.
  float open = open_(from_glass(vPlace.xz)), low = smoothstep(0.0, 0.22, up);
  float light = faces.y > 0.0 ? faces.y * open : 0.0;
  light += (1.0 - abs(faces.y)) * mix(0.55, 1.0, low) * (faces.x < 0.0 ? mix(0.36, 0.2, -faces.x) : mix(0.36, 0.52, faces.x));
  vec3 out_ = c * (uSky * light + uSunny * (max(dot(faces, uSun), 0.0) + 0.12 * uSun.y * (1.0 - abs(faces.y)) * mix(0.3, 1.0, low)));
  outColor = vec4(pressed(out_), 0.0);
}`;
const LEAF_VERTEX = /* glsl */ `
precision highp float;
in vec3 position, normal, tint;
in vec2 uv;
uniform mat4 projectionMatrix, viewMatrix;
out vec3 vPlace, vUp, vTint;
out vec2 vAt;
void main() {
  vPlace = position;
  vUp = normal;
  vTint = tint;
  vAt = uv;
  gl_Position = projectionMatrix * vec4((viewMatrix * vec4(position, 1.0)).xyz * 0.905, 1.0);
}`;
/** What a leaf keeps from the ground under it: a soft dark rim, and in the sun its shadow. */
const SHADES = /* glsl */ `${HEAD}
in vec3 vUp, vTint;
in vec2 vAt;
uniform sampler2D uShades;
void main() {
  vec2 s = texture(uShades, vAt).rg;
  outColor = vec4(vec3(1.0 - vTint.x * (0.62 * s.r + 0.38 * s.g)), 1.0);
}`;
const LEAVES = /* glsl */ `${HEAD}
${GARDEN}
in vec3 vUp, vTint;
in vec2 vAt;
uniform sampler2D uLeaves;
uniform vec3 uTint, uFallen, cameraPosition;
void main() {
  // What lies farther off is a little softer.
  vec4 t = texture(uLeaves, vAt, 1.3 * smoothstep(3.0, 9.0, length(vPlace - cameraPosition)));
  // What it lies on: the bench, the slabs or the lawn. Grass stands up round a leaf that lies in it, and through it at its rim.
  float a = smoothstep(0.25, 0.75, t.a), under = vTint.z, own = fract(vTint.x * 97.3);
  bool lawn = under < LOW.y - 0.001;
  if (lawn) a *= smoothstep(-0.005, 0.005, vPlace.y - under + 0.007 - 0.032 * (0.55 * even(vPlace.xz * 46.0) + 0.45 * even(vPlace.xz * 170.0)));
  if (a < 0.02) discard;
  // The longer one has lain the paler it is, and the wetter the browner: no two are alike.
  vec3 c = mix(t.rgb, dot(t.rgb, vec3(0.35, 0.55, 0.1)) * vec3(1.7, 1.12, 0.58), vTint.y) * (lawn ? uFallen : uTint) * vTint.x * mix(vec3(0.52, 0.42, 0.36), vec3(1.08, 1.08, 0.84), own), up = normalize(vUp);
  // Its under side is paler.
  if (!gl_FrontFacing) { up = -up; c = mix(c, vec3(dot(c, vec3(0.45, 0.4, 0.15))), 0.3) * 1.15; }
  float open = open_(from_glass(vPlace.xz)) * (abs(under - LOW.y) > 0.001 ? 1.0 : benched(vPlace.xz)), low = smoothstep(-0.004, 0.022, vPlace.y - under);
  // From the sky by the way it faces, and from the slabs what comes from below; some comes through it.
  vec3 light = uSky * open * (mix(0.5, 1.0, low) * (0.55 + 0.45 * up.y) + 0.10);
  float faces = dot(up, uSun);
  vec2 shade = through(vPlace, uSun);
  light += uSunny * (max(faces, 0.0) + 0.22 * max(-faces, 0.0)) * (1.0 - smoothstep(0.0, 0.03, shade.y - shade.x));
  if (uSunny.g > 0.0 && lawn) {
    // Where the photographed lawn lies in the shade of its trees, so does what lies on it.
    vec3 to = vPlace - uStand.xyz;
    float sunlit = smoothstep(0.055, 0.11, dot(garden(degrees(vec2(atan(to.z, to.x), atan(to.y, length(to.xz)))), 4.0), vec3(0.25, 0.65, 0.1)));
    light = mix(uSky * open * 0.7, light, sunlit);
  }
  outColor = vec4(pressed(c * light + 0.03 * uSky * open * max(up.y, 0.0)) * a, a);
}`;

/**
 * The sheet of leaves: how it is divided, how wide a cell is of each kind, in metres, and how far each leaf's picture reaches from the middle of its cell: along its
 * stem all the same part of the cell's width, to its sides each its own part of the cell's height (measured in the sheet).
 */
export const SHEET = {
  across: 5, down: 6, wide: 204 / 1024, high: 170 / 1024, kinds: [[0, 0.206], [16, 0.14], [24, 0.12]] as const, long: 0.39,
  sides: [0.28, 0.27, 0.37, 0.36, 0.28, 0.27, 0.23, 0.23, 0.34, 0.24, 0.24, 0.29, 0.3, 0.34, 0.23, 0.29, 0.2, 0.2, 0.24, 0.24, 0.21, 0.21, 0.24, 0.24, 0.31, 0.27, 0.34],
};
/** How high a leaf may curl, in metres. */
const HIGHEST = 0.045;

/** How high a net of `along` corners in a row lies at a place between them. */
export function between_(heights: number[], along: number, u: number, v: number): number {
  const [i, j] = [Math.floor(u), Math.floor(v)], row = (k: number) => heights[k * along + i] * (1 - u + i) + (heights[k * along + i + 1] ?? 0) * (u - i);
  return row(j) * (1 - v + j) + (v > j ? row(j + 1) * (v - j) : 0);
}

/** The leaves and what they keep from the ground, as two nets in which each leaf is bent in its own way. */
export function scatter(day: Pick<Outdoors, "leaves" | "fallen" | "way" | "sun" | "long">, seed = 7) {
  const { leaves, fallen, way, sun } = day, toss = dice(seed), between = (a: number, b: number) => a + (b - a) * toss();
  const places: { x: number; z: number; off: number; on: number }[] = [], first = startOf(day), [low, high] = [BENCH.low, BENCH.high];
  const put = (x: number, z: number, on = TOP) => places.push({ x, z, on, off: Math.max(x - GLASS.x, z - GLASS.z) });
  // Four lie on the bench, and the wind has driven some against its foot.
  for (const [x, z] of [[0.3, 0.21], [0.62, 0.34], [0.45, 0.8], [0.75, 0.87]]) put(low[0] + x * (high[0] - low[0]), low[2] + z * (high[2] - low[2]), high[1]);
  for (let n = 0; n < 15; n++) {
    const gap = 0.02 + 0.13 * toss() ** 2;
    if (n % 5 === 4) put(between(low[0], high[0]), high[2] + gap);
    else put(low[0] - gap, low[2] + (high[2] - low[2]) * (n % 5 < 3 ? between(0.55, 1.05) : between(0, 0.5)));
  }
  // It has cleared the open slabs and left more at the foot of the glass and along the grass, where the lawn beside it has a drift, and here and there a heap.
  const heaps = Array.from({ length: 9 }, () => ({ x: between(CORNER.x, EDGE.x), z: between(-9, EDGE.z), wide: between(0.12, 0.45) }));
  for (let tries = 0; places.length < leaves.many && tries < 40_000; tries++) {
    const east = toss() < 0.78, x = east ? between(GLASS.x + 0.06, EDGE.x + 0.03) : between(-3.5, GLASS.x), z = east ? between(Math.max(-12, first), EDGE.z + 0.02) : between(GLASS.z + 0.06, EDGE.z + 0.02);
    if (x > low[0] - 0.02 && x < high[0] + 0.02 && z > low[2] - 0.02 && z < high[2] + 0.02) continue;
    const off = Math.max(x - GLASS.x, z - GLASS.z), rim = Math.min(EDGE.x - x, EDGE.z - z);
    const often = 0.05 + 0.28 * Math.exp(-Math.max(off - GRATING, 0) / 0.09) * (off > GRATING * 0.6 ? 1 : 0.25) + drifts(x, z) ** 2 * Math.exp(-Math.max(rim, 0) / 0.16) + heaps.reduce((sum, h) => sum + 0.8 * Math.exp(-((x - h.x) ** 2 + (z - h.z) ** 2) / (2 * h.wide ** 2)), 0);
    if (toss() < often) put(x, z);
  }
  // On the lawn they lie before those of the photograph, thick at the edge and thinner farther out, and in the same drifts.
  for (let n = 0, tries = 0; n < fallen.many && tries < 40_000; tries++) {
    const past = Math.min(-0.95 * Math.log(1 - 0.97 * toss()), 3.2) + 0.03, east = toss() < 0.72;
    const [x, z] = east ? [EDGE.x + past, between(Math.max(-9, first) + 0.6 * past, EDGE.z + past)] : [between(-3.5, EDGE.x + past), EDGE.z + past];
    if (toss() > drifts(x, z) ** 2) continue;
    put(x, z, LAWN);
    n++;
  }
  // What lies farther from the room is drawn first.
  places.sort((a, b) => b.off - a.off);
  const net = { position: [] as number[], normal: [] as number[], tint: [] as number[], uv: [] as number[], index: [] as number[] }, flat: typeof net = { position: [], normal: [], tint: [], uv: [], index: [] };
  for (const { x, z, on, off } of places) {
    // Far out on the lawn a coarser net will do.
    const [along_, across] = off > 4 ? [5, 3] : [7, 5], grass = on === LAWN;
    const cell = leaves.from + Math.floor(toss() * (leaves.to - leaves.from)), kind = SHEET.kinds.findLast(([begins]) => cell >= begins) ?? SHEET.kinds[0];
    const wide = kind[1] * (0.36 + 0.76 * toss() ** 1.3), deep = (wide * SHEET.high) / SHEET.wide, turn = between(0, Math.PI * 2), [c, s] = [Math.cos(turn), Math.sin(turn)];
    // Dry leaves curl: mostly their sides up, some like a roof; along the stem a little; and most are a little twisted. Some lie on their faces.
    let bow = (toss() < 0.72 ? 1 : -1) * between(0.12, 0.62) / wide, along = between(-0.25, 0.4) / wide, twist = between(-0.45, 0.45) / wide;
    const mirrored = toss() < 0.45 ? -1 : 1, [u0, v0] = [(cell % SHEET.across) * SHEET.wide, Math.floor(cell / SHEET.across) * SHEET.high];
    const [bright, pale] = [between(0.65, 1.15), between(0, 0.8)];
    // On stone it lies flat; grass holds it at a slant, half sunk in.
    const [lean, tip] = grass ? [between(-0.6, 0.6), between(-0.35, 0.35)] : [0, 0];
    // How high it stands: from its middle or the lowest place of its rim to the highest. What curls more than that is laid flatter.
    const rise = (u: number, v: number) => 4 * (0.5 * bow * v * v * 2.2 + 0.5 * along * u * u + twist * u * v * 0.5);
    const round = Array.from({ length: 16 }, (_, n) => [SHEET.long * wide * Math.cos((n * Math.PI) / 8), SHEET.sides[cell] * deep * Math.sin((n * Math.PI) / 8)] as const), rim = round.map(([u, v]) => rise(u, v));
    const held = Math.min(1, HIGHEST / (Math.max(0, ...rim) - Math.min(0, ...rim)));
    [bow, along, twist] = [bow * held, along * held, twist * held];
    // It lies on the lowest place of its own rim as the net draws it, flat between the net's corners; on that of its cell a leaf with its sides down would float a finger's
    // breadth over its shade. Outside the rim its picture is empty, and may go through the stone.
    const heights = Array.from({ length: along_ * across }, (_, n) => [((n % along_) / (along_ - 1) - 0.5) * wide, (Math.floor(n / along_) / (across - 1) - 0.5) * deep]).map(([u, v]) => rise(u, v) + u * tip + v * lean);
    const lowest = Math.min(...[[0, 0], ...round].map(([u, v]) => between_(heights, along_, (u / wide + 0.5) * (along_ - 1), (v / deep + 0.5) * (across - 1)))), foot = on + (grass ? between(-0.014, 0.012) : 0.0015);
    const start = net.position.length / 3;
    for (let j = 0; j < across; j++) for (let i = 0; i < along_; i++) {
      const [u, v] = [(i / (along_ - 1) - 0.5) * wide, (j / (across - 1) - 0.5) * deep];
      const [du, dv] = [4 * (along * u + twist * v * 0.5) + tip, 4 * (bow * v * 2.2 + twist * u * 0.5) + lean], [pu, pv] = [u * (1 - (du * du) / 6), v * (1 - (dv * dv) / 6)];
      net.position.push(x + pu * c - pv * s, foot + heights[j * along_ + i] - lowest, z + pu * s + pv * c);
      const long_ = Math.hypot(du, 1, dv);
      net.normal.push((-du * c + dv * s) / long_, 1 / long_, (-du * s - dv * c) / long_);
      net.tint.push(bright, pale, on);
      net.uv.push(u0 + (i / (along_ - 1)) * SHEET.wide, v0 + (mirrored < 0 ? 1 - j / (across - 1) : j / (across - 1)) * SHEET.high);
    }
    for (let j = 0; j < across - 1; j++) for (let i = 0; i < along_ - 1; i++) for (const by of [0, along_, 1, 1, along_, along_ + 1]) net.index.push(start + j * along_ + i + by);
    // The ground's share: a quad a quarter larger than the leaf's cell; in the sun it lies where the light does not reach.
    const lifted = Math.min(0.006 + 0.09 * wide * Math.abs(bow * wide), 0.02), [sx, sz] = sun ? [(-way[0] / way[1]) * lifted, (-way[2] / way[1]) * lifted] : [0, 0], under = flat.position.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const [u, v] = [a * 0.625 * wide, b * 0.625 * deep];
      flat.position.push(x + sx + u * c - v * s, on + 0.0006, z + sz + u * s + v * c);
      flat.normal.push(0, 1, 0);
      flat.tint.push(grass ? 0.36 : sun ? 0.8 : 0.78, 0, 0);
      flat.uv.push(u0 + (a > 0 ? 1 : 0) * SHEET.wide, v0 + ((b > 0 ? 1 : 0) === (mirrored < 0 ? 0 : 1) ? 1 : 0) * SHEET.high);
    }
    flat.index.push(...[0, 2, 1, 1, 2, 3].map((by) => under + by));
  }
  return { net, flat, many: places.length };
}
const geometryOf = (part: ReturnType<typeof scatter>["net"]) => {
  const geometry = new THREE.BufferGeometry();
  for (const [name, size] of [["position", 3], ["normal", 3], ["tint", 3], ["uv", 2]] as const) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(part[name]), size));
  geometry.setIndex(part.index);
  return geometry;
};

/**
 * The terrace, to be drawn after the garden and in the same scene. `picture` reads one of its pictures, `keep` holds what has to be let go of, `base` is the garden's own folder, `garden` are the
 * uniforms the garden's own pictures lie in. Its measure is the room's: it belongs to the house, and is not moved with the garden.
 */
export async function createTerrace(day: Outdoors, base: string, garden: Record<string, THREE.IUniform>, keep: <T extends { dispose(): void }>(thing: T) => T, picture: (file: string, again?: boolean, light?: boolean, side?: number) => Promise<THREE.Texture>): Promise<{ things: THREE.Mesh[]; near: ((side?: number) => Promise<THREE.Mesh>) | null; above: () => Promise<THREE.Mesh> }> {
  const from = (file: string) => new URL(`../terrace/${file}`, base).href;
  const [slabs, high, leaves, shades, grass, lawn] = await Promise.all([picture(from("slabs.webp"), true), picture(from("slabs-h.webp"), true, false), picture(from("leaves.webp")), picture(from("shades.webp"), false, false), picture(from("grass.webp")), day.lawn ? picture(from(day.lawn), true) : null]);
  // How high the slabs are is one number and a leaf's shade two: the graphics card need not hold four.
  [high.format, shades.format] = [THREE.RedFormat, THREE.RGFormat];
  const lit = (light: Triple) => new THREE.Vector3(...light.map((v, k) => (v * day.out) / PANE[k]));
  const uniforms: Record<string, THREE.IUniform> = {
    ...garden,
    uSlabs: { value: slabs }, uHigh: { value: high }, uLeaves: { value: leaves }, uShades: { value: shades }, uGrass: { value: grass }, uLawn: { value: lawn }, uAbove: { value: false }, uSwept_: { value: !day.sun },
    uSky: { value: lit(day.sky) }, uSunny: { value: lit(day.sun ?? [0, 0, 0]) }, uEaves: { value: day.sun ? 0 : EAVES }, uDamp: { value: day.damp }, uWet: { value: day.wet }, uStone: { value: new THREE.Vector3(...day.stone) }, uBench: { value: new THREE.Vector3(...day.bench) }, uTint: { value: new THREE.Vector3(...day.leaves.tint) }, uFallen: { value: new THREE.Vector3(...day.fallen.tint) },
  };
  const { net, flat } = scatter(day);
  // Two flats that meet at the corner: from x to x and from z to z.
  const flat_ = (y: number, ...flats: [number, number, number, number][]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(flats.flatMap(([x0, x1, z0, z1]) => [x0, y, z0, x1, y, z0, x0, y, z1, x1, y, z1])), 3));
    geometry.setIndex([0, 2, 1, 1, 2, 3, 4, 6, 5, 5, 6, 7]);
    return geometry;
  };
  const ground = flat_(TOP, [GLASS.x, EDGE.x, startOf(day), EDGE.z], [END, GLASS.x, GLASS.z, EDGE.z]);
  const block = new THREE.BufferGeometry(), [low, up] = [BENCH.low, BENCH.high];
  block.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => [k & 1 ? up[0] : low[0], k & 2 ? up[1] : low[1], k & 4 ? up[2] : low[2]])), 3));
  block.setIndex([2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5, 0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6]);
  const over = { blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
  const made = (order: number, geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(keep(geometry), material);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = order;
    return mesh;
  };
  const drawnBy = (vertexShader: string, fragmentShader: string, how: THREE.ShaderMaterialParameters, own: Record<string, THREE.IUniform> = {}) =>
    keep(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: { ...uniforms, ...own }, side: THREE.DoubleSide, transparent: true, ...how }));
  // After the photograph, and before what stands near in it.
  const lawns = (wide: number, first: number, own?: Record<string, THREE.IUniform>, shader = LAWNS) =>
    made(0.5, flat_(LAWN, [EDGE.x - 0.03, EDGE.x + wide, first, EDGE.z + wide], [-6, EDGE.x - 0.03, EDGE.z - 0.03, EDGE.z + wide]), drawnBy(vertex(0.985), shader, { ...over, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false }, own));
  const things = ([
    [3, ground, vertex(0.91), SLABS, { blending: THREE.NoBlending }],
    [4, block, vertex(0.91), BENCHES, { blending: THREE.NoBlending }],
    [5, geometryOf(flat), LEAF_VERTEX, SHADES, { ...over, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, depthWrite: false }],
    [6, tufts(day), GRASS_VERTEX, GRASS, { ...over, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }],
    [7, geometryOf(net), LEAF_VERTEX, LEAVES, { ...over, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false }],
  ] as const).map(([order, geometry, vertexShader, fragmentShader, how]) => made(order, geometry, drawnBy(vertexShader, fragmentShader, how)));
  return {
    things: lawn ? [lawns(30, -32), ...things] : things,
    /** A lawn whose picture is asked for once the room has opened (`day.ground`). */
    near: day.ground ? async (side) => lawns(REACH, -12, { uGround: { value: await picture(new URL(day.ground!, base).href, true, true, side) } }, groundOf(SHEET)) : null,
    /** The same lawn as far as a mirror ceiling shows it, for the eye behind that mirror alone. A garden whose own first metres need no such picture reads it now. */
    above: async () => lawns(28, -32, { uAbove: { value: true }, uLawn: { value: lawn ?? (await picture(from("lawn.webp"), true)) } }),
  };
}
