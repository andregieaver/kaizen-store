// The sun's patch (D1080). What the roof lets by of the sun is drawn once for each room, before the room itself: the well's edges, the bars, and what
// lies on the glass (`sky.ts`). First as sharp as it is, then as the sun's own breadth blurs it on the way down, and as the haze does where a thin
// cloud is before the sun. The floor, the walls and all that stands in the room look it up there: one look, whatever there is on the roof.

import { CHANCE, ON_GLASS, SKY_SIDE } from "./sky";
import { f } from "./words";

/** The picture's dots: the two openings from above beside one another, each half as wide as the picture is, and over them, in a corner, the sky's own small picture. */
export const PATCH = { wide: 256, long: 256, high: 256 + SKY_SIDE } as const;
/** So far round an opening it goes, in metres. What little strays further is let go softly, or its end would be a line on the floor. */
const MARGIN = 0.5;
/** The sharp one, of both openings, has so many dots each way. */
export const LETS_SIDE = 512;
/** How far the sun's light spreads on its way, for each metre of it: by its disc, half as large again as in the clearest air, and in the haze of a thin cloud. */
export const SUN_DISC = 0.007;
const HAZE = 0.032;

/**
 * For the room's own programs. uSkyLow: that picture. uHazy: how much of the light that reaches the floor comes by way of the haze: none while the sun is out. Its patch has an edge
 * then, soft by the breadth of a finger or two and no more. A soft and glowing one was taken for a game's by all who were asked.
 */
export const ROOF_LETS = /* glsl */ `
uniform float uHazy;
// How much of the sun the roof lets in to a place, whatever else stands in the room. far: how long the sun's way is from the glass to there. Near the glass its edges are twice as sharp as on
// the floor, and what is thrown back by a mirror has come further than that. Up in the well itself a ray has to tell.
float roofLets(vec3 p, float far, float wide) {
  vec2 q = p.xz + uSunWay.xz * far;
  int i = abs(q.y - uRoof[1].y) < uRoof[1].w + ${f(MARGIN)} ? 1 : 0;
  bool high = p.y > uHigh.y - 0.0005;
  vec2 at = q - uRoof[i].xy, past = abs(at) - uRoof[i].zw;
  if (max(past.x, past.y) > (high ? 0.1 : ${f(0.96 * MARGIN)})) return 0.0;
  if (high) return 1.0;
  at /= uRoof[i].zw + ${f(MARGIN)};
  vec3 lets = textureLod(uSkyLow, vec2(0.5 * float(i) + 0.25 + 0.25 * at.x, (0.5 + 0.5 * at.y) * ${f(PATCH.long / PATCH.high)}), 0.0).rgb;
  float soft = (far + ${f(0.5 / SUN_DISC)} * wide) * uSunWay.y / uHigh.x;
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
    // Each pane is as clean as it is.
    vec2 dirt = dirtAt(at, 0.013);
    lets *= (1.0 - 1.2 * dirt.x) * (1.0 - dirt.y) * (1.0 - 0.9 * leafAt(at, 0.013));
  }
  outColor = vec4(max(lets, 0.0));
}`;

/** And as it comes down: red at the floor, green half way there, blue what the haze makes of it at the floor. The sky's small picture (uDisc) goes into its corner. */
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
  vec2 dot_ = vUv * vec2(${f(PATCH.wide)}, ${f(PATCH.high)});
  if (dot_.y > ${f(PATCH.long)}) {
    outColor = dot_.x < ${f(SKY_SIDE)} ? texelFetch(uDisc, ivec2(dot_.x, dot_.y - ${f(PATCH.long)}), 0) : vec4(0.0);
    return;
  }
  dot_ /= vec2(${f(PATCH.wide / 2)}, ${f(PATCH.long)});
  int i = int(dot_.x);
  vec2 size = uRoof[i].zw + ${f(MARGIN)}, at = (vec2(fract(dot_.x), dot_.y) * 2.0 - 1.0) * size;
  vec3 a = normalize(cross(uSunWay, vec3(0.0, 1.0, 0.0))), b = cross(a, uSunWay), sum = vec3(0.0);
  for (int k = 0; k < 64; k++) {
    float share = (float(k) + 0.5) / 64.0, round_ = 2.39996 * float(k);
    vec3 way = cos(round_) * a + sin(round_) * b, d = uSunWay + way * ${f(SUN_DISC)} * sqrt(share), e = uSunWay + way * ${f(HAZE)} * sqrt(-2.0 * log(1.0 - 0.97 * share));
    // How far aside of the sun's middle each comes through the glass, for the floor under it.
    vec2 near = (d.xz / d.y - uSunWay.xz / uSunWay.y) * uHigh.x, wide = (e.xz / e.y - uSunWay.xz / uSunWay.y) * uHigh.x;
    sum += vec3(letsAt(i, at + near, 0.3), letsAt(i, at + 0.5 * near, 0.0), letsAt(i, at + wide, 3.0));
  }
  vec2 end = smoothstep(vec2(0.0), vec2(0.2), size - abs(at));
  outColor = vec4(sum / 64.0 * end.x * end.y, 1.0);
}`;
