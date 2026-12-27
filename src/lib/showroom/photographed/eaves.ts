// The edge of the flat roof outside, over a window with a photographed garden (D1080). From inside one looks up against its underside, painted panels that are
// lit by nothing but the ground below, against the folded sheet that water drips from, and against the round of the gutter that hangs before it, dark before the sky. It moves
// against the trees as one walks and ends the picture at its top, as the terrace does at its foot: so the photograph begins where the house leaves off, and not at the glass.

import * as THREE from "three";

import type { Triple } from "../options";
import type { Outdoors } from "./outdoors";

/** The glass, the frame's outer face before it, and how the posts stand. */
const GLASS = { x: 3.25, z: 4.39 };
const FACE = 0.055;
const PANE = 1.755;
/** How high the underside lies, and the sheet folded down over its edge: how far down, and how thick with the board behind it. */
const HIGH = 3.665;
const LIP = 0.03;
const THICK = 0.012;
/** The gutter, half of a pipe: how wide it is from its middle, how high that lies, how far before the sheet, and how far apart its straps are. */
const ROUND = 0.0625, MIDDLE = 3.652, GAP = 0.012, STRAPS = 1.17;
/** In how many flat pieces it is bent. What faces the house and the sky above is all that is never seen. */
const BENT = 14;
/** How far it runs on past the room at either side: farther than one sees from anywhere inside. */
const PAST = 24;
/** The pane's own factor, which the garden's pictures are kept without (`pane.ts`). */
const KEPT: Triple = [3.2, 2.98, 2.54];
/** What the ground under it gives back: half slabs and half a lawn with leaves on it. */
const GROUND: Triple = [0.125, 0.118, 0.08];

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
uniform float uUp;
uniform mat4 projectionMatrix, viewMatrix;
out vec3 vPlace;
void main() {
  vPlace = position;
  // Nearer for the depth alone, as the terrace is.
  gl_Position = projectionMatrix * vec4((viewMatrix * vec4(position.x, position.y + uUp, position.z, 1.0)).xyz * 0.9, 1.0);
}`;
const FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vPlace;
out vec4 outColor;
uniform vec3 uBelow;                 // what comes up from the ground out there where no house stands over it
uniform vec3 uSky;
uniform float uDeep, uUp;
uniform vec3 cameraPosition;
float chance(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float even(vec2 p) {
  vec2 i = floor(p), v = p - i;
  v *= v * (3.0 - 2.0 * v);
  return mix(mix(chance(i), chance(i + vec2(1.0, 0.0)), v.x), mix(chance(i + vec2(0.0, 1.0)), chance(i + 1.0), v.x), v.y);
}
// How much of a dot a line of this half breadth takes.
float line(float off, float half_) { float w = max(fwidth(off), 1e-5); return clamp((half_ - abs(off)) / w + 0.5, 0.0, 1.0) * min(1.0, 2.0 * half_ / w); }
void main() {
  vec2 d = vPlace.xz - vec2(${GLASS.x.toFixed(3)}, ${GLASS.z.toFixed(3)});
  float off = max(d.x, d.y), along = d.x > d.y ? vPlace.z + 4.3875 : ${GLASS.x.toFixed(3)} - vPlace.x;
  // The farther out, the more of the open lawn it sees.
  vec3 light = uBelow * (0.46 + 0.54 * off / sqrt(off * off + 5.0));
  vec3 c;
  if (off > uDeep + 0.001) {
    // The gutter is of zinc that has gone dull. Below it has the lawn's light, further round the wood's and the sky's; and where one looks along it, it mirrors what stands behind it, so its round
    // ends in a paler line and not in a cut. Straps hold it, water has run down it from its joints, and what the last rain left dries on it in rims.
    vec2 o = vec2(off - uDeep - ${(GAP + ROUND).toFixed(4)}, vPlace.y - ${MIDDLE.toFixed(4)}) / ${ROUND.toFixed(4)};
    o /= max(length(o), 1e-4);
    vec3 way = d.x > d.y ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0), n = way * o.x + vec3(0.0, o.y, 0.0), v = normalize(vPlace + vec3(0.0, uUp, 0.0) - cameraPosition);
    float round_ = atan(o.x, -o.y), strap = mod(along + 0.31, ${STRAPS.toFixed(3)}) - ${(STRAPS / 2).toFixed(4)}, held = line(strap, 0.0125);
    float dull = 0.6 * even(vec2(along * 3.0, round_ * 1.7)) + 0.4 * even(vec2(along * 19.0, round_ * 6.0)), run = even(vec2(along * 26.0, 7.0)) * even(vec2(along * 5.0, 2.0));
    c = vec3(0.30, 0.31, 0.32) * (0.72 + 0.5 * dull) * (1.0 - 0.45 * smoothstep(0.3, 0.6, run) * smoothstep(-0.4, 0.5, round_)) * (1.0 - 0.75 * max(line(abs(strap) - 0.0135, 0.0011), 0.0)) * mix(1.0, 0.8, held);
    c *= uBelow * (0.35 + 0.65 * max(-o.y, 0.0)) + uSky * (0.05 + 0.34 * max(o.x, 0.0)) * (0.5 + 0.5 * o.y);
    c += uSky * 0.22 * (0.04 + 0.96 * pow(1.0 - clamp(-dot(n, v), 0.0, 1.0), 4.0)) * smoothstep(-0.6, 0.4, o.x) * (0.75 + 0.5 * dull);
    outColor = vec4(c / (1.0 + max(c.r, max(c.g, c.b))), 0.0);
    return;
  }
  if (vPlace.y > ${(HIGH - 0.002).toFixed(4)}) {
    // Panels between the posts, not quite of one tone. Water has crept in from the edge, and the slot that lets air into the roof runs along it.
    float cell = floor(along / ${PANE} + 0.001), beside = along - (floor(along / ${PANE} + 0.5)) * ${PANE};
    float stain = smoothstep(0.30, 0.0, uDeep - off - 0.16 * even(vec2(along * 2.3, 4.0))) * even(vec2(along * 9.0, off * 3.0));
    c = vec3(0.62, 0.63, 0.61) * (0.95 + 0.1 * chance(vec2(cell, 3.0))) * (0.94 + 0.1 * even(vec2(along, off) * 1.6)) * (1.0 - 0.22 * stain);
    c *= 1.0 - 0.88 * line(beside, 0.004);
    c *= 1.0 - 0.92 * line(uDeep - off - 0.13, 0.009);
    light *= 1.0 - 0.35 * exp(-(off - ${FACE}) / 0.06);
  } else {
    // The folded sheet: in the shade of the roof behind it, and at its foot, where it is turned over, a hair of light.
    c = vec3(0.05, 0.051, 0.053) * (0.8 + 0.4 * even(vec2(along * 3.0, vPlace.y * 60.0))) + vec3(0.12) * smoothstep(${(HIGH - LIP + 0.005).toFixed(4)}, ${(HIGH - LIP).toFixed(4)}, vPlace.y);
  }
  c *= light;
  outColor = vec4(c / (1.0 + max(c.r, max(c.g, c.b))), 0.0);
}`;

