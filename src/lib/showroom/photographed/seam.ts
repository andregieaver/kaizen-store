// The seam between the terrace and a photographed lawn (D1080). A picture of grass ends where it is cut, in a line as if drawn with
// a ruler. So along the edge stands grass that is no picture: tufts out of a scan of a lawn (Poly Haven, grass_medium_01, CC0; `services/light/outside/grass.py`),
// each in the colour that the photographed lawn has just behind it. They hang over the stone here and leave it bare there, thin out over the lawn's first two metres, and give
// way to the wind a little.

import * as THREE from "three";

import { dice, DRIFTS, EDGE, FALLEN, GARDEN, HEAD, LAWN, type Outdoors, startOf, TOP } from "./outdoors";

/**
 * The lawn, from the terrace to where the photograph is as fine as the screen or has a carpet of leaves. The photograph has them from afar and slantwise, too coarse for whoever stands at the glass and looks down. So here lies what the same camera saw at its own foot, from straight
 * above: four metres that go on without a seam (`services/light/outside/foot.py`), in the light the photograph has at that place, and with as many leaves. It gives way to the photograph leaf by leaf.
 * A mirror ceiling shows the lawn from some five metres up, where all of the photograph's lawn is drawn out fourfold: for the eye behind that mirror this goes on over all of it (`uAbove`), in the court too.
 */
