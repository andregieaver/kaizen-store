// What a dull floor mirrors while the visitor walks (D1080). At rest its rays scatter and two hundred pictures add up to a soft mirror; on
// the move there is time for one straight ray. So that ray is followed for one dot in four, into a small picture of its own that also holds
// how far off what it met lies, and every dot of that picture then gathers from those around it just what its scattered rays would have
// found: far things blurred, and drawn out towards the visitor, what stands on the floor sharp where it touches it. Nothing in it is left to
// chance, so nothing in it boils as the picture moves. Part of `photo-shaders.ts`; `photo.ts` runs it.

import { f, id } from "./words";

/**
 * From a place in the picture (x and y from -1 to 1, and 1) to the way it is looked at in the room, row by row: out of the numbers of a camera's
 * projection (`e`) and of where it stands (`m`), column by column as three.js has them. A picture taken a little aside, or a part of one, counts.
 */
export function waysFrom(e: ArrayLike<number>, m: ArrayLike<number>): number[] {
  const [x, y] = [1 / e[0], 1 / e[5]];
  return [0, 1, 2].flatMap((row) => [m[row] * x, m[4 + row] * y, (m[row] * e[8]) * x + (m[4 + row] * e[9]) * y - m[8 + row]]);
}

/** A floor as rough as this, or rougher, is a dull mirror. So is a mirror floor (glsl/mirror.ts), however little it blurs: one straight ray a dot would give all that is seen in it a hard edge. */
export const DULL_FROM = 0.05;
/**
 * At rest each look by way of a mirror floor is a picture of its own, pressed before it is added to the others (film.ts), so that what is bright does not eat what is dark beside it: a
 * window's bars before a garden. So what is gathered for one is pressed too, by so much of its light as the coat throws back.
 */
export const PRESSES = 0.4;
/** How many places each dot gathers from, and which way the first of them lies: from here on they lean up and down as the rays of a picture at rest do. */
const TAPS = 16;
const START = 3.9;
/** On the move so many of what is lit gets a ray each, the last of them a strip: in the small picture, and in the large. */
const LOOKED_FOR = [3, 2] as const;

/**
 * For the main shader, which draws both: the small picture of what dull mirrors show (`DULL`), and the picture itself, which reads it. Which
 * stuffs are mirrored that way (a floor that is no clear mirror), how much of the light around it such a surface sends on, and the reading.
 */
