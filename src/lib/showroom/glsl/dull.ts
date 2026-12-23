// What a dull floor mirrors while the visitor walks (D1080). At rest its rays scatter and two hundred pictures add up to a soft mirror; on
// the move there is time for one straight ray. So that ray is followed for one dot in four, into a small picture of its own that also holds
// how far off what it met lies, and every dot of that picture then gathers from those around it just what its scattered rays would have
// found: far things blurred, and drawn out towards the visitor, what stands on the floor sharp where it touches it. Nothing in it is left to
// chance, so nothing in it boils as the picture moves. Part of `photo-shaders.ts`; `photo.ts` runs it.

import { LAID } from "../photo-look";
import { f, id } from "./words";

/**
 * From a place in the picture (x and y from -1 to 1, and 1) to the way it is looked at in the room, row by row: out of the numbers of a camera's
 * projection (`e`) and of where it stands (`m`), column by column as three.js has them. A picture taken a little aside, or a part of one, counts.
 */
export function waysFrom(e: ArrayLike<number>, m: ArrayLike<number>): number[] {
  const [x, y] = [1 / e[0], 1 / e[5]];
  return [0, 1, 2].flatMap((row) => [m[row] * x, m[4 + row] * y, (m[row] * e[8]) * x + (m[4 + row] * e[9]) * y - m[8 + row]]);
}

/** A floor as rough as this, or rougher, is a dull mirror; a mirror floor (glsl/mirror.ts) never is. */
export const DULL_FROM = 0.05;
/** How many places each dot gathers from. */
const TAPS = 16;
/** On the move a strip's mirror picture is asked for at so many places, and so many get a ray each, half of them lamps and half strips: in the small picture, and in the large. */
const PLACES = 3;
const LOOKED_FOR = [4, 2] as const;

/**
 * For the main shader, which draws both: the small picture of what dull mirrors show (`DULL`), and the picture itself, which reads it. Which
 * stuffs are mirrored that way (a floor that is no clear mirror), how much of the light around it such a surface sends on, and the reading.
 */
export const DULL = /* glsl */ `
#ifdef DULL
const bool APART = true;             // this is the small picture: only what a dull mirror's straight ray meets, and how far off
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outFar;
layout(location = 2) out vec4 outGleam;
const int LOOKED_FOR = ${LOOKED_FOR[0]};
vec3 dullSeen(vec3 around) { return around; }
#else
const bool APART = false;
const int LOOKED_FOR = ${LOOKED_FOR[1]};
out vec4 outColor;
uniform sampler2D uDull;             // what the dull mirrors in the picture show, already as blurred as they are, and where there is one
uniform vec2 uDullDot;               // one dot of this picture, as a share of that one
vec3 dullSeen(vec3 around) { vec4 there = texture(uDull, gl_FragCoord.xy * uDullDot); return there.a > 0.02 ? there.rgb / there.a : around; }
#endif
bool dullFloor(int stuff) { return stuff == ${id("floor")} && uLaid != ${LAID.indexOf("mirror")} && uTone[stuff].a >= ${f(DULL_FROM)}; }
// How much a surface as rough as this sends on of an even light all around it, seen from so far aside: all the rays of a picture at rest
// together, as facet() deals them out (measured with a hundred thousand of them, and written down as the simplest curve that keeps to it).
float sends(float f0, float rough, float c) {
  float a = rough * rough, lost = pow(a / (0.06 + c * (0.4 + 0.2 * c)), 1.45);
  return f0 * (1.0 - 1.2 * a * a) + (1.0 - f0) * pow(1.0 - c, 5.0) / (1.0 + lost);
}
// The lamps and strips in a dull surface as gleam() has them at rest, but with nothing left to chance: those that count most are each looked
// for by a ray of their own, and the rest taken to be hidden as often as they are: the lamps by the lamps' word, the strips by the strips'.
vec3 gleams(vec3 p, vec3 v, vec3 n, float rough, float f0) {
  const int EACH = LOOKED_FOR / 2;
  vec4 best[LOOKED_FOR];
  for (int k = 0; k < LOOKED_FOR; k++) best[k] = vec4(0.0);
  vec3 back = reflect(-v, n), d, lit;
  vec2 sum = vec2(0.0), looked = vec2(0.0), got = vec2(0.0);
  for (int i = 0; i < uMany.x + uMany.y; i++) {
    int kind = i < uMany.x ? 0 : 1, places = kind == 0 ? 1 : ${PLACES};
    for (int j = 0; j < places; j++) {
      float much = asked(i, p, v, n, back, rough, f0, vec2(0.0, (float(j) + 0.5) / float(places)), false, d, lit) / float(places);
      if (!(much > 0.0)) continue;
      sum[kind] += much;
      int from = kind * EACH, k = from + EACH - 1;
      if (much <= best[k].w) continue;
      for (; k > from && much > best[k - 1].w; k--) best[k] = best[k - 1];
      best[k] = vec4(d, much);
    }
  }
  float all = sum.x + sum.y;
  if (all < 0.0004 * uUsual) return vec3(0.0);
  for (int k = 0; k < LOOKED_FOR; k++) {
    int kind = k / EACH;
    if (best[k].w <= 0.02 * all || uThrift && k > kind * EACH) continue;
    looked[kind] += best[k].w;
    float off = length(best[k].xyz);
    Met met;
    if (!meets(p + n * 0.0006, best[k].xyz / off, off - 0.03, true, met)) got[kind] += best[k].w;
  }
  vec2 seen = got * sum / max(looked, vec2(1e-6));
  return seen.x * uLensLit / max(uLensLit.g, 1e-6) + seen.y * uStripLit / max(uStripLit.g, 1e-6);
}`;