/** Its corners, four to a sheet, and how they make triangles: the underside before each glass, the folded sheet's inner face and its foot. */
export function sheets(deep: number): { corners: number[]; ends: number[] } {
  const [x0, z0, x1, z1] = [GLASS.x + FACE, GLASS.z + FACE, GLASS.x + deep, GLASS.z + deep], [north, west] = [-GLASS.z - PAST, -PAST], low = HIGH - LIP;
  const flat = (a: number, b: number, y: number, c: number, d: number) => [a, y, c, b, y, c, a, y, d, b, y, d];
  const all = [
    flat(x0, x1, HIGH, north, z1),
    flat(west, x0, HIGH, z0, z1),
    [x1 - THICK, low, north, x1 - THICK, HIGH, north, x1 - THICK, low, z1 - THICK, x1 - THICK, HIGH, z1 - THICK],
    [west, low, z1 - THICK, west, HIGH, z1 - THICK, x1 - THICK, low, z1 - THICK, x1 - THICK, HIGH, z1 - THICK],
    flat(x1 - THICK, x1, low, north, z1),
    flat(west, x1 - THICK, low, z1 - THICK, z1),
  ];
  return { corners: all.flat(), ends: all.flatMap((_, k) => [0, 2, 1, 1, 2, 3].map((by) => 4 * k + by)) };
}

/** The gutter's corners and triangles: along the window wall to the house's corner, there mitred, and on along the other wall. */
export function gutter(deep: number): { corners: number[]; ends: number[] } {
  const [north, west] = [-GLASS.z - PAST, -PAST];
  const corners = Array.from({ length: BENT + 1 }, (_, k) => {
    const turn = (Math.PI * k) / BENT, out = deep + GAP + ROUND * (1 - Math.cos(turn)), y = MIDDLE - ROUND * Math.sin(turn);
    return [GLASS.x + out, y, north, GLASS.x + out, y, GLASS.z + out, west, y, GLASS.z + out];
  }).flat();
  const ends = Array.from({ length: BENT }, (_, k) => [0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5].map((by) => 3 * k + by)).flat();
  return { corners, ends };
}

/** The roof's edge, `deep` metres out from the glass, to be drawn in the garden's scene with its uniform for how high the room is (`uUp`). Under a sun it would keep the sun off the glass: only a white sky's garden has it. */
export function createEaves(day: Outdoors, deep: number, room: { uUp: THREE.IUniform<number> }, keep: <T extends { dispose(): void }>(thing: T) => T): THREE.Mesh[] {
  if (deep <= 0) return [];
  const flat = sheets(deep), round = gutter(deep), geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([...flat.corners, ...round.corners]), 3));
  geometry.setIndex([...flat.ends, ...round.ends.map((k) => k + flat.corners.length / 3)]);
  const lit = (share: (k: number) => number) => ({ value: new THREE.Vector3(...day.sky.map((v, k) => (v * share(k) * day.out) / KEPT[k])) });
  const uniforms = { uUp: room.uUp, uDeep: { value: deep }, uBelow: lit((k) => GROUND[k]), uSky: lit(() => 1) };
  const mesh = new THREE.Mesh(keep(geometry), keep(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, side: THREE.DoubleSide, transparent: true, blending: THREE.NoBlending })));
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 6;
  return [mesh];
}
