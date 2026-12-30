// Light that comes straight from the sun and from the spots (D1080), reckoned for every dot so that its shadows are as sharp as in a room.
// Part of `photo-shaders.ts`; `straight.ts` makes its numbers.

import { BOARD, STANDS } from "../by-hand";
import { FALLS, SPILL, STUFFS } from "../solid";
import { LEAST, LIVE, RINGS } from "../straight";
import { ROOF_LETS } from "./patch";
import { f } from "./words";

/** How large a spot's lens is: a half of it (`SPOT_SIZE` in `trace.py`). */
export const LENS = 0.028;
/** What a spot sends some way (solid.ts, beam): q is how far beside its middle, in widths of its beam, and z the cosine of the whole angle. */
export const BEAM = `(1.0 / (1.0 + pow(dot(q, q), ${FALLS})) + ${f(SPILL)} * z * z * z * z)`;

export const STRAIGHT = /* glsl */ `
float edge(float v, float soft) { return smoothstep(-soft, soft, v); }
float between(float v, vec2 at, float soft) { return edge(v - at.x, soft) * (1.0 - edge(v - at.y, soft)); }
${ROOF_LETS}
// How much of the sun a place gets that faces n: past the well, the glazing and its bars by the picture that is drawn of them (patch.ts), and past
// all else in the room by a ray. Up in the well itself it is the ray alone that tells. roof: whether what comes by the roof counts: it may have been looked for by itself (sunAlong).
float sunAt(vec3 p, vec3 n, float wide, vec2 r, bool roof) {
  float facing = dot(n, uSunWay);
  if (facing <= 0.0 || uSunLit.g <= 0.0) return 0.0;
  bool high = p.y > uHigh.y - 0.0005;
  float far = (uHigh.x - p.y) / uSunWay.y, seen = roof ? roofLets(p, far, wide) : 0.0;
  float up = high ? far - 0.008 : (uHigh.y - p.y) / uSunWay.y - BELOW;
  // What does not come by the roof may come by a window (glsl/windows.ts).
  if (seen < 0.002) seen = windowSun(p, sunWide(), wide, up);
  if (seen >= 0.002 && up > 0.002) {
    vec3 d = uSunWay;
    if (uRest > 0.5) {
      float round_ = 6.2831853 * r.y;
      d.xz += 1.2 * sunWide() * sqrt(r.x) * vec2(cos(round_), sin(round_));
    }
    Met met;
    if (meets(p + n * 0.0008, d, up, true, met)) return 0.0;
  }
  return facing * seen;
}

// How deep in a rectangle round 0 a place lies.
float within(vec2 p, vec2 size) { vec2 g = size - abs(p); return min(g.x, g.y); }
// And at four places on a way past it, so far out each (far).
vec4 fourWithin(vec2 p, vec2 way, vec4 far, vec2 size) { return min(size.x - abs(p.x + way.x * far), size.y - abs(p.y + way.y * far)); }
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
  vec4 g = max(fourWithin(p, way, ends, size), fourWithin(p, way, even, size));
  return max(max(g.x, g.y), max(g.z, g.w));
}

// Which end of a label is loose, the right one (1) or the left (-1), and how much more than the other.
float looseAt(int work) { return cos(2.4 * float(work)); }
// How far its face is from the wall so many metres to the right of its middle.
float offWall(float right, int work) { return ${f(STANDS.off)} * exp(${f(STANDS.more)} * looseAt(work) * right); }

// How much of a lamp at a is seen from p past a work: past its frame and its plaque, or, from inside its frame (own), past the edge of that.
float past(vec3 p, vec3 a, int work, bool own, float wide) {
  vec4 at = texelFetch(uPieces, ivec2(work, 3), 0), x = texelFetch(uPieces, ivec2(work, 4), 0), z = texelFetch(uPieces, ivec2(work, 5), 0);
  vec3 X = vec3(x.x, 0.0, x.y), Z = vec3(-x.y, 0.0, x.x);
  p -= at.xyz;
  a -= at.xyz;
  p = vec3(dot(p, X), p.y, dot(p, Z));
  a = vec3(dot(a, X), a.y, dot(a, Z));
  // No shadow on the wall reaches further than that, nor hangs a plaque so far off.
  float beyond = max(abs(p.x) - at.w, abs(p.y) - x.z);
  if (!own && (p.z > z.y || beyond > 0.5)) return 1.0;
  // For each metre out from the wall the light comes so far aside, and the lamp is so wide: its lens, the rim that shines round it, and what lights up in the tube about them.
  float off = max(a.z - p.z, 0.05), lamp = ${f(3 * LENS)} / off, least = 0.5 * wide + 0.0002;
  vec2 way = (a.xy - p.xy) / off;
  if (own) {
    // As high as the lip is drawn: p is told as it was reckoned, and has come out from the wall as far as the frame has.
    float up = z.y - x.w - p.z;
    if (up <= 0.0 || z.z <= 0.0 || within(p.xy, z.zw) < -0.0002) return 1.0;
    return edge(within(p.xy + way * up, z.zw), lamp * up + least);
  }
  float seen = 1.0;
  if (p.z < z.y) {
    vec2 from = vec2(max(z.x - p.z, 0.0), z.y - p.z);
    // The lens is bright and its rim and the tube about it are dim: a narrow edge, and over it a wide and faint one. Right at the frame it is darkest: further off the wall sees more of the room again.
    float deep = deepest(p.xy, way, from, vec2(at.w, x.z)), soft = lamp * from.y + least;
    seen = 1.0 - mix(edge(deep, soft), edge(deep, 3.0 * soft + 0.002), 0.35) * (1.0 - min(1.5 * max(beyond, 0.0), 0.15));
  }
  if (p.z < ${f(BOARD / 2)}) {
    // A label is so thin that its outline, moved as far aside as light goes on its way past its face, is as good as its whole shadow: what the slant at two corners lacks is a millimetre or two.
    vec4 card = texelFetch(uPieces, ivec2(work, 6), 0);
    float up = offWall(p.x - card.x, work);
    seen *= 1.0 - edge(within(p.xy - card.xy + way * up, card.zw), lamp * up + least);
  }
  return seen;
}

float sheen(vec3 v, vec3 l, vec3 n, float a, float f0);
// What the spots send straight to a place that faces n. near: which of them reach the piece it is on, and which works stand close by, three to a number (straight.ts, drawnPieces).
// veil: what paint that is all but matt mirrors of them along v, where f0 is told. No ray finds a lamp in so wide a mirror, yet a dark wall shows them all the same: a soft veil over the
// works, in the lamps' colour and not the paint's own, and none of it in a work's shadow.
vec3 spotsAt(vec3 p, vec3 n, vec4 near, int own, float wide, vec3 v, float rough, float f0, out vec3 veil) {
  ivec4 list = ivec4(near + 0.5);
  vec3 sum = vec3(0.0);
  float mirrored = 0.0;
  for (int k = 0; k < 9; k++) {
    int i = ((list[k / 3] >> (8 * (k % 3))) & 255) - 1;
    if (i < 0) break;
    vec4 at = texelFetch(uPieces, ivec2(i, 0), 0);
    vec3 d = at.xyz - p;
    float far2 = dot(d, d), far = sqrt(far2), facing = dot(n, d);
    if (facing <= 0.0) continue;
    d /= far;
    vec4 aim = texelFetch(uPieces, ivec2(i, 1), 0), side = texelFetch(uPieces, ivec2(i, 2), 0);
    float z = -dot(d, aim.xyz);
    if (z < 0.1) continue;
    vec2 q = vec2(dot(d, side.xyz) / aim.w, dot(d, cross(side.xyz, aim.xyz)) / side.w) / z;
    float ring = dot(q, q), odd = float(i), beam = ${BEAM}, much = at.w * beam * facing / (far * far2) - ${f(LEAST)};
    if (much <= 0.0) continue;
    much *= pastDoor(p, n, d, wide);
    // Hardly ever does one lamp alone light a work: a fifth comes from the next one on the rail, whose shadow lies over the first, fainter and further to one side.
    // And no shadow is black: a little light comes from the glass's own dust and the lit inside of the tube.
    vec4 apart = texelFetch(uPieces, ivec2(i, ${7 + RINGS.all}), 0), glass = texelFetch(uPieces, ivec2(i, ${8 + RINGS.all}), 0);
    // Past a beam under the ceiling its light comes down at a slant: what lies over that is in the beam's shade (breaks.ts, shadeOf).
    much *= 1.0 - smoothstep(0.0, 0.1, dot(d, texelFetch(uPieces, ivec2(i, ${10 + RINGS.all}), 0).xyz));
    float seen = 0.0;
    for (int j = 0; j < 6; j++) {
      int work = ((list.w >> (8 * (j >> 1))) & 255) - 1;
      if (work < 0) break;
      bool next = (j & 1) == 1;
      float now = past(p, next ? at.xyz + vec3(apart.z, 0.0, apart.w) : at.xyz, work, work == own, wide);
      if (next) much *= mix(0.06, 1.0, mix(seen, now, 0.2));
      seen = now;
    }
    // What its lens makes of the beam (straight.ts, lensOf): its hottest place lies a little beside the middle, on each lamp another way, and its rings with it.
    vec2 o = q - glass.xy;
    float out_ = ${f(RINGS.each)} * length(o), k_ = min(floor(out_), ${f(RINGS.all - 1)}), turn = atan(o.y, o.x);
    vec4 lens = texelFetch(uPieces, ivec2(i, 7 + int(k_)), 0);
    out_ = min(out_ - k_, 1.0);
    // And streaks lie over it where one facet of its reflector throws more than the next: none in the middle, and wider further out.
    much *= (((lens.x * out_ + lens.y) * out_ + lens.z) * out_ + lens.w) * (1.0 + glass.z * (sin(5.0 * turn + odd) + sin(8.0 * turn + 2.0 * odd)) * ring / (0.6 + ring + 0.1 * ring * ring));
    // A flap before it, or the next lamp's head in the way, takes one side of its light away, softly: it is too near the lens to have an edge. What is astray further out gets past it.
    much *= 1.0 - 0.9 * smoothstep(0.55, 1.5, -q.x * apart.x) / (1.0 + 0.1 * ring);
    // No two lamps are of quite the same white, and none is outside its beam what it is in the middle of it: most are a little warmer there, and some colder.
    float warm = apart.y + glass.w * (1.0 - min(beam, 1.0));
    sum += much * vec3(1.0 + warm, 1.0, 1.0 - 2.2 * warm);
    if (VEILED && f0 > 0.0) mirrored += much * far / facing * sheen(v, d, n, rough * rough, f0);
  }
  veil = PI * mirrored * uLensLit;
  return sum * uLensLit;
}
vec3 spotsAt(vec3 p, vec3 n, vec4 near, int own, float wide) { vec3 veil; return spotsAt(p, n, near, own, wide, n, 1.0, 0.0, veil); }
bool live(int stuff) { return ${LIVE.map((stuff) => `stuff == ${STUFFS.indexOf(stuff)}`).join(" || ")}; }
`;