export const DULL = /* glsl */ `
#ifdef DULL
const bool APART = true;             // this is the small picture: only what a dull mirror's straight ray meets, and how far off
// All of it goes into one picture, two numbers in each of its four. Direct3D makes a program for the first picture it draws into, and for one
// with several it does so a second time, with the page standing still, as it is first drawn with. SPREAD_FRAGMENT sets it out again.
out highp uvec4 outPacked;
vec4 outColor;
vec3 outGleam;                       // the lamps in it
vec2 outFar;                         // how far off what the ray met is, and how rough the mirror is
void handOver() { outPacked = uvec4(packHalf2x16(outColor.rg), packHalf2x16(vec2(outColor.b, outGleam.r)), packHalf2x16(outGleam.gb), packHalf2x16(outFar)); }
const int LOOKED_FOR = ${LOOKED_FOR[0]};
vec3 dullSeen(vec3 around) { return around; }
#else
const bool APART = false;
const int LOOKED_FOR = ${LOOKED_FOR[1]};
#ifdef NOTES
vec4 outColor;
#else
out vec4 outColor;
#endif
uniform sampler2D uDull;             // what the dull mirrors in the picture show, already as blurred as they are, and where there is one; at rest as the visitor saw it last
uniform vec2 uDullDot;               // one dot of this picture, as a share of that one
vec3 dullSeen(vec3 around) {
  vec4 there = texture(uDull, AT_DOT * uDullDot);
  if (there.a < 0.02 || uRound) return around;
  there.rgb /= there.a;
  if (SILVERED) there.rgb /= max(1.0 - ${f(PRESSES)} * max(there.r, max(there.g, there.b)), 0.01);
  return mix(around, there.rgb, uMirrored);
}
#endif
bool dullFloor(int stuff) { return stuff == ${id("floor")} && (SILVERED || uTone[stuff].a >= ${f(DULL_FROM)}); }
// How much a surface as rough as this sends on of an even light all around it, seen from so far aside: all the rays of a picture at rest
// together, as facet() deals them out (measured with a hundred thousand of them, and written down as the simplest curve that keeps to it).
float sends(float f0, float rough, float c) {
  float a = rough * rough, lost = pow(a / (0.06 + c * (0.4 + 0.2 * c)), 1.45);
  return f0 / (1.0 + 1.2 * a * a) + (1.0 - f0) * pow(1.0 - c, 5.0) / (1.0 + lost);
}
#if !defined(STILL) && !defined(WORK)
// How much of lit strip i a dull surface sends on along the way that back is mirrored from, all its length at once. Asked for at three places of it, it lay on the floor as a row of beads. What such
// a surface shows is spread about the way straight back (GGX), up and down and aside, the less aside the flatter it is seen; and of that spread the sum along a line comes out whole. No line is finer
// than a dot: wide is how wide one is there. q: the way to where the strip counts most.
float inStrip(int i, vec3 p, vec3 back, vec3 n, float rough, float f0, float wide, out vec3 q) {
  vec4 at = texelFetch(uPieces, ivec2(i, 0), 0);
  vec3 run = texelFetch(uPieces, ivec2(i, 1), 0).xyz, w = p - at.xyz;
  float reach = length(run), c = clamp(dot(back, n), 0.03, 1.0);
  run /= reach;
  float t = nearest(run, reach, w, back);
  q = t * run - w;
  float far = length(q), shines_ = -dot(texelFetch(uPieces, ivec2(i, 2), 0).xyz, q);
  if (shines_ <= 0.0 || !openTo(p, q)) return 0.0;
  mat2x3 axes;
  axes[1] = normalize(cross(n, back + 1e-4));
  axes[0] = cross(back, axes[1]);
  vec2 leans = far * (2.0 * rough * rough * vec2(upright, c) + 0.8 * uDot) + 0.8 * wide + 0.3 * at.w, g = q * axes / leans, along = run * axes / leans;
  // Along it in steps as long as the spread is wide: where the place that counts most lies, and how far from the line the way straight back goes by.
  float so = max(length(along), 1e-4), mid = dot(g, along) / so, k = max(1.0 + dot(g, g) - mid * mid, 1.0);
  vec2 s = mid + so * vec2(-reach - t, reach - t), sum = 0.5 * (s / (k * (k + s * s)) + atan(s / sqrt(k)) / (k * sqrt(k)));
  return at.w * shines_ / far * reckoned(rough, far, true) * sends(f0, rough, c) * (sum.y - sum.x) / (so * PI * leans.x * leans.y);
}
#endif
// The lamps and strips in a dull surface as gleam() has them at rest, but with nothing left to chance: those that count most are each looked
// for by a ray of their own, and the rest taken to be hidden as often as they are: the lamps by the lamps' word, the strips by the strips'.
// No list is kept, and each is asked in one and the same place: Direct3D's compiler takes ten times as long over an array that a loop writes into.
// wide: how wide a dot is there.
vec3 gleams(vec3 p, vec3 v, vec3 n, float rough, float f0, float wide) {
  vec4 lamp = vec4(0.0), strip = vec4(0.0);  // the way to the one that counts most, and how much it does
#ifdef DULL
  vec4 lamp2 = vec4(0.0);
#endif
  vec3 back = reflect(-v, n), d, lit;
  float lamps = 0.0, strips = 0.0;
  for (int i = 0; i < uMany.x; i++) {
    float much = asked(i, p, v, n, back, rough, f0, vec2(0.0), false, d, lit);
    if (!(much > 0.0)) continue;
    vec4 one = vec4(d, much);
    lamps += much;
#ifdef DULL
    if (much > lamp.w) lamp2 = lamp; else if (much > lamp2.w) lamp2 = one;
#endif
    if (much > lamp.w) lamp = one;
  }
#if !defined(STILL) && !defined(WORK)
  // What hangs on a wall sees none of them: they shine up and down.
  for (int i = uMany.x; i < uMany.x + uMany.y; i++) {
    float much = inStrip(i, p, back, n, rough, f0, wide, d) * min(uStripLit[1].g, 60.0);
    strips += much;
    if (much > strip.w) strip = vec4(d, much);
  }
#endif
  float all = lamps + strips;
  if (all < 0.0004 * uUsual) return vec3(0.0);
  vec4 found = vec4(0.0);  // of the lamps looked for how much was asked and how much is seen, and of the strips
  for (int k = 0; k < LOOKED_FOR; k++) {
    bool ofLamps = k < LOOKED_FOR - 1;
    vec4 one = ofLamps ? lamp : strip;
#ifdef DULL
    if (k == 1) one = lamp2;
    if (uThrift && k == 1) continue;
#endif
    if (one.w <= 0.02 * all) continue;
    float off = length(one.xyz);
    Met met;
    vec2 told = vec2(one.w, meets(p + n * 0.0006, one.xyz / off, off - 0.03, true, met) ? 0.0 : one.w);
    if (ofLamps) found.xy += told; else found.zw += told;
  }
  return found.y * lamps / max(found.x, 1e-6) * uLensLit / max(uLensLit.g, 1e-6) + found.w * strips / max(found.z, 1e-6) * uStripLit[1] / max(uStripLit[1].g, 1e-6);
}`;

