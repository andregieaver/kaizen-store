// The sun's patch (D1080). What the roof lets by of the sun is drawn once for each room, before the room itself: the well's edges, the bars, and what
// lies on the glass (`sky.ts`). First as sharp as it is, then as the sun's own breadth blurs it on the way down, and as the haze does where a thin
// cloud is before the sun. The floor, the walls and all that stands in the room look it up there: one look, whatever there is on the roof.

import { CHANCE, ON_GLASS, SHARED, SKY_SIDE } from "./sky";
import { f } from "./words";

/** The picture's dots: the two openings from above beside one another, each half as wide as the picture is, and over them, in a corner, the sky's own small picture. */
export const PATCH = { wide: SHARED[0], long: SHARED[1] - SKY_SIDE, high: SHARED[1] } as const;
/** So far round an opening it goes, in metres. What little strays further is let go softly, or its end would be a line on the floor. */
const MARGIN = 0.5;
/** The sharp one, of both openings, has so many dots each way. */
export const LETS_SIDE = 512;
/** How far the sun's light spreads on its way, for each metre of it: by its disc, half as large again as in the clearest air, and in the haze of a thin cloud. */
export const SUN_DISC = 0.007;
const HAZE = 0.032;
/**
 * A house next door, taller than this one, keeps the sun off half of the second room's opening: the shade of its corner goes through the middle of it along the sun's own way, and so leaves just so
 * much of it lit whatever the room's size. With all of it lit the next room had the same slanting patch as the first, and was taken for a copy of it. A house with one room has no such neighbour.
 */
export const NEXT_LETS = 0.5;
/** at: a place on the glass, from the opening's middle. That corner is some thirteen metres off, and so its shade's edge as soft as a hand is wide. */
const NEXT_DOOR = /* glsl */ `float nextDoor(vec2 at) { return smoothstep(-0.04, 0.04, uSunWay.x * at.y - uSunWay.z * at.x); }`;
/** Through the roof's two panes, that bend it a little each their own way, its edge is so much softer than its disc alone would make it. */
const BENT = 1.6;

/**
 * For the room's own programs. uSkyLow: that picture. uHazy: how much of the light that reaches the floor comes by way of the haze: little while the sun is out. Its patch has an edge
 * then, soft by the breadth of a hand and no more: a glowing one was taken for a game's by all who were asked, and one as sharp as a stencil by most. uPasses: by how much the cloud's
 * rim, broader than a room, makes one side of the patch brighter than the other, and how far it has gone on.
 */
