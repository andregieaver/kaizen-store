// How a painted wall leans, dot for dot (D1080): drawn once on the graphics card as the look starts, rather than fetched.

/**
 * Two reliefs in one picture that goes on where it ends, each told as which way it leans. In the first two colours what a roller leaves, small
 * round bumps a few millimetres wide (`paint.ts` lays the picture so that they are). In the other two a wall put on by hand: the soft
 * swells and the low, curved ridges a trowel leaves.
 */
export const PLASTER_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 outColor;
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
uint told(ivec2 p, int every, uint seed) { p = ((p % every) + every) % every; return pcg(uint(p.x) + pcg(uint(p.y) + pcg(seed))); }
float speck(ivec2 p, int every, uint seed) { return float(told(p, every, seed)) / 4294967296.0; }
float hill(vec2 at, int every, uint seed) {
  vec2 p = at * float(every), i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  ivec2 c = ivec2(i);
  return mix(mix(speck(c, every, seed), speck(c + ivec2(1, 0), every, seed), f.x), mix(speck(c + ivec2(0, 1), every, seed), speck(c + ivec2(1, 1), every, seed), f.x), f.y);
}
// Each layer is turned its own way, by whole steps so that it still goes on where it ends: none of them shows its rows and columns.
float rolled(vec2 at) {
  float bumps = 0.6 * hill(mat2(2, 1, -1, 2) * at, 85, 1u) + 0.4 * hill(mat2(1, 3, -3, 1) * at + 0.37, 104, 2u);
  return 1.15 * smoothstep(0.25, 0.85, bumps) + 1.1 * hill(mat2(1, 1, -1, 1) * at, 43, 3u);
}
// What the trowel left: low ridges where its edge lifted off, thin and curved, that come and go, over swells as broad as a hand and an arm.
float ridges(vec2 at, int every, uint seed) {
  vec2 bent = at + 0.5 / float(every) * vec2(hill(at, every, seed + 1u), hill(at, every, seed + 2u));
  float line = 1.0 - abs(2.0 * hill(bent, every, seed) - 1.0);
  line *= line * line;
  return line * line * smoothstep(0.42, 0.75, hill(at + 0.13, every + 2, seed + 3u));
}
float troweled(vec2 at) {
  return 0.20 * hill(mat2(1, 2, -2, 1) * at, 3, 4u) + 0.085 * hill(mat2(1, 1, -1, 1) * at + 0.21, 9, 5u) + 0.03 * hill(mat2(2, 1, -1, 2) * at, 17, 6u)
    + 0.022 * ridges(mat2(1, 1, -1, 1) * at, 5, 11u) + 0.015 * ridges(mat2(1, 2, -2, 1) * at + 0.4, 6, 21u);
}
void main() {
  float e = 1.0 / 1024.0, h = rolled(vUv), t = troweled(vUv);
  // The broad one is so much smoother that the step from dot to dot, as the graphics card tells it, is enough.
  outColor = 0.5 + vec4(1.1 * vec2(rolled(vUv + vec2(e, 0.0)) - h, rolled(vUv + vec2(0.0, e)) - h), 90.0 * vec2(dFdx(t), dFdy(t)));
}`;