/**
 * The gathering. `uSeen`: what each dot's ray met, and 1 where there is a dull mirror; `uFar`: how far off that is, how rough it is there, and
 * how far off the dot itself is; `uGleam`: the lamps in it, which are reckoned as blurred as they are and need no gathering.
 */
export const GATHER_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSeen, uFar, uGleam;
uniform mat4 uSees;                  // from the room to the picture
uniform mat3 uWays;                  // from a place in the picture to the way it is looked at
uniform vec3 uEye;
vec2 placed(vec3 p) { vec4 q = uSees * vec4(p, 1.0); return 0.5 + 0.5 * q.xy / q.w; }
void main() {
  // Beside a mirror's edge a dot goes by the mirror next to it: the large picture reads between the two.
  float beside = 0.0;
  vec4 own = textureLod(uFar, vUv, 0.0);
  while (beside < 4.0 && own.a < 0.05) own = textureLod(uFar, vUv, ++beside);
  if (own.a < 0.05) { outColor = vec4(0.0); return; }
  // How far off what it shows is: its own ray's word, and that of those around it, for a thin thing's image is seen past on both sides.
  vec4 about = textureLod(uFar, vUv, 2.5);
  float far = mix(own.x / own.a, about.x / max(about.a, 1e-3), about.a > 0.05 ? 0.4 : 0.0), rough = own.y / own.a, off = own.z / own.a;
  vec3 d = normalize(uWays * vec3(vUv * 2.0 - 1.0, 1.0)), n = vec3(0.0, 1.0, 0.0);
  float c = clamp(-dot(d, n), 0.03, 1.0), whole = off + far;
  // Its rays leave the straight way twice as far as the little mirrors lean: all of that up and down, and aside the less the flatter it is seen.
  vec3 up = normalize(n - d * dot(n, d)), side = normalize(cross(d, n)), at = uEye + d * whole;
  float wide = 2.0 * rough * rough * far / whole, step_ = 0.01 * whole;
  vec2 here = placed(at), size = vec2(textureSize(uSeen, 0));
  vec2 along = (placed(at + up * step_) - here) / 0.01 * wide, across = (placed(at + side * step_) - here) / 0.01 * wide * c;
  float dots = sqrt(length(along * size) * length(across * size) * 0.92 * 3.14159 / ${TAPS}.0);
  vec4 sum = vec4(0.0);
  for (int i = 0; i < ${TAPS}; i++) {
    float u = (float(i) + 0.5) / ${TAPS}.0 * 0.92, r2 = u / (1.0 - u), r = sqrt(r2), turn = 2.39996 * float(i) + 0.6;
    vec2 q = vUv + r * (cos(turn) * along + sin(turn) * across);
    float level = log2(max(dots * (1.0 + r2), 1.0));
    vec4 seen = textureLod(uSeen, q, level);
    if (seen.a < 0.02) continue;
    // What lies nearer to the mirror than this dot's own ray went is met by rays that lean further: it counts for less, and spreads less.
    vec4 there = textureLod(uFar, q, level);
    float met = max(there.x / max(there.a, 1e-4), 0.001), lean = (off + met) / met * far / whole, l2 = lean * lean, share = (1.0 + r2) / (1.0 + l2 * r2);
    sum += seen * min(l2 * share * share, 3.0);
  }
  vec4 lamps = textureLod(uGleam, vUv, beside);
  outColor = sum.a > 0.0 ? vec4(sum.rgb / sum.a + lamps.rgb / max(lamps.a, 0.01), 1.0) : vec4(0.0);
}`;