export const ROOF_LETS = /* glsl */ `
uniform float uHazy;
uniform vec2 uPasses;
// A ray up to it ends under the ceiling's rail and its lamps. None of the sun that comes by the opening meets them; the haze that is seen from beside the patch would, for its ray
// goes to the sun's middle, and the rail was drawn into that soft light as a dark line.
const float BELOW = 0.4;
// How wide the sun is where a ray looks for it: all else in the room throws softer shadows, too, while the sky is hazy.
float sunWide() { return ${f(SUN_DISC)} + ${f(2.5 * SUN_DISC)} * uHazy; }
${NEXT_DOOR}
// Where only a part of it is seen its light is a little warmer.
vec3 sunny(float much) { return pow(vec3(much), vec3(0.93, 1.0, 1.12)); }
// How much of the sun the roof lets in to a place, whatever else stands in the room. far: how long the sun's way is from the glass to there. Near the glass its edges are twice as sharp as on
// the floor, and what is thrown back by a mirror has come further than that. Up in the well itself a ray has to tell.
float roofLets(vec3 p, float far, float wide) {
  vec2 at = p.xz + uSunWay.xz * far;
  int i = abs(at.y - uRoof[1].y) < uRoof[1].w + ${f(MARGIN)} ? 1 : 0;
  at -= uRoof[i].xy;
  if (p.y > uHigh.y - 0.0005) return i > 0 ? nextDoor(at) : 1.0;
  // All round its rim the picture is black: so is everything further out.
  vec3 lets = textureLod(uSkyLow, vec2(0.25 + 0.5 * float(i), ${f((0.5 * PATCH.long) / PATCH.high)}) + vec2(0.25, ${f((0.5 * PATCH.long) / PATCH.high)}) * clamp(at / (uRoof[i].zw + ${f(MARGIN)}), -0.99, 0.99), 0.0).rgb;
  float soft = min(1.0 - p.y / uHigh.x + 12.0 * wide, 1.0);
  return mix(mix(lets.g, lets.r, soft), lets.b, uHazy * soft) * (1.0 + uPasses.x * sin(at.x - 0.6 * at.y + uPasses.y));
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
uniform vec3 uGlazed, uSunWay;
vec4 vHalf;
${CHANCE}${ON_GLASS}
${NEXT_DOOR}
float between(float v, vec2 at) { return smoothstep(-0.006, 0.006, v - at.x) * (1.0 - smoothstep(-0.006, 0.006, v - at.y)); }
void main() {
  int i = vUv.x < 0.5 ? 0 : 1;
  vHalf = vec4(uRoof[i].zw, i == 0 ? uPanes.x : uPanes.y, i);
  lots();
  vec2 at = (vec2(fract(2.0 * vUv.x), vUv.y) * 2.0 - 1.0) * (vHalf.xy + ${f(MARGIN)});
  float lets = between(at.x, vec2(uRim.x - vHalf.x, vHalf.x - uRim.y)) * between(at.y, vec2(uRim.z - vHalf.y, vHalf.y - uRim.w)) * (1.0 - between(at.x, uBars.xy));
  // The bar across that is nearest.
  float bar = floor((at.y + vHalf.y - 0.5 * (uBars.z + uBars.w)) / vHalf.z + 0.5);
  if (bar > 0.5 && bar < 2.0 * vHalf.y / vHalf.z - 0.5) lets *= 1.0 - between(at.y + vHalf.y - bar * vHalf.z, uBars.zw);
  if (i > 0) lets *= nextDoor(at);
  if (lets > 0.0) {
    // Each pane is as clean as it is.
    vec2 dirt = dirtAt(at, 0.013);
    lets *= (1.0 - 2.0 * dirt.x) * (1.0 - dirt.y) * (1.0 - 0.9 * leafAt(at, 0.013)) * (0.9 + 0.3 * noise(vec3(at * 1.7, lot + 31.0)));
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
uniform float uHaze;
float letsAt(int i, vec2 at, float blurred) {
  at = 0.5 + 0.5 * clamp(at / (uRoof[i].zw + ${f(MARGIN)}), -0.97, 0.97);
  return textureLod(uLets, vec2(0.5 * (float(i) + at.x), at.y), blurred).r;
}
void main() {
  vec2 dot_ = vUv * vec2(${f(PATCH.wide)}, ${f(PATCH.high)});
  outColor = vec4(0.0);
  if (dot_.y > ${f(PATCH.long)}) {
    if (dot_.x >= ${f(SKY_SIDE)}) return;
    // In stops. The haze leaves the blue between its clouds half of its colour.
    vec3 sky = exp2(texelFetch(uDisc, ivec2(dot_.x, dot_.y - ${f(PATCH.long)}), 0).rgb);
    outColor.rgb = log2(mix(sky, vec3(0.98, 1.0, 1.02) * dot(sky, vec3(0.2126, 0.7152, 0.0722)), uHaze));
    return;
  }
  dot_ /= vec2(${f(PATCH.wide / 2)}, ${f(PATCH.long)});
  int i = int(dot_.x);
  vec2 size = uRoof[i].zw + ${f(MARGIN)}, at = (vec2(fract(dot_.x), dot_.y) * 2.0 - 1.0) * size;
  vec3 a = normalize(cross(uSunWay, vec3(0.0, 1.0, 0.0))), b = cross(a, uSunWay), sum = vec3(0.0);
  for (int k = 0; k < 64; k++) {
    float share = (float(k) + 0.5) / 64.0, round_ = 2.39996 * float(k);
    vec3 way = cos(round_) * a + sin(round_) * b, d = uSunWay + way * ${f(BENT * SUN_DISC)} * sqrt(share), e = uSunWay + way * ${f(HAZE)} * sqrt(-2.0 * log(1.0 - 0.97 * share));
    // How far aside of the sun's middle each comes through the glass, for the floor under it.
    vec2 near = (d.xz / d.y - uSunWay.xz / uSunWay.y) * uHigh.x, wide = (e.xz / e.y - uSunWay.xz / uSunWay.y) * uHigh.x;
    sum += vec3(letsAt(i, at + near, 0.3), letsAt(i, at + 0.5 * near, 0.0), letsAt(i, at + wide, 3.0));
  }
  vec2 end = smoothstep(vec2(0.0), vec2(0.2), size - abs(at));
  outColor = vec4(sum / 64.0 * end.x * end.y, 1.0);
}`;
