// Light that comes straight from the sun and from the spots (D1080), reckoned for every dot so that its shadows are as sharp as in a room.
// Part of `photo-shaders.ts`; `straight.ts` makes its numbers.

import { PLAQUE } from "../options";
import { CARD, FALLS, SPILL, STUFFS } from "../solid";
import { LEAST, LIVE } from "../straight";
import { f } from "./words";

/** How large a spot's lens is, and the sun as it is seen: a half of each (`SPOT_SIZE` and the sun's angle in `trace.py`). */
export const LENS = 0.028;
export const SUN_DISC = 0.004625;
/** What a spot sends some way (solid.ts, beam): q is how far beside its middle, in widths of its beam, and z the cosine of the whole angle. */
export const BEAM = `(1.0 / (1.0 + pow(dot(q, q), ${FALLS})) + ${f(SPILL)} * z * z * z * z)`;

export const STRAIGHT = /* glsl */ `
float edge(float v, float soft) { return smoothstep(-soft, soft, v); }
float between(float v, vec2 at, float soft) { return edge(v - at.x, soft) * (1.0 - edge(v - at.y, soft)); }

// How much of the sun a place gets that faces n: past the well, the glazing and its bars by their measures (straight.ts, roofNumbers), and past
// all else in the room by a ray. Up in the well itself it is the ray alone that tells.
float sunAt(vec3 p, vec3 n, float wide, vec2 r) {
  float facing = dot(n, uSunWay);
  if (facing <= 0.0 || uSunLit.g <= 0.0) return 0.0;
  bool high = p.y > uHigh.y - 0.0005;
  float far = (uHigh.x - p.y) / uSunWay.y, seen = 0.0;
  vec2 q = p.xz + uSunWay.xz * far, slant = sqrt(1.0 + uSunWay.xz * uSunWay.xz / (uSunWay.y * uSunWay.y)), soft = (${f(SUN_DISC)} * far + 0.5 * wide) * slant;
  for (int i = 0; i < 2; i++) {
    vec4 roof = uRoof[i];
    vec2 at = q - roof.xy;
    if (abs(at.x) > roof.z + 0.1 || abs(at.y) > roof.w + 0.1) continue;
    if (high) { seen = 1.0; break; }
    seen = between(at.x, vec2(uRim.x - roof.z, roof.z - uRim.y), soft.x) * between(at.y, vec2(uRim.z - roof.w, roof.w - uRim.w), soft.y) * (1.0 - between(at.x, uBars.xy, soft.x));
    // The bar across that is nearest.
    float bar = floor((at.y + roof.w - 0.5 * (uBars.z + uBars.w)) / uPanes[i] + 0.5);
    if (bar > 0.5 && bar < 2.0 * roof.w / uPanes[i] - 0.5) seen *= 1.0 - between(at.y + roof.w - bar * uPanes[i], uBars.zw, soft.y);
    break;
  }
  // What does not come by the roof may come by a window (glsl/windows.ts).
  if (seen < 0.002) return facing * windowSun(p, n, ${f(SUN_DISC)}, wide, r);
  // To just short of the ceiling: where that ends is reckoned above, softly, and a ray would cut it off short.
  float up = high ? far - 0.008 : (uHigh.y - p.y) / uSunWay.y - 0.02;
  if (up > 0.002) {
    vec3 d = uSunWay;
    if (uRest > 0.5) {
      vec3 a = normalize(cross(d, vec3(0.0, 1.0, 0.0))), b = cross(a, d);
      float round_ = 6.2831853 * r.y;
      d = normalize(d + ${f(SUN_DISC)} * sqrt(r.x) * (cos(round_) * a + sin(round_) * b));
    }
    Met met;
    if (meets(p + n * 0.0008, d, up, true, met)) return 0.0;
  }
  return facing * seen;
}

// How much of a stretch from v - soft to v + soft lies between two places: as much is told outside of them as is missing inside.
float covered(float v, vec2 at, float soft) { return clamp((min(v + soft, at.y) - max(v - soft, at.x)) / (2.0 * soft), 0.0, 1.0); }
// How much sun lies about a place, as far as spread, for a surface that blurs what it mirrors so far. None of it is lost or added, and nothing that
// stands in the room is asked for. Less than nothing: it cannot be told this way, in the passage between the rooms.
float sunAbout(vec3 p, float spread) {
  int i = uWalls[1].y > uWalls[1].x && p.z < uWalls[1].w + 0.01 ? 1 : 0;
  if (p.z > uWalls[i].w + 0.01 || p.z < uWalls[i].z - 0.01 || p.y > uHigh.y - 0.0005) return -1.0;
  vec4 roof = uRoof[i];
  vec2 at = p.xz + uSunWay.xz * (uHigh.x - p.y) / uSunWay.y - roof.xy, soft = max(spread, 0.02) * sqrt(1.0 + uSunWay.xz * uSunWay.xz / (uSunWay.y * uSunWay.y));
  float open = (1.0 - (uBars.y - uBars.x) / (2.0 * roof.z)) * (1.0 - (uBars.w - uBars.z) / uPanes[i]);
  return open * covered(at.x, vec2(uRim.x - roof.z, roof.z - uRim.y), soft.x) * covered(at.y, vec2(uRim.z - roof.w, roof.w - uRim.w), soft.y);
}
// The sun through the windows alone, for the same.
float windowsOnly(vec3 p, vec3 n, float wide, vec2 r) {
  float facing = dot(n, uSunWay);
  return facing <= 0.0 || uSunLit.g <= 0.0 ? 0.0 : facing * windowSun(p, n, ${f(SUN_DISC)}, wide, r);
}

// How deep in a rectangle round 0 a place lies.
float within(vec2 p, vec2 size) { vec2 g = size - abs(p); return min(g.x, g.y); }
vec4 within(vec2 p, vec2 way, vec4 far, vec2 size) { return min(size.x - abs(p.x + way.x * far), size.y - abs(p.y + way.y * far)); }
// How deep light comes into a box on its way past, that goes way aside for each metre out: between the box's back and its face (from), at the
// place where that is deepest. That is at one of the two, or where it lies in the middle of one side, or as far in by the one side as by the
// other: only with all of those has the shadow of a frame's corner the slant that a solid thing gives it.
float deepest(vec2 p, vec2 way, vec2 from, vec2 size) {
  vec2 w = way + (step(0.0, way) - 0.5) * 2e-4;
  vec4 ends = vec4(from, clamp(-p / w, from.x, from.y));
  float d = size.x - size.y, a = w.x - w.y, b = w.x + w.y;
  a += (step(0.0, a) - 0.5) * 2e-5;
  b += (step(0.0, b) - 0.5) * 2e-5;
  vec4 even = clamp(vec4(d - p.x + p.y, d - p.x - p.y, -d - p.x - p.y, -d - p.x + p.y) / vec4(a, b, b, a), from.x, from.y);
  vec4 g = max(within(p, way, ends, size), within(p, way, even, size));
  return max(max(g.x, g.y), max(g.z, g.w));
}

// How much of a lamp at a is seen from p past a work: past its frame and its plaque, or, from inside its frame (own), past the edge of that.
float past(vec3 p, vec3 a, int work, bool own, float wide) {
  vec4 at = texelFetch(uHung, ivec2(3, work), 0), x = texelFetch(uHung, ivec2(4, work), 0), z = texelFetch(uHung, ivec2(5, work), 0);
  vec3 X = vec3(x.x, 0.0, x.y), Z = vec3(-x.y, 0.0, x.x);
  p -= at.xyz;
  a -= at.xyz;
  p = vec3(dot(p, X), p.y, dot(p, Z));
  a = vec3(dot(a, X), a.y, dot(a, Z));
  // For each metre out from the wall the light comes so far aside, and the lamp is so wide.
  float off = max(a.z - p.z, 0.05), lamp = ${f(LENS)} / off, least = 0.5 * wide + 0.0002;
  vec2 way = (a.xy - p.xy) / off;
  if (own) {
    float up = z.y - p.z;
    if (up <= 0.0 || z.z <= 0.0 || within(p.xy, z.zw) < -0.0002) return 1.0;
    return edge(within(p.xy + way * up, z.zw), lamp * up + least);
  }
  float seen = 1.0;
  if (p.z < z.y) {
    vec2 from = vec2(max(z.x - p.z, 0.0), z.y - p.z);
    seen = 1.0 - edge(deepest(p.xy, way, from, vec2(at.w, x.z)), lamp * from.y + least);
  }
  float up = ${f(CARD.thick)} - p.z;
  if (up > 0.0001) {
    vec2 card = texelFetch(uHung, ivec2(6, work), 0).xy, size = vec2(${f(PLAQUE.wide / 2)}, ${f(CARD.high / 2)});
    seen *= 1.0 - edge(deepest(p.xy - card, way, vec2(0.0, up), size), lamp * up + least);
  }
  return seen;
}

// What the spots send straight to a place that faces n. near: which of them reach the piece it is on, and which works stand close by, three to a number (straight.ts, drawnPieces).
vec3 spotsAt(vec3 p, vec3 n, vec4 near, int own, float wide) {
  ivec4 list = ivec4(near + 0.5);
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 9; k++) {
    int i = ((list[k / 3] >> (8 * (k % 3))) & 255) - 1;
    if (i < 0) break;
    vec4 at = texelFetch(uHung, ivec2(0, i), 0);
    vec3 d = at.xyz - p;
    float far2 = dot(d, d), far = sqrt(far2), facing = dot(n, d);
    if (facing <= 0.0) continue;
    d /= far;
    vec4 aim = texelFetch(uHung, ivec2(1, i), 0), side = texelFetch(uHung, ivec2(2, i), 0);
    float z = -dot(d, aim.xyz);
    if (z < 0.1) continue;
    vec2 q = vec2(dot(d, side.xyz) / aim.w, dot(d, cross(side.xyz, aim.xyz)) / side.w) / z;
    // Somebody aimed and focused each of them by hand: a little below the middle of its work, or the wall over it, which is nearer to the lamp, would outshine it.
    // And a few centimetres aside, a little wider or closer, a little stronger or weaker, each its own way.
    vec2 lot = chance(uvec2(i, 31)), set = fract(lot * 57.31);
    q = (q + 0.26 * (lot - 0.5) - vec2(0.0, 0.3)) * (0.93 + 0.14 * set.x);
    // And where its reflector ends, a beam has a second edge, faint and soft.
    float beam = ${BEAM} + 0.022 * (1.0 - smoothstep(0.86, 1.14, length(q) / (2.1 + 0.5 * set.y)));
    float much = (0.92 + 0.16 * fract(set.y * 31.7)) * at.w * beam * facing / (far * far2) - ${f(LEAST)};
    if (much <= 0.0) continue;
    for (int j = 0; j < 3; j++) {
      int work = ((list.w >> (8 * j)) & 255) - 1;
      if (work < 0) break;
      much *= past(p, at.xyz, work, work == own, wide);
    }
    // No lens throws an even light: there are faint rings in it and it leans a little to one side, on each lamp another way.
    float ring = dot(q, q), odd = float(i);
    much *= 1.0 + (0.04 * sin(3.1 * ring + 1.7 * odd) + 0.04 * sin(2.6 * q.x + 2.3 * odd) * cos(2.1 * q.y + odd)) / (1.0 + 0.1 * ring);
    // No two lamps are of quite the same white, and none is outside its beam what it is in the middle of it: there it is a little warmer.
    float warm = 0.03 * (fract(set.x * 17.3) - 0.5) + 0.02 * (1.0 - min(beam, 1.0));
    sum += much * vec3(1.0 + warm, 1.0, 1.0 - 2.2 * warm);
  }
  return sum * uLensLit;
}
bool live(int stuff) { return ${LIVE.map((stuff) => `stuff == ${STUFFS.indexOf(stuff)}`).join(" || ")}; }
`;
