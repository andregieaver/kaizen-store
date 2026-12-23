// The sun's patch (D1080). What the roof lets by of the sun is drawn once for each room, before the room itself: the well's edges, the bars, and what
// lies on the glass (`sky.ts`). First as sharp as it is, then as the sun's own breadth and the haze round it blur it on the way down. The floor, the
// walls and all that stands in the room look it up there: one look, whatever there is on the roof, and no edge in it is sharper than one in a room.

import { CHANCE, ON_GLASS, SKY_SIDE } from "./sky";
import { f } from "./words";

/** The picture is so many dots wide and high: in one corner the sky's small picture, and beside that each opening from above, one next to the other. */
export const PATCH = { side: 256, each: 96 } as const;
/** So far round an opening it goes, in metres. What little strays further is let go softly, or its end would be a line on the floor. */
const MARGIN = 0.5;
/** The sharp one, of both openings, has so many dots each way. */
export const LETS_SIDE = 512;
/**
 * How far the sun's light spreads on its way, for each metre of it. Its disc by itself would be 0.0047: but the air over a town is never clear, and what is nearest
 * to the disc is as bright as it. Then the haze, in which a share of the light goes further astray.
 */
const SPREAD = { disc: 0.0115, haze: 0.032 } as const;
/** That share, at the floor: in clear air, and with as much of the sun gone (0 to 1) as a thin cloud before it takes. */
export const hazy = (gone: number) => 0.34 + 0.9 * gone;

const from = PATCH.side - 2 * PATCH.each;
if (from < SKY_SIDE) throw new Error("The sky's small picture and the two openings do not lie side by side");

/** For the room's own programs. uSkyLow: that picture. uHazy: how much of the light comes by way of the haze (`hazy`). */
export const ROOF_LETS = /* glsl */ `
uniform float uHazy;
// How much of the sun the roof lets in to a place, whatever else stands in the room. far: how long the sun's way is from the glass to there. Near the glass its edges are twice as sharp as on
// the floor, and what is thrown back by a mirror has come further than that. Up in the well itself a ray has to tell.
float roofLets(vec3 p, float far, float wide) {
  vec2 q = p.xz + uSunWay.xz * far;
  int i = abs(q.y - uRoof[1].y) < uRoof[1].w + ${f(MARGIN)} ? 1 : 0;
  vec2 at = (q - uRoof[i].xy) / (uRoof[i].zw + ${f(MARGIN)});
  if (max(abs(at.x), abs(at.y)) > 0.98) return 0.0;
  if (p.y > uHigh.y - 0.0005) return 1.0;
  vec3 lets = textureLod(uSkyLow, vec2(${f((from + PATCH.each / 2) / PATCH.side)} + ${f(PATCH.each / PATCH.side)} * (float(i) + 0.5 * at.x), 0.5 + 0.5 * at.y), 0.0).rgb;
  float soft = (far + ${f(0.5 / SPREAD.disc)} * wide) * uSunWay.y / uHigh.x;
  return mix(mix(lets.g, lets.r, clamp(2.0 * soft - 1.0, 0.0, 1.0)), lets.b, min(uHazy * soft, 1.0));
}
`;

/** What goes by the glass, sharp: both openings beside one another. */
export const LETS_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 outColor;
uniform vec4 uRoof[2], uRim, uBars;
uniform vec2 uPanes;
vec3 vHalf;
${CHANCE}${ON_GLASS}
float between(float v, vec2 at) { return smoothstep(-0.006, 0.006, v - at.x) * (1.0 - smoothstep(-0.006, 0.006, v - at.y)); }
void main() {
  int i = vUv.x < 0.5 ? 0 : 1;
  vHalf = vec3(uRoof[i].zw, i == 0 ? uPanes.x : uPanes.y);
  vec2 at = (vec2(fract(2.0 * vUv.x), vUv.y) * 2.0 - 1.0) * (vHalf.xy + ${f(MARGIN)});
  float lets = between(at.x, vec2(uRim.x - vHalf.x, vHalf.x - uRim.y)) * between(at.y, vec2(uRim.z - vHalf.y, vHalf.y - uRim.w)) * (1.0 - between(at.x, uBars.xy));
  // The bar across that is nearest.
  float bar = floor((at.y + vHalf.y - 0.5 * (uBars.z + uBars.w)) / vHalf.z + 0.5);
  if (bar > 0.5 && bar < 2.0 * vHalf.y / vHalf.z - 0.5) lets *= 1.0 - between(at.y + vHalf.y - bar * vHalf.z, uBars.zw);
  if (lets > 0.0) {
    vec2 dirt = dirtAt(at, 0.006), bars = toBars(at);
    // Each pane is as clean as it is, and the glass bends a little more light to where it is sealed along its edges.
    lets *= (1.0 - 1.4 * dirt.x) * (1.0 - dirt.y) * (1.0 - 0.9 * leafAt(at, 0.006)) * (1.0 + 0.12 * exp(-pow((min(bars.x, bars.y) - 0.075) / 0.02, 2.0)));
  }
  outColor = vec4(max(lets, 0.0));
}`;

/** And as it comes down: red at the floor, green half way there, blue what the haze makes of it. The sky's small picture (uDisc) goes into its corner. */
export const PATCH_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uDisc, uLets;
uniform vec4 uRoof[2];
uniform vec2 uHigh;
uniform vec3 uSunWay;
float letsAt(int i, vec2 at, float blurred) {
  at = 0.5 + 0.5 * clamp(at / (uRoof[i].zw + ${f(MARGIN)}), -0.97, 0.97);
  return textureLod(uLets, vec2(0.5 * (float(i) + at.x), at.y), blurred).r;
}
void main() {
  vec2 dot_ = vUv * ${f(PATCH.side)};
  if (dot_.x < ${f(from)}) {
    outColor = max(dot_.x, dot_.y) < ${f(SKY_SIDE)} ? texelFetch(uDisc, ivec2(dot_), 0) : vec4(0.0);
    return;
  }
  dot_.x = (dot_.x - ${f(from)}) / ${f(PATCH.each)};
  int i = int(dot_.x);
  vec2 at = (vec2(fract(dot_.x), vUv.y) * 2.0 - 1.0) * (uRoof[i].zw + ${f(MARGIN)});
  vec3 a = normalize(cross(uSunWay, vec3(0.0, 1.0, 0.0))), b = cross(a, uSunWay), sum = vec3(0.0);
  for (int k = 0; k < 64; k++) {
    float share = (float(k) + 0.5) / 64.0, round_ = 2.39996 * float(k);
    vec3 way = cos(round_) * a + sin(round_) * b, d = uSunWay + way * ${f(SPREAD.disc)} * sqrt(share), e = uSunWay + way * ${f(SPREAD.haze)} * sqrt(-2.0 * log(1.0 - 0.97 * share));
    // How far aside of the sun's middle each comes through the glass, for the floor under it.
    vec2 near = (d.xz / d.y - uSunWay.xz / uSunWay.y) * uHigh.x, wide = (e.xz / e.y - uSunWay.xz / uSunWay.y) * uHigh.x;
    sum += vec3(letsAt(i, at + near, 0.8), letsAt(i, at + 0.5 * near, 0.3), letsAt(i, at + wide, 3.0));
  }
  vec2 end = smoothstep(vec2(0.0), vec2(0.2), uRoof[i].zw + ${f(MARGIN)} - abs(at));
  outColor = vec4(sum / 64.0 * end.x * end.y, 1.0);
}`;
