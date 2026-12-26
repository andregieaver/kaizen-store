// The sun's patch (D1080). What the roof lets by of the sun is drawn once for each room, before the room itself: the well's edges, the bars, and what
// lies on the glass (`sky.ts`). First as sharp as it is, then as the sun's own breadth blurs it on the way down, and as the haze does where a thin
// cloud is before the sun. The floor, the walls and all that stands in the room look it up there: one look, whatever there is on the roof.
// Into the second room comes no sun: a house next door, taller than this one, keeps it off that roof. With the slanting patch of the first room it was taken for a copy of it, and
// with half of one for a stage, since who stands there sees no window to account for it. So behind the sunlit room lies a cooler one. Whatever else tells of the roof's sun knows it, too:
// `shaded` and `burnt` in straight.ts, `sunAlong` in paint.ts, and `roofSun` in shaders.ts for the ordinary look while it waits for this one.
// A room that never gets this look has its sun in both, as it always had.

import { CHANCE, ON_GLASS, SHARED, SKY_SIDE } from "./sky";
import { f } from "./words";

/** The picture's dots: the first room's opening from above, as wide as the picture is, and over it, in a corner, the sky's own small picture. */
export const PATCH = { wide: SHARED[0], long: SHARED[1] - SKY_SIDE, high: SHARED[1] } as const;
/** So far round an opening it goes, in metres. What little strays further is let go softly, or its end would be a line on the floor. */
const MARGIN = 0.5;
/** The sharp one has so many dots along the opening, and half as many across. */
export const LETS_SIDE = 512;
/** How far the sun's light spreads on its way, for each metre of it: by its disc, half as large again as in the clearest air, and in the haze of a thin cloud. */
export const SUN_DISC = 0.007;
const HAZE = 0.032;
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
// Where only a part of it is seen its light is a little warmer.
vec3 sunny(float much) { return pow(vec3(much), vec3(0.93, 1.0, 1.12)); }
// How much of the sun the roof lets in to a place, whatever else stands in the room. far: how long the sun's way is from the glass to there. Near the glass its edges are twice as sharp as on
// the floor, and what is thrown back by a mirror has come further than that. Up in the well itself a ray has to tell.
float roofLets(vec3 p, float far, float wide) {
  vec2 at = p.xz + uSunWay.xz * far;
  // The sun is kept off the second room's roof.
  if (abs(at.y - uRoof[1].y) < uRoof[1].w + ${f(MARGIN)}) return 0.0;
  if (p.y > uHigh.y - 0.0005) return 1.0;
  at -= uRoof[0].xy;
  // All round its rim the picture is black: so is everything further out.
  vec3 lets = textureLod(uSkyLow, vec2(0.5, ${f((0.5 * PATCH.long) / PATCH.high)}) * (1.0 + clamp(at / (uRoof[0].zw + ${f(MARGIN)}), -0.99, 0.99)), 0.0).rgb;
  float soft = min(1.0 - p.y / uHigh.x + 12.0 * wide, 1.0);
  return mix(mix(lets.g, lets.r, soft), lets.b, uHazy * soft) * (1.0 + uPasses.x * sin(at.x - 0.6 * at.y + uPasses.y));
}
`;

/** What goes by the glass, sharp. */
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
float between(float v, vec2 at) { return smoothstep(-0.006, 0.006, v - at.x) * (1.0 - smoothstep(-0.006, 0.006, v - at.y)); }
void main() {
  vHalf = vec4(uRoof[0].zw, uPanes.x, 0.0);
  lots();
  vec2 at = (vUv * 2.0 - 1.0) * (vHalf.xy + ${f(MARGIN)});
  float lets = between(at.x, vec2(uRim.x - vHalf.x, vHalf.x - uRim.y)) * between(at.y, vec2(uRim.z - vHalf.y, vHalf.y - uRim.w)) * (1.0 - between(at.x, uBars.xy));
  // The bar across that is nearest.
  float bar = floor((at.y + vHalf.y - 0.5 * (uBars.z + uBars.w)) / vHalf.z + 0.5);
  if (bar > 0.5 && bar < 2.0 * vHalf.y / vHalf.z - 0.5) lets *= 1.0 - between(at.y + vHalf.y - bar * vHalf.z, uBars.zw);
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
float letsAt(vec2 at, float blurred) { return textureLod(uLets, 0.5 + 0.5 * clamp(at / (uRoof[0].zw + ${f(MARGIN)}), -0.97, 0.97), blurred).r; }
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
  vec2 size = uRoof[0].zw + ${f(MARGIN)}, at = (dot_ / vec2(${f(PATCH.wide)}, ${f(PATCH.long)}) * 2.0 - 1.0) * size;
  vec3 a = normalize(cross(uSunWay, vec3(0.0, 1.0, 0.0))), b = cross(a, uSunWay), sum = vec3(0.0);
  for (int k = 0; k < 64; k++) {
    float share = (float(k) + 0.5) / 64.0, round_ = 2.39996 * float(k);
    vec3 way = cos(round_) * a + sin(round_) * b, d = uSunWay + way * ${f(BENT * SUN_DISC)} * sqrt(share), e = uSunWay + way * ${f(HAZE)} * sqrt(-2.0 * log(1.0 - 0.97 * share));
    // How far aside of the sun's middle each comes through the glass, for the floor under it.
    vec2 near = (d.xz / d.y - uSunWay.xz / uSunWay.y) * uHigh.x, wide = (e.xz / e.y - uSunWay.xz / uSunWay.y) * uHigh.x;
    sum += vec3(letsAt(at + near, 0.3), letsAt(at + 0.5 * near, 0.0), letsAt(at + wide, 3.0));
  }
  vec2 end = smoothstep(vec2(0.0), vec2(0.2), size - abs(at));
  outColor = vec4(sum / 64.0 * end.x * end.y, 1.0);
}`;