export const LAWNS = /* glsl */ `${HEAD}
${GARDEN}
${FALLEN}
${DRIFTS}
uniform sampler2D uLawn;
uniform vec3 cameraPosition;
uniform bool uAbove, uSwept_;         // seen from above, by the mirror ceiling; and whether the wind has swept this garden
const mat2 TURN = mat2(-0.737, 0.676, -0.676, -0.737);
// Leaves are yellow to brown, and grass never is.
float leafy(vec3 c) { return smoothstep(0.96, 1.12, c.r / max(c.g, 0.001)); }
void main() {
  // How much of its picture a dot takes is asked for before anything is left out: after that, and inside a branch, some graphics cards answer with nonsense.
  vec2 p = vPlace.xz, q = p / 4.0, right = dFdx(q), down = dFdy(q);
  float past = max(p.x - ${EDGE.x.toFixed(3)}, p.y - ${EDGE.z.toFixed(3)}), off = from_glass(p);
  vec3 to = vec3(p.x, ${LAWN.toFixed(3)}, p.y) - uStand.xyz;
  vec2 ways = degrees(vec2(atan(to.z, to.x), atan(to.y, length(to.xz))));
  float far = length(to.xz), near = uAbove ? 1.0 : smoothstep(24.0, 6.0, far);
  vec3 there = garden(ways, mix(2.4, 5.0, near));
  // From above, the photograph's own spots would be four times as long as they are wide: they are read finer along the look, and spread as far across it, until they are round.
  if (uAbove) {
    // A mirror draws it with a single look while one walks: read as fine as a dot, small leaves would glitter there.
    right *= 1.5;
    down *= 1.5;
    there *= 0.0;
    for (int k = -2; k < 3; k++) there += 0.2 * garden(ways + vec2(0.07 * far * float(k), 0.0), 4.5);
  }
  there *= open_(off) / bare_(off);
  // How many leaves lie here goes by the photograph, but not to a hand's breadth: a carpet of them that ends there in a line toward the camera would end here as if cut with a knife.
  vec2 stray = vec2(even(p * 1.3 + 31.0), even(p * 1.3 + vec2(7.0, 43.0))) + 0.5 * vec2(even(p * 4.1 + 3.0), even(p * 4.1 + vec2(23.0, 5.0))) - 0.75;
  // Where it ends: sooner where the photograph has a carpet of leaves, for those stand up from the ground, and these are flat.
  if (uAbove) stray *= min(3.0 / far, 1.0);
  // (In the sun dry grass is redder than wet grass is, and no leaf.)
  float share = strewn(garden(ways + stray * mix(0.3, 1.0, near) * vec2(8.0, 2.0), mix(3.0, 5.5, near)) * vec3(uSunny.g > 0.0 ? 0.84 : 1.0, 1.0, 1.0)), left = min(28.0 + 2.2 * (even(p * 0.6 + 21.0) - 0.5) - past, 3.0 * smoothstep(1.35, 1.9, max(there.r, there.g) / max(there.b, 1e-3)));
  // For the eye behind a mirror ceiling another lies there, and this one is its first metres alone.
  if (!uAbove && cameraPosition.y > 3.0) left = min(left, 3.4 - past);
  // Farther off a carpet of leaves stays the photograph's own: they stand in heaps there, which no flat picture has.
  if (!uAbove) left = min(left, 3.0 * max(smoothstep(11.0, 6.0, far), smoothstep(0.55, 0.32, strewn(garden(ways, mix(3.0, 5.5, near))) + 0.3 * (even(p * 1.7 + 5.0) - 0.5) + 0.2 * (even(p * 5.3) - 0.5))));
  if (uAbove) {
    // It goes on until a leaf is as small as a dot, and only where the photograph has a lawn: paving, gravel and what the trees leave dark stay what they are.
    left = min(24.0 + 8.0 * (even(p * 0.3 + 21.0) - 0.5) - past, 3.0 * smoothstep(1.35, 1.9, max(there.r, there.g) / max(there.b, 1e-3)));
    if (uSunny.g > 0.0) left = min(left, 8.0 * past);
  }
  if (left < 0.2) discard;
  // Some of it the wind has swept, and beside that they lie the thicker.
  float bare = uSwept_ ? (uAbove ? 0.6 * smoothstep(0.75, 0.45, share) : 1.0) * swept(p) : 0.0, heap = smoothstep(0.6, 1.0, drifts(p.x, p.y)) * float(uSwept_);
  share = mix(share, min(share + 0.3, 0.8), heap) * (1.0 - bare);
  // Laid twice, the second time turned round and moved on, in patches of some two metres: nobody shall find a leaf again.
  vec3 c = mix(textureGrad(uLawn, q, right, down).rgb, textureGrad(uLawn, vec2(q.y, -q.x) + vec2(0.37, 0.61), vec2(right.y, -right.x), vec2(down.y, -down.x)).rgb, smoothstep(0.47, 0.53, 0.65 * even(p * 0.55 + 3.0) + 0.35 * even(p * 2.1 + 9.0)));
  // A sixth of it is leaves. Where the photograph has more, those of other places in the same picture lie on it, each with its shade on what is under it; a layer covers an eighth of what is still bare.
  if (bare > 0.01) {
    // There each dot of a leaf is given to the greenest place beside it.
    vec3 best = c;
    float good = -9.0;
    for (int k = 0; k < 6; k++) {
      vec3 beside = k == 0 ? c : textureGrad(uLawn, q + (0.012 + 0.007 * float(k)) * vec2(cos(2.4 * float(k)), sin(2.4 * float(k))), right, down).rgb;
      float is = min(beside.g / max(beside.r, 1e-3), 1.5) - 0.6 * max(0.8 - beside.g / BLADES.g, 0.0);
      if (is > good) { good = is; best = beside; }
    }
    c = mix(c, best, bare);
    there = mix(there, there * BLADES / mix(BLADES, FALLEN, strewn(there)), bare);
  }
  float leaf = leafy(c), want = log(max(1.0 - share, 0.2) / 0.83) / log(0.88) * smoothstep(0.0, 1.6, left);
  // Where they lie thick there are more of them underneath, in the dark, and no grass.
  float thick = smoothstep(0.4, 0.8, share);
  c = mix(c, FALLEN * (0.15 + 0.3 * dot(c, SEEN) / dot(BLADES, SEEN)), thick * (1.0 - leaf));
  for (int k = 0; k < 5; k++) {
    // Turned and moved on each time, and every other one a little larger.
    mat2 turned = TURN * (k % 2 == 0 ? 0.8 : 1.25);
    q = turned * q + vec2(0.31, 0.77);
    right = turned * right;
    down = turned * down;
    float on = smoothstep(-0.08, 0.08, want - float(k) - even(p * 1.9 + 17.0 * float(k)));
    if (on == 0.0) continue;
    vec3 more = textureGrad(uLawn, q, right, down).rgb;
    float it = on * leafy(more);
    // What lies undermost in a carpet is darkest, which only from above is seen between the others.
    if (uAbove) more *= 0.6 + 0.16 * float(k);
    c = mix(c * (1.0 - 0.5 * on * leafy(textureGrad(uLawn, q, 5.7 * right, 5.7 * down).rgb)), more, it);
    leaf = max(leaf, it);
  }
  // The grass gives way first, and the leaves on it a metre farther out.
  float a = smoothstep(0.0, 0.3, left / 2.0 - 0.6 + 0.5 * leaf);
  if (a < 0.01) discard;
  // From aslant grass is paler, and less dark between its blades, than from above.
  vec3 mean = mix(BLADES, FALLEN, max(share, 0.17 * (1.0 - bare))) * (1.0 - 0.24 * thick);
  float bright = dot(there, SEEN) * 1.1, light = dot(c, SEEN) / dot(mean, SEEN);
  c = pow(c / mean, vec3(uAbove ? 1.0 : 0.82)) * mix(mean * bright / dot(mean, SEEN), there * 1.1, uAbove ? 0.95 : 0.8);
  // (A lawn in the sun gives back more of the sky's blue than a wet one does, and a leaf does not: lit as that lawn is, it would be pink.)
  if (uAbove && uSunny.g > 0.0) c *= mix(vec3(1.07, 1.0, 1.1), vec3(0.8, 0.8, 0.45), leaf);
  // At the kerb it has gone in places, and the earth is bare.
  float earth = 0.012 + 0.10 * pow(even(p * 3.7 + 2.0), 2.5) + 0.03 * (even(p * 23.0) - 0.5);
  c = mix(bright * vec3(0.62, 0.45, 0.3) * (0.55 + 0.6 * even(p * 70.0) * even(p * 29.0 + 5.0)) * (0.7 + 0.3 * light), c, smoothstep(-0.012, 0.012, past - earth));
  // The terrace's step keeps some of the sky from it.
  c *= 1.0 - 0.45 * exp(-max(past, 0.0) / 0.11);
  outColor = vec4(pressed(c) * a, a);
}`;
export const GRASS_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv, root, own;
uniform mat4 projectionMatrix, viewMatrix;
uniform vec4 uWind;                  // which way it blows, how hard, and its clock
out vec3 vPlace;
out vec2 vAt, vRoot, vOwn;
void main() {
  vAt = uv;
  vRoot = root;
  vOwn = own;
  float t = uWind.w, gust = 0.6 + 0.4 * sin(t * 0.9 + root.x * 0.8 - root.y * 0.5), shake = sin(t * 5.3 + root.x * 17.0 + root.y * 11.0);
  vPlace = position + own.y * own.y * uWind.z * gust * (0.011 * vec3(uWind.x, 0.0, uWind.y) + 0.003 * shake * vec3(-uWind.y, 0.0, uWind.x));
  gl_Position = projectionMatrix * vec4((viewMatrix * vec4(vPlace, 1.0)).xyz * 0.905, 1.0);
}`;
export const GRASS = /* glsl */ `${HEAD}
${GARDEN}
${FALLEN}
in vec2 vAt, vRoot, vOwn;
uniform sampler2D uGrass;
void main() {
  vec4 t = texture(uGrass, vAt);
  float a = smoothstep(0.12, 0.6, t.a);
  if (a < 0.1) discard;
  // The lawn's colour where it stands, evened out over a hand's breadth and without that of its leaves, and what the house leaves of its light there.
  vec3 to = vec3(vRoot.x, ${LAWN.toFixed(3)}, vRoot.y) - uStand.xyz;
  float off = from_glass(vRoot);
  vec3 lawn = garden(degrees(vec2(atan(to.z, to.x), atan(to.y, length(to.xz)))), 4.0) * open_(off) / bare_(off);
  // (Of the lawn in the sun what is red over green is dry grass.)
  if (uSunny.g == 0.0) lawn *= BLADES / mix(BLADES, FALLEN, strewn(lawn));
  // Dark down between the blades, and their tips have the sky.
  vec3 c = lawn * (t.rgb / 0.45) * vOwn.x * mix(0.6, 1.4, vOwn.y);
  outColor = vec4(pressed(c) * a, a);
}`;

/** The tufts' sheet, and how wide each is for its height. */
const SHEET = { across: 3, down: 2, many: 5, wide: 256 / 160 };

/** Where they stand, as one net, what is farther from the room first. `own`: how light a tuft is, and how far up it a corner is. */
export function tufts(day: Pick<Outdoors, "long">, seed = 11): THREE.BufferGeometry {
  const toss = dice(seed), between = (a: number, b: number) => a + (b - a) * toss(), first = startOf(day);
  const all: { x: number; z: number; foot: number; high: number; lean: number; out: readonly [number, number]; past: number }[] = [];
  const wave = (v: number) => 0.5 + 0.25 * Math.sin(v * 2.3 + 1.1) + 0.25 * Math.sin(v * 5.9 + 0.4);
  // The two edges: a place on each, and which way the stone lies from it.
  const edges = [
    { long: EDGE.z - first, at: (along: number, past: number) => [EDGE.x + past, first + along] as const, out: [-1, 0] as const },
    { long: EDGE.x + 5, at: (along: number, past: number) => [-5 + along, EDGE.z + past] as const, out: [0, -1] as const },
  ];
  for (const { long, at, out } of edges) {
    for (let n = 0; n < long * 44; n++) {
      const along = between(0, long), thick = wave(along * 1.7);
      // Thick here and thin there, with gaps of a hand. Most of it has crept over the kerb and lies on the stone, the rest stands.
      if (toss() > 1.5 * thick - 0.2) continue;
      const lies = toss() < 0.6, past = lies ? between(0.002, 0.03) : between(0.008, 0.06), [x, z] = at(along, past);
      const foot = lies ? TOP - 0.012 : LAWN, high = lies ? between(0.05, 0.13) * (0.6 + 0.7 * thick) : between(0.09, 0.15) * (0.8 + 0.35 * thick);
      // The tips of what lies are some millimetres over the stone.
      all.push({ x, z, past, out, foot, high, lean: lies ? Math.min(between(1.0, 1.42), Math.acos(Math.min((TOP + 0.005 - foot) / high, 1))) : between(0.05, 0.75) });
    }
    for (let n = 0; n < long * 24; n++) {
      const past = 0.06 + Math.min(-0.55 * Math.log(1 - 0.98 * toss()), 2), [x, z] = at(between(0, long), past);
      all.push({ x, z, past, out, foot: LAWN, high: between(0.05, 0.09), lean: between(-0.3, 0.4) });
    }
  }
  all.sort((a, b) => b.past - a.past);
  const net = { position: [] as number[], uv: [] as number[], root: [] as number[], own: [] as number[], index: [] as number[] };
  for (const { x, z, foot, high, lean, out } of all) {
    // What lies down does so toward the stone, more or less; what stands may face any way.
    const turn = lean > 0.9 ? Math.atan2(out[0], -out[1]) + between(-0.6, 0.6) : between(0, Math.PI), [c, s] = [Math.cos(turn), Math.sin(turn)], half = (high * SHEET.wide) / 2, cell = Math.floor(toss() * SHEET.many), flip = toss() < 0.5, light = between(0.85, 1.25), start = net.position.length / 3;
    for (const up of [0, 1]) for (const side of [-1, 1]) {
      net.position.push(x + side * half * c + out[0] * up * high * Math.sin(lean), foot + up * high * Math.cos(lean), z + side * half * s + out[1] * up * high * Math.sin(lean));
      net.uv.push(((cell % SHEET.across) + (side > 0 !== flip ? 0.99 : 0.01)) / SHEET.across, (Math.floor(cell / SHEET.across) + (up ? 0.01 : 0.985)) / SHEET.down);
      net.root.push(x - out[0] * 0.12, z - out[1] * 0.12);
      net.own.push(light, up);
    }
    net.index.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, size] of [["position", 3], ["uv", 2], ["root", 2], ["own", 2]] as const) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(net[name]), size));
  geometry.setIndex(net.index);
  return geometry;
}