/** Sets out of that picture what the gathering reads between its dots and from smaller copies. Where there is no dull mirror nothing is rough. */
export const SPREAD_FRAGMENT = /* glsl */ `
precision highp float;
precision highp usampler2D;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec2 outFar;
uniform usampler2D uPacked;
uniform float uPresses;              // how much of its light presses it: nothing but for a mirror floor (PRESSES)
void main() {
  uvec4 all = texelFetch(uPacked, ivec2(gl_FragCoord.xy), 0);
  outFar = unpackHalf2x16(all.w);
  outColor = outFar.y > 0.0 ? vec4(unpackHalf2x16(all.x), unpackHalf2x16(all.y).x, 1.0) : vec4(0.0);
  outColor.rgb /= 1.0 + uPresses * max(outColor.r, max(outColor.g, outColor.b));
}`;

/**
 * The gathering. `uSeen`: what each dot's ray met, and 1 where there is a dull mirror; `uFar`: how far off that is, and how rough it is there;
 * `uPacked`: all of it as it was handed over, for the lamps in it, which are reckoned as blurred as they are and need no gathering.
 */
export const GATHER_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
precision highp usampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSeen, uFar;
uniform usampler2D uPacked;
uniform mat4 uSees;                  // from the room to the picture
uniform mat3 uWays;                  // from a place in the picture to the way it is looked at
uniform vec3 uEye;
uniform float uTall;                 // how many times further this floor strays what it mirrors up and down than aside (floor.ts)
vec2 placed(vec3 p) { vec4 q = uSees * vec4(p, 1.0); return 0.5 + 0.5 * q.xy / q.w; }
// How often a look seen from so flat, c, leans down by leans, against how often it goes straight back (facet() at rest). Of a wavy floor's little mirrors one sees more of those that lean
// towards one, and the others send the look into the floor. So what stands far off is not only drawn out on it, it lies further off than it would in a mirror.
float often(float c, float leans, float a) {
  float h = c - leans, back = 2.0 * h - c;
  return back <= 0.0 ? 0.0 : h * (0.04 + 0.96 * pow(max(1.0 - h, 0.0), 5.0)) * back / (back + sqrt(back * back + a * a));
}
void main() {
  // Beside a mirror's edge a dot goes by the mirror next to it: the large picture reads between the two.
  float beside = 0.0, much = textureLod(uSeen, vUv, 0.0).a;
  while (beside < 4.0 && much < 0.05) much = textureLod(uSeen, vUv, ++beside).a;
  if (much < 0.05) { outColor = vec4(0.0); return; }
  // How far off what it shows is: its own ray's word, and that of those around it, for a thin thing's image is seen past on both sides.
  vec2 own = textureLod(uFar, vUv, beside).xy / much;
  float around = textureLod(uSeen, vUv, 2.5).a, far = mix(own.x, textureLod(uFar, vUv, 2.5).x / max(around, 1e-3), around > 0.05 ? 0.4 : 0.0), rough = own.y;
  // The floor lies at no height: that says how far off the dot itself is.
  vec3 d = normalize(uWays * vec3(vUv * 2.0 - 1.0, 1.0)), n = vec3(0.0, 1.0, 0.0);
  float off = uEye.y / max(-d.y, 1e-3);
  float c = clamp(-dot(d, n), 0.03, 1.0), whole = off + far;
  // Its rays leave the straight way twice as far as the little mirrors lean: all of that up and down, and aside the less the flatter it is seen.
  vec3 up = normalize(n - d * dot(n, d)), side = normalize(cross(d, n)), at = uEye + d * whole;
  float wide = 2.0 * rough * rough * far / whole, step_ = 0.01 * whole;
  vec2 here = placed(at), size = vec2(textureSize(uSeen, 0));
  vec2 along = (placed(at + up * step_) - here) / 0.01 * wide * uTall, across = (placed(at + side * step_) - here) / 0.01 * wide * c;
  float dots = sqrt(length(along * size) * length(across * size) * 0.92 * 3.14159 / ${TAPS}.0), a = rough * rough * uTall;
  vec4 sum = vec4(0.0);
  for (int i = 0; i < ${TAPS}; i++) {
    float u = (float(i) + 0.5) / ${TAPS}.0 * 0.92, r2 = u / (1.0 - u), r = sqrt(r2), turn = 2.39996 * float(i) + ${START};
    vec2 lies = r * vec2(cos(turn), sin(turn)), q = vUv + lies.x * along + lies.y * across;
    float level = log2(max(dots * (1.0 + r2), 1.0));
    vec4 seen = textureLod(uSeen, q, level);
    if (seen.a < 0.02) continue;
    // What lies nearer to the mirror than this dot's own ray went is met by rays that lean further: it counts for less, and spreads less.
    float met = max(textureLod(uFar, q, level).x / seen.a, 0.001), lean = (off + met) / met * far / whole, l2 = lean * lean, share = (1.0 + r2) / (1.0 + l2 * r2);
    sum += seen * min(l2 * share * share, 3.0) * (uTall > 1.0 ? often(c, lies.x * a, a) : 1.0);
  }
  // The lamps: the dot's own, or those of the mirror's dots around it.
  vec4 lamps = vec4(0.0);
  int reach = beside > 0.5 ? int(exp2(beside - 1.0)) : 0;
  for (int i = reach > 0 ? 0 : 4; i < (reach > 0 ? 9 : 5); i++) {
    uvec4 all = texelFetch(uPacked, clamp(ivec2(vUv * vec2(textureSize(uPacked, 0))) + reach * (ivec2(i % 3, i / 3) - 1), ivec2(0), textureSize(uPacked, 0) - 1), 0);
    if (unpackHalf2x16(all.w).y > 0.0) lamps += vec4(unpackHalf2x16(all.y).y, unpackHalf2x16(all.z), 1.0);
  }
  outColor = sum.a > 0.0 ? vec4(sum.rgb / sum.a + lamps.rgb / max(lamps.a, 1.0), 1.0) : vec4(0.0);
}`;
