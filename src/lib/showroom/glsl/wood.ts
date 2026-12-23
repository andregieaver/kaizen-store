// Oak and lacquer: frames, the passage's slats and panels, the benches (D1080). Part of `photo-shaders.ts`.

import { ENDS } from "../solid";
import { f } from "./words";

export const WOOD = /* glsl */ `
void frameFace(inout Face s, int stuff, vec2 at, float wide, bool near) {
  // Oak bars seen in a mirror; those looked at are told where each bar's grain runs (main).
  if (!near && uTone[stuff].r > 0.99) s.tone *= textureLod(uOak, at.xy / 1.1, max(log2(max(wide / 1.1 * 1024.0, 1e-4)), 2.0)).rgb;
}
void slatFace(inout Face s, vec2 at, float wide, bool near) {
  vec3 a = near ? texture(uOak, at.yx / 1.4).rgb : textureLod(uOak, at.yx / 1.4, max(log2(max(wide / 1.4 * 1024.0, 1e-4)), 0.0)).rgb;
  s.tone *= a;
  s.rough *= mix(0.8, 1.25, 1.0 - a.r);
}
void seatFace(inout Face s, vec2 at, float wide, bool near) {
  // A board glued up of staves, each from a place of its own in the scan and a little lighter or darker than the next.
  bool end = at.x > ${f(ENDS / 2)};
  float over = end ? at.x - ${f(ENDS)} : at.y, stave = floor(over / 0.07), one = speck(vec3(stave, 3.0, 7.0)), two = speck(vec3(stave, 5.0, 1.0));
  float seam = min(over - stave * 0.07, (stave + 1.0) * 0.07 - over);
  vec3 a;
  if (end) {
    // Cut across: the years' rings, round a middle well under the board or over it, and nothing of the grain.
    vec2 c = vec2(over - (stave + 0.2 + 0.6 * one) * 0.07, at.y + (two > 0.5 ? 0.07 : -0.25) + 0.05 * one);
    float ring = length(c) * (330.0 + 120.0 * two) + 0.6 * noise(vec3(at * 60.0, stave)), sharp = 1.0 - smoothstep(0.0006, 0.002, wide);
    a = vec3(0.30, 0.195, 0.108) * (1.0 + sharp * (0.35 * (fract(ring) - 0.5) + 0.25 * (noise(vec3(at * 1500.0, 2.0)) - 0.5)));
  } else {
    vec2 q = vec2(at.y + 0.31 * floor(one * 7.0), at.x + 1.3 * two) / 1.4;
    a = near ? textureGrad(uOak, q, dFdx(at.yx) / 1.4, dFdy(at.yx) / 1.4).rgb : textureLod(uOak, q, max(log2(max(wide / 1.4 * 1024.0, 1e-4)), 0.0)).rgb;
  }
  s.tone *= a * (0.9 + 0.2 * one) * (1.0 - 0.45 * (1.0 - smoothstep(0.0, max(0.0005, wide), seam)) * min(1.0, 0.0005 / max(wide, 0.0005)));
  s.rough *= mix(0.8, 1.25, 1.0 - a.r);
}
void lacquerFace(inout Face s, vec3 p, vec3 n, bool near) {
  if (near) {
    // Sprayed lacquer has the faintest wave.
    float e = 0.1;
    vec3 c = p * 3.0;
    float h = noise(c);
    vec3 g = vec3(noise(c + vec3(e, 0, 0)) - h, noise(c + vec3(0, e, 0)) - h, noise(c + vec3(0, 0, e)) - h) / e;
    s.n = normalize(n - 0.0011 * (g - n * dot(g, n)));
  }
}
`;
