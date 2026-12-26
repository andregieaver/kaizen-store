// Painted plaster, and the white plastic of what is screwed to it (D1080). Part of `photo-shaders.ts`.

import { BOXED, HATCH } from "../breaks";
import { SUNNY } from "../glass-light";
import { MARKS } from "../marks";
import { PROUD, RAIL_OFFSET } from "../options";
import { HANDLE, JAMB, LEAF, LEDGE, LEVER, PIN, SKIRT } from "../solid";
import { DOOR_NEAR } from "./door";
import { SKIRTING } from "./skirt";
import { f, id, is } from "./words";

/** How far under the ceiling the strips lie that light it, and how far from their wall (`ledge` in `solid.ts`). */
const COVE = { under: LEDGE.under - 0.009, off: 0.04 };

export const PAINT = /* glsl */ `
uniform vec4 uDoor;                  // the opening to the passage: half its width, its height, and the two walls it is in (no width: there is none)

uniform float uYears;                // how much of what its years left there is on a wall: 1 as it comes, 0 as if painted this morning
uniform vec4 uMarks[${MARKS + 2}];         // what was mended on the walls (marks.ts): where the middle of each is, and its kind with a chance number of its own after the point; and what runs up a wall in each room
vec4 wallsAt(vec3 p) { return uDoor.x > 0.0 && p.z < uDoor.w + 0.07 ? uWalls[1] : uWalls[0]; }
// How far a place is from the four corners of its room, and the way the wall there faces: the nearest one. before: how far it stands out from its own wall.
float cornerAt(vec3 p, vec3 n, out vec3 to, out float before) {
  vec4 w = wallsAt(p), off = vec4(p.x - w.x, w.y - p.x, p.z - w.z, w.w - p.z);
  // In a passage that is painted as the rooms are: from its own two walls, and those are in it themselves, or a strip of them over the skirting would be taken for the board.
  if (!LINED && abs(p.x) < uDoor.x + 0.0001 && p.z < uDoor.z + ${f(SKIRT.thick / 2)} && p.z > uDoor.w - ${f(SKIRT.thick / 2)}) off = vec4(p.x + uDoor.x, uDoor.x - p.x, vec2(9.0));
#ifdef SLATS
  // Between slats the ceiling ends over a gap on either side, and at a board: no brush had a corner to follow there.
  if (p.z < uDoor.z && p.z > uDoor.w) off = vec4(9.0);
#endif
  vec2 two = min(off.xz, off.yw);
  before = abs(n.x) > 0.5 ? two.x : two.y;
  two += 9.0 * step(vec2(0.5), abs(n.xz));
  to = two.x < two.y ? vec3(off.x < off.y ? 1.0 : -1.0, 0.0, 0.0) : vec3(0.0, 0.0, off.z < off.w ? 1.0 : -1.0);
  return min(two.x, two.y);
}
// The stored light does not say where it comes from, and relief is nothing but light from one side. To a wall it comes from over it, as steeply as it
// comes out (reckoned from what the sheets hold), to the ceiling from the strips along its edges, so low that every unevenness shows.
vec3 comes(vec3 p, vec3 n, vec3 L) {
  vec4 w = wallsAt(p);
  if (n.y < -0.5 && p.y > uHigh.y - 0.01) {
    vec4 off = max(vec4(p.x - w.x, w.y - p.x, p.z - w.z, w.w - p.z) - ${f(COVE.off)}, 0.0), way = 1.3 * off / (off * off + ${f(COVE.under ** 2)}) / (1.0 + 0.25 * off);
    vec3 low = min(uStripLit[0].g / 60.0 / max(L.g, 1e-4), 3.0) * vec3(way.y - way.x, 0.0, way.w - way.z);
    return low / max(1.0, 0.25 * length(low));
  }
  if (abs(n.y) > 0.5) return vec3(0.0);
  vec3 aside = vec3(0.5 * (w.x + w.y) - p.x, 0.0, 0.5 * (w.z + w.w) - p.z);
  return vec3(0.0, 0.95, 0.0) + 0.12 * (aside - n * dot(aside, n));
}
// How much more or less of the stored light something gets that is turned from the way its piece faces (n) to another (to). What lies flat gets its light from all over, and loses little of it.
// Nor does the ledge, over which the strips shine: its eased edge is as light as something between its front and its underside, and no dark line.
float turnedTo(vec3 p, vec3 n, vec3 to, vec3 L) {
  float much = dot(to, n + comes(p, n, L));
  bool ledge = abs(uHigh.y - ${f(LEDGE.under + LEDGE.thick / 2)} - p.y) < ${f(LEDGE.thick / 2 + 0.001)};
  return n.y > 0.5 || ledge ? 0.65 + 0.35 * much : max(much, 0.15);
}
// How much of the roof's sun lies where a way through the bare rooms ends, in the colour of what is there. Nothing that stands or hangs in them is asked for, nor the passage's own sides.
vec3 sunAlong(vec3 p, vec3 d) {
  d = mix(d, vec3(1e-6), lessThan(abs(d), vec3(1e-6)));
  bool door = uDoor.x > 0.0;
  if (door && p.z < uDoor.z - 0.001) {
    // There is none in the second room (patch.ts), so only a way out of the passage by its other end finds any. The rooms' own walls lie right at both, and are not in it.
    if (p.z < uDoor.w + 0.001 || d.z < 0.0) return vec3(0.0);
    p += d * ((uDoor.z - p.z) / d.z);
    if (abs(p.x) > uDoor.x || p.y < 0.0 || p.y > uDoor.y) return vec3(0.0);
  }
  vec4 w = uWalls[0], roof = uRoof[0];
  vec3 t = (vec3(d.x > 0.0 ? w.y : w.x, d.y > 0.0 ? uHigh.y : 0.0, d.z > 0.0 ? w.w : w.z) - p) / d;
  float far = min(t.x, min(t.y, t.z));
  bool low = far == t.y;
  vec3 q = p + d * far, n = low ? vec3(0.0, -sign(d.y), 0.0) : far == t.x ? vec3(-sign(d.x), 0.0, 0.0) : vec3(0.0, 0.0, -sign(d.z));
  float facing = dot(n, uSunWay);
  // What finds the opening to the other room goes on through it.
  if (facing <= 0.0 || door && !low && abs(q.x) < uDoor.x && q.y < uDoor.y && abs(q.z - uDoor.z) < 0.002) return vec3(0.0);
  vec2 at = q.xz + uSunWay.xz * (uHigh.x - q.y) / uSunWay.y - roof.xy, in_ = step(vec2(uRim.x - roof.z, uRim.z - roof.w), at) * step(at, vec2(roof.z - uRim.y, roof.w - uRim.w));
  // The bars are too thin for a blurred mirror to show: they only take their share.
  return uSunLit * facing * in_.x * in_.y * (1.0 - (uBars.y - uBars.x) / (2.0 * roof.z)) * (1.0 - (uBars.w - uBars.z) / uPanes.x) * (low ? uTone[${id("floor")}].rgb : uTone[${id("wall")}].rgb + bleach(uTone[${id("wall")}].rgb));
}
// What a matt surface mirrors of the light around it, all blurred into one: a wall's faint bloom, stronger along it than straight on.
float bloom(float f0, float rough, float c) {
  vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a = min(r.x * r.x, exp2(-9.28 * c)) * r.x + r.y;
  return max(f0 * (r.z - 1.04 * a) + r.w + 1.04 * a, 0.0);
}

// What lies flush in a ceiling: the lids over its sprinklers, each round and with a shadow about it, and a hatch to what runs over it, that is no more than a line.
void lidded(inout Face s, vec3 p, float wide) {
  if (!uFitted || abs(p.y - uHigh.y) > 0.01) return;
  vec4 w = wallsAt(p);
  vec2 mid = 0.5 * (w.xz + w.yw), half_ = 0.5 * (w.yw - w.xz), at = p.xz - mid;
  // Between the lamp rail and the opening in the roof, where nothing else is: on the right side of the room, for a beam can lie on the left (breaks.ts).
  float line = 0.5 * (half_.x - ${f(RAIL_OFFSET)} + 0.36 * half_.x), blur = max(0.0006, 0.7 * wide);
  vec2 lid = vec2(at.x - line, abs(at.y) - 0.6 * half_.y);
  float round_ = length(lid);
  if (round_ < 0.06) {
    float gap = between(round_, vec2(0.0405, 0.0425), blur) * min(1.0, 0.002 / max(wide, 0.002));
    s.tone *= (1.0 - 0.8 * gap) * (1.0 + 0.02 * (1.0 - edge(round_ - 0.0405, blur)));
    s.n = normalize(s.n + 0.35 * vec3(lid.x, 0.0, lid.y * sign(at.y)) / 0.04 * between(round_, vec2(0.037, 0.0405), blur));
  }
  vec2 hatch = abs(at - vec2(line, -0.2 * half_.y)) - 0.2;
  float off = max(hatch.x, hatch.y);
  if (abs(off) < 0.03 + wide) s.tone *= 1.0 - 0.55 * (1.0 - smoothstep(0.0006, 0.0006 + blur, abs(off))) * min(1.0, 0.0013 / max(wide, 0.0013));
}
// The sides of the well under the roof's glass. Nobody has painted them since the glass was put in: they are greyer than the ceiling, dusty under the frame, and where a bar ends on them
// water has run down from it, once and long ago. All in that light they would be nothing but white. By day it loses half on its way down. In the evening the room lights them from
// below: they are darkest under the frame, and hardly anything of their stains is seen. Of the trowel's marks hardly more than a trace: in light this bright they were taken for marble, or
// for a pattern laid over it.
void wellNear(inout Face s, vec3 p, vec3 n, float wide) {
  int i = abs(p.z - uRoof[1].y) < uRoof[1].w + 0.01 ? 1 : 0;
  vec4 roof = uRoof[i];
  // How far along this side of it from the corner, and how far it is from bar to bar.
  vec2 at = abs(n.x) > 0.5 ? vec2(p.z - roof.y + roof.w, uPanes[i]) : vec2(p.x - roof.x + roof.z, 2.0 * roof.z / uGlazed.z);
  float under = uHigh.x - p.y, bar = floor(at.x / at.y + 0.5), some = fract(0.618 * bar + 0.27 * n.x + 1.35 * n.z + roof.y);
  // How sharp it is looked up is told by how much a dot covers, never by the dots beside it. Seen from the middle of the room one of those lies half a step lower and does not come by here: then the
  // slope between them was no number, both long sides counted as burnt out, and a dark wall mirrored them on a walk as two pale patches.
  float day = uSunLit.g > 0.0 ? 1.0 : 0.25, cloud = day * (textureLod(uPlaster, vec2(at.x / 1.9 + some, p.y / 1.1), log2(1.0 + 930.0 * wide)).b - 0.5);
  float off = at.x - bar * at.y + 0.03 * cloud, ran = day * exp(-off * off / 0.0006) * max(1.0 - under / (0.5 * some), 0.0);
  s.tone *= (day > 0.5 ? 1.0 - 0.5 * smoothstep(0.03, 0.3, under) : 0.62 + 0.52 * smoothstep(0.03, 0.27, under)) * (0.72 + 0.1 * cloud) * (1.0 - 0.16 * exp(-under / 0.05)) * (1.0 - ran * vec3(0.14, 0.2, 0.28));
}
// What the surface itself mirrors is part of the colour a paint is known by: what lies under it gives that much less, or dark paint would look dusty.
// Dark and matt it mirrors less too, straight on: no more than two thirds of the weakest of its colours, or ink would turn grey and bottle green pale.
void known(inout Face s) {
  float matt = smoothstep(0.3, 0.6, s.rough), mirrored = bloom(s.f0, s.rough, 1.0), held = mix(1.0, min(1.0, 0.65 * min(s.tone.r, min(s.tone.g, s.tone.b)) / mirrored), matt);
  s.f0 *= held;
  s.tone -= matt * held * mirrored;
}
// Where on its wall or ceiling a place lies, and which that is (sided): none is painted quite like the next. clouded: how its paint is a little lighter here and darker there.
// Told once for each place that is painted (paintFace): what is seen of its paint from near by goes on from there (paintNear).
vec2 onWall, clouded;
float sided;
void paintFace(inout Face s, int stuff, vec3 p, vec3 n, float wide) {
  onWall = abs(n.y) > 0.5 ? p.xz : vec2(dot(p, vec3(n.z, 0.0, -n.x)), p.y);
  // The further room's wall with the passage lies right where that room begins: a hair more, or rounding would tell for every dot by itself which room it is in.
  sided = dot(n, vec3(1.0, 3.0, 5.0)) + (uDoor.x > 0.0 && p.z < uDoor.w + 0.001 ? 20.0 : 9.0);
  clouded = textureLod(uPlaster, onWall / 4.3 + 0.31 * sided, 3.5).ba - 0.5;
  known(s);
  // No two walls took the paint alike, and none is one tone all over. But on the plain walls of real galleries, photographed, the tone wanders by half a hundredth over a hand's breadth to a metre,
  // the light's own share of that included: all that is broad on a rolled wall is kept to a quarter of a hundredth, or it looks smeared by day. A blue one among them wandered half as far again:
  // so the darker the paint, the more.
  float deep = 1.0 - s.tone.g;
  s.tone *= 1.0 + 0.012 * (fract(0.377 * sided) - 0.5) + (0.012 + 0.035 * deep + 0.06 * smoothstep(1.0, 2.0, uFine[stuff].y)) * clouded.x;
  vec2 drift = textureLod(uPlaster, (abs(n.y) > 0.5 ? p.zx : vec2(p.y, p.x + p.z) + 0.3 * p.yy) / 11.0 + 0.17 * sided, 5.0).ba - 0.5;
  s.tone *= 1.0 + (0.035 + 0.075 * deep) * drift.x + 0.01 * drift.y * vec3(1.0, 0.0, -1.3);
}
// A thin stroke in some of the cells a surface falls into, each its own way and a little bent: how much of a dot it fills. often: in how many of the cells; thin: how broad it is at least.
float mark(vec2 q, vec2 cell, float often, int k, float thin, float wide) {
  vec2 at = q / cell, luck = specks(at, k);
  if (luck.x >= often) return 0.0;
  vec2 off = (fract(at) - 0.5 - 0.4 * (fract(luck.y * vec2(31.0, 47.0)) - 0.5)) * cell, way = vec2(cos(1.1 * luck.y - 0.5), sin(1.1 * luck.y - 0.5)), on = vec2(dot(off, way), dot(off, vec2(-way.y, way.x)));
  on.y += 1.4 * (luck.y - 0.5) * on.x * on.x;
  thin *= 1.0 + 1.1 * fract(luck.y * 5.0);
  return (1.0 - smoothstep(0.5 * thin, thin + wide, abs(on.y))) * min(1.0, thin / max(wide, thin)) * (1.0 - smoothstep(0.3, 1.0, abs(on.x) / (cell.x * (0.032 + 0.113 * fract(luck.y * 17.0))))) * clamp(0.7 + 2.5 * (texture(uPlaster, vec2(on.x * 0.8, luck.y)).r - 0.5), 0.3, 1.0);
}
// The grey that rubs off on paint. On dark paint it is paler than that, but not by much, or every scuff on it would be a white dash.
vec3 rubOff(vec3 tone) { return min(vec3(0.16, 0.155, 0.15), 2.1 * tone); }
// What shoes, carts and hoovers leave low on a wall, on its skirting and on a door: one is long and faint, the next short and bent, another a mere spot that shines less than the paint, and no two are
// alike. cell: how large the places are where one can be; often: in how many of them there is one. x: how much of a dot has taken their colour; y: how much of it they rubbed.
vec2 scuffed(vec2 q, vec2 cell, float often, int k, float wide) {
  vec2 at = q / cell;
  vec4 luck = drawn(ivec2(floor(at)), k);
  float there = smoothstep(0.0, 0.06, often - luck.x);
  if (there <= 0.0) return vec2(0.0);
  bool long_ = luck.z < 0.35, spot = luck.z > 0.65;
  vec2 size = long_ ? vec2((0.11 + 0.22 * luck.w) * cell.x, 0.0035) : spot ? vec2(0.032 + 0.036 * luck.w, 0.085) * cell : vec2(0.012 + 0.04 * luck.w * luck.w, 0.0018);
  float turn = (long_ ? 0.12 : 2.6) * (fract(luck.w * 23.0) - 0.5);
  vec2 off = (fract(at) - 0.5) * cell - (2.0 * fract(luck.y * vec2(31.0, 47.0)) - 1.0) * (0.5 * cell - vec2(size.x + 0.02 * cell.x, 0.27 * cell.y)), way = vec2(cos(turn), sin(turn)), on = vec2(dot(off, way), dot(off, vec2(-way.y, way.x)));
  on.y += (luck.w - 0.5) * (long_ ? 0.15 : 5.0) * on.x * on.x;
  if (spot) return there * (1.0 - smoothstep(0.2, 1.0, length(on / size) + 1.5 * (texture(uPlaster, q / 0.9).a - 0.5))) * vec2(0.15, 1.0);
  float fill = (1.0 - smoothstep(0.5 * size.y, size.y + wide, abs(on.y))) * min(1.0, size.y / max(wide, size.y)) * (1.0 - smoothstep(0.3, 1.0, abs(on.x) / size.x)) * clamp(0.6 + 3.0 * (texture(uPlaster, vec2(on.x * 0.8, luck.y + 4.0 * on.y)).r - 0.5), 0.15, 1.0);
  return there * fill * (long_ ? vec2(0.55) : vec2(1.0, 0.5));
}
// How far a place is from a stroke with round ends.
float limb(vec2 q, vec2 a, vec2 b, float half_) { vec2 d = b - a; return length(q - a - d * clamp(dot(q - a, d) / dot(d, d), 0.0, 1.0)) - half_; }
${DOOR_NEAR}${SKIRTING}// What was done to a wall after it was painted. How much of a place new paint covers, and how much of it something rubbed. a: along the wall.
vec2 mended(vec3 p, vec3 a, out float lot) {
  int k = 0;
  float far = 0.16;
  for (int i = 0; i < ${MARKS}; i++) { vec3 off = p - uMarks[i].xyz; float d = dot(off, off); if (d < far) { far = d; k = i; } }
  float kind = floor(uMarks[k].w);
  lot = fract(uMarks[k].w);
  if (far >= 0.16) return vec2(0.0);
  // Nothing done by hand has a straight edge, and nothing painted by hand covers evenly.
  vec2 on = vec2(dot(p - uMarks[k].xyz, a), p.y - uMarks[k].y), frays = texture(uPlaster, on / 1.1 + lot).ba - 0.5;
  float thin = 0.45 + 1.1 * texture(uPlaster, on / 2.9 + lot).g;
  on += vec2(0.07, 0.15) * frays;
  // Round a switch hands have left their grey, more of it beside the plate than over it.
  if (kind > 4.5) return vec2(0.0, 0.6 * exp(-dot(on, on) / 0.007) * (0.5 + thin * 0.6));
  if (kind > 3.5) return vec2(0.0, (1.0 - smoothstep(0.2, 1.0, length((on + vec2(0.0, 0.5 * (lot - 0.5) * on.x)) / vec2(0.14, 0.018)))) * smoothstep(0.42, 0.62, texture(uPlaster, on * vec2(0.25, 2.2) + lot).r));
  // With a roller, one soft patch as big as a folded newspaper and hardly told from the wall: strokes beside each other, each of its own length, look like letters from across the room. But two or
  // three in a room were done on another day with another roller, each as long as it happened to be, and those one sees.
  if (kind < 1.5) {
    vec2 o = on / vec2(0.13, kind < 0.5 ? 0.18 + 0.2 * fract(lot * 7.0) : 0.15);
    return vec2((kind < 0.5 ? 0.9 : 0.2) * thin * (1.0 - smoothstep(0.4, 1.2, length(o * o) + 2.0 * frays.x)), 0.0);
  }
  // With a brush: one dab, or one over each of the two holes a work hung from.
  if (kind > 2.5) on.x = abs(on.x) - 0.14 - 0.12 * lot;
  return vec2(thin * (1.0 - smoothstep(0.35, 1.2, length(on / (kind > 2.5 ? vec2(0.034, 0.030) : vec2(0.095, 0.05 + 0.04 * lot))) + 2.5 * frays.x)) * (kind > 2.5 ? 1.0 : 0.6), 0.0);
}
// What only whoever stands before a wall sees: here and there a grain of dust or a hair under the paint, lit from above like all that stands out from a wall, or, at the height works hang from, a
// hole that was filled and painted over, hardly a shade off but shinier.
void specked(inout Face s, vec2 q, float side, float much, float wide) {
  vec2 cell = vec2(0.55, 0.45), at = q / cell;
  vec4 luck = drawn(ivec2(floor(at)), 31 + int(side));
  if (fract(29.0 * luck.w) > 0.4) return;
  at = (fract(at) - 0.1 - 0.8 * luck.xy) * cell;
  if (luck.z < 0.4 && abs(q.y - 1.8) < 0.45) {
    much *= (1.0 - smoothstep(0.0025, 0.004 + wide, length(at))) * min(1.0, 0.007 / max(wide, 0.007));
    s.tone *= 1.0 - 0.04 * luck.w * much;
    s.rough *= 1.0 - 0.25 * much;
    return;
  }
  vec2 size = vec2(luck.z > 0.75 ? 0.009 : 0.001, 0.0008) + 0.4 * wide;
  at.y += (luck.w - 0.5) * at.x * (1.5 + 80.0 * at.x);
  at /= size;
  s.tone *= 1.0 + 0.00028 / size.y * much * at.y * exp(-dot(at, at));
}
// The one thing in a room that came after its painters (marks.ts): a duct up the wall, or a cable that two clips hold, and somebody went over either with the wall's own paint. It stands out from the
// wall. So from aside one sees its flank, and the less of the wall behind it: that is told from how far aside the eye is for each metre in. V: the way to the eye. on: along the wall from its middle, and up from where it begins.
void loose(inout Face s, vec3 V, vec3 n, vec3 a, vec2 on, float which, float wide) {
  bool cable = which > 1.0;
  float held = min(abs(on.y - 0.5), abs(on.y - 1.8)), half_ = cable ? 0.0022 : 0.0095, blur = max(0.0003, 0.6 * wide);
  if (cable && held < 0.005) half_ = 0.0055;
  // It was pulled straight and yet never hangs so but where it is held.
  if (cable) on.x += held * held / (held * held + 0.05) * 0.007 * sin(3.7 * on.y + 50.0 * which);
  float aside = (cable ? 0.0045 : 0.011) * dot(V, a) / max(dot(V, n), 0.15), all = half_ + 0.5 * abs(aside), beyond = abs(on.x + 0.5 * aside) - all, much = (1.0 - edge(beyond, blur)) * min(1.0, 2.0 * all / max(wide, 0.001));
  // It has the wall's own tone, as that is seen: dark paint is told darker than its colour, for what it mirrors (paintFace). Little light comes in beside it.
  s.tone *= 1.0 - 0.08 * (1.0 - much) * exp(-max(beyond, 0.0) / 0.007) * min(1.0, 0.007 / max(wide, 0.007));
  s.rough *= mix(1.0, 0.9, much);
  // Its flank is a tenth darker than the wall or a breath lighter, no more: a line as dark as a shadow close by would be, seen from across the room, is taken for a crack.
  // Where a dot is wider than all of the flank it has that much less of it.
  float flank = abs(aside) + 0.002, dot_ = max(wide, 0.0006);
  s.n += 0.14 * sign(aside) * a * clamp((0.5 * (flank + dot_) - abs(on.x - sign(aside) * half_ + 0.5 * aside)) / dot_, 0.0, min(1.0, flank / dot_));
}
// How far a wall leans less for the lamps than for all other light (s.n).
vec3 rise = vec3(0.0);
// What is on the paint: told where it is looked at, not where a ray meets it, and called by itself so that the rays' half of the program need not carry it.
// own: how far along its own pattern it is, which tells what breaks the room's box (breaks.ts) from the walls and the ceiling: that has plaster of its own, over a skirting of its own, and no ledge along it.
void paintNear(inout Face s, int stuff, vec3 p, vec3 n, vec3 steps, float wide, float own) {
  bool boxed = own > ${f(BOXED / 2)};
  vec2 on, q = onWall, cloud = clouded;
  float side = sided, before, deep = atDoor(p, on), beside_ = besideDoor(on, deep), grain = uFine[stuff].y, door = 9.0;
  vec3 to, out_ = vec3(0.0);
  // In the way through to the other room: what faces across it, from its very edge on.
  bool jamb = abs(n.z) < 0.5 && abs(p.x) < uDoor.x + 0.002 && p.z < uDoor.z && p.z > uDoor.w, over = abs(n.y) > 0.5;
  // At rest the looks fall all over a dot, and the mean of them is right by itself.
  vec2 thin = uRest > 0.5 ? vec2(0.3 * wide) : vec2(steps.x + steps.z, steps.y);
  float corner = cornerAt(p, n, to, before);
  if (p.y < 0.03 && n.y < 0.5) s.tone *= 1.0 - crack(p.x + p.z, p.y, thin.y, wide);
  // The wall goes on behind the frame, and the middle of a dot half of which is wall can lie there: it is wall. And so with the skirting, which stands out from the wall.
  // But the sides of the frame pass through the wall's own plane, and there they are the frame's.
  bool leaf = beside_ < 0.0005 && (deep > 0.0004 || abs(dot(n.xz, uLeaf.zw)) + abs(n.y) > 0.5), board = !leaf && !boxed && p.y < SKIRT_HIGH + 0.02 && !(LINED && jamb) && (n.y > 0.5 || before > 0.5 * SKIRT_THICK);
  if (!over && uDoor.x > 0.0) {
    if (jamb) {
      bool south = p.z > 0.5 * (uDoor.z + uDoor.w);
      door = south ? uDoor.z - p.z : p.z - uDoor.w;
      out_ = vec3(0.0, 0.0, south ? 1.0 : -1.0);
    } else if (abs(n.z) > 0.5 && min(abs(p.z - uDoor.z), abs(p.z - uDoor.w)) < 0.002) {
      vec2 off = vec2(abs(p.x) - uDoor.x, p.y - uDoor.y);
      door = off.x > 0.0 && off.y > 0.0 ? length(off) : max(off.x, off.y);
      out_ = off.x > off.y ? vec3(-sign(p.x), 0.0, 0.0) : vec3(0.0, -1.0, 0.0);
    }
  }
#ifdef GARDEN
  // And beside a window's post, where the plaster ends: people stand there and lean on it.
  for (int i = 0; i < ${SUNNY} && !over; i++) {
    vec2 from = p.xz - uGlassAt[i].xy;
    float past = dot(from, uGlassWay[i].xy) - uGlassAt[i].z;
    if (past > 0.0 && past < door && abs(dot(from, uGlassWay[i].zw)) < 0.03 && uGlassAt[i].w > 0.0) door = past;
  }
#endif
  // Marks are where people pass, by the opening and by the door, and most of all at that one's foot, which shoes and trolleys hold open. Anywhere else there are one or two on a wall, a hand or two over the floor.
  if (!over && p.y < 1.04) {
    float often = uYears * (leaf ? 0.5 * smoothstep(0.6, 0.12, p.y) : board ? 0.16 : (0.03 + 0.12 * smoothstep(0.6, 0.15, p.y) + 0.5 * max(exp(-door / 0.4), exp(-4.0 * beside_))) * smoothstep(1.05, 0.3, p.y));
    // The door's are the same in every room, and dark: two strokes of one sole, a spot, and over them the edge of a trolley.
    vec2 left = scuffed(leaf ? on : q, leaf ? vec2(0.46, 0.13) : board ? vec2(0.47, 0.035) : vec2(1.1, 0.26), often, leaf ? 53 : 54 + int(side), wide);
    s.tone = mix(s.tone, rubOff(s.tone), (leaf ? 0.75 : 0.28) * left.x);
    s.rough *= 1.0 + 0.15 * left.y;
  }
  if (leaf) { doorNear(s, p, n, on, deep, thin, wide); return; }
  if (board) { skirtNear(s, p, n, to, corner, thin); return; }
  // All of a side, with the hair by which it reaches under the ceiling, and a hand's breadth more: four dots are always reckoned together, those beside the piece too, and where only some of
  // them come by here the slope of what is looked up is no number for the others. The ledge lies lower.
  if (stuff == ${id("ceiling")} && !over && !boxed && p.y > uHigh.y - 0.1) { wellNear(s, p, n, wide); return; }
  vec3 a = over ? vec3(1.0, 0.0, 0.0) : vec3(n.z, 0.0, -n.x), b = over ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  // Up to the middle of its slider the grain is a roller's; from there on the wall is more and more one laid on by hand.
  float hand = smoothstep(1.0, 2.0, grain), roll = min(grain, 1.0) * (1.0 - 0.7 * hand);
  // Whoever stands right before a wall sees all of its grain. From two or three metres off a photograph hardly shows any, and from across the room none at all where the roller was full: an even
  // one would be a pattern. And near by a wall is nothing but that grain and the light on it: its colour is one, and whatever is soft and broad in it looks like a picture laid over the paint.
  float near_ = smoothstep(3.7, 1.9, distance(uEye, p)), full = smoothstep(-0.06, 0.06, textureLod(uPlaster, q / 6.1 + 0.53 * side, 4.0).a - 0.5), grainy = mix(0.55 * mix(full, 1.0, near_), 1.0, smoothstep(0.0017, 0.0005, wide));
  // The roller goes up and down in lanes a hand's breadth or two wide, never quite upright. Only its grain begins anew in each. What one lane has more of paint than the next is told by nothing:
  // in a lamp's pool, on dark paint above all, a wall's sheen would be in stripes like brushed steel. It wanders in soft patches as wide as a step.
  float lane = floor((q.x + 0.05 * (fract(3.7 * side) - 0.5) * q.y) / 0.235 + 7.31 * side), laid = clamp(5.0 * cloud.y, -1.0, 1.0);
  // Nor does it lay the paint quite evenly from one thumb's breadth to the next.
  s.tone *= 1.0 + 0.03 * grainy * (1.0 - near_) * (texture(uPlaster, q / 2.1 + 0.4 * side).r - 0.5);
  vec2 lean = vec2(0.0);

  // Beside a corner, under the ledge and over the floor the paint was cut in with a brush: smoother there, in a band as wide as the brush.
  float crease = 9.0, rim = corner;
  if (!over) {
    if (jamb) corner = 9.0;
    if (!boxed) crease = abs(uHigh.y - ${f(LEDGE.under + LEDGE.thick)} - p.y);
    rim = min(min(corner, crease), p.y - SKIRT_HIGH);
  }
  float brushed = 1.0 - smoothstep(0.045, 0.11, rim + 0.25 * cloud.y);
  // Here and there it was mended. What was gone over again is a shade off, more so the darker the paint, and shines a little more or less: on a wall that has been up for years no new paint is quite the old.
  float lot = 0.0;
  vec2 done = over ? vec2(0.0) : mended(p, a, lot);
  float filled = done.x, other = filled * (lot > 0.3 ? 1.0 : -0.8);
  s.tone *= 1.0 + (0.042 + 0.045 * (1.0 - s.tone.g)) * other * vec3(0.96, 1.0, 1.06);
  // What was rubbed has a shine, too. Nobody sees that on white, but on dark paint it is most of what one sees of a wall's years.
  s.rough *= 1.0 - 0.10 * other - 0.35 * done.y * (1.0 - s.tone.g);
  s.tone = mix(s.tone, min(vec3(0.30, 0.29, 0.275), 1.6 * s.tone), 0.13 * done.y);
  // Where the service door's frame meets the wall there is a bead of filler, a hair darker, and little light comes in beside it.
  s.tone *= 1.0 - (0.30 * line(beside_, 0.0022, abs(on.x) < ${f(LEAF.wide / 2 + LEAF.frame)} ? thin.y : thin.x) + 0.05 * exp(-beside_ / 0.02));
  float stipple = roll * grainy * (0.9 + 0.4 * laid) * (1.0 - 0.6 * brushed) * (1.0 - 0.5 * filled);
  // In each lane its grain begins elsewhere: a wall shows no pattern that comes again.
  vec2 fine = textureGrad(uPlaster, q / 0.43 + vec2(0.37, 0.61) * lane, dFdx(q) / 0.43, dFdy(q) / 0.43).rg - 0.5;
  lean += (0.105 + 0.075 * near_) * (stipple + 0.12 * hand) * fine;
  // From close by a lamp shows a quarter of it. With all of it a wall by lamplight, evenly bumpy beside a label, was taken for embossed paper; by day it is right as it is.
  rise = 0.135 * near_ * (stipple + 0.12 * hand) * (fine.x * a + fine.y * b);
  // Laid on by hand: the trowel's swells and ridges, lighter where it pressed.
  if (hand > 0.0) {
    vec2 stroke = texture(uPlaster, q / 2.6 + 0.17 * side).ba - 0.5;
    lean += 0.17 * hand * stroke;
    s.tone *= 1.0 + 0.09 * hand * (stroke.x + 0.5 * stroke.y);
    s.rough *= 1.0 - 0.12 * hand * stroke.y;
  }
  // And it dries uneven, a thumb's breadth high here and low there: where a lamp stands close over a wall, that is what one sees of its paint from across the room.
  lean += 0.036 * roll * grainy * (1.0 - 0.7 * near_) * (texture(uPlaster, q / 2.3 + 0.41 * side).rg - 0.5);
  // No wall is plane: over a metre or two it swells by a millimetre or two, more so where the roller was full. That is what the edge of a lamp's pool shows from across the room.
  lean += (0.010 + 0.015 * full) * (textureLod(uPlaster, q.yx / 7.3 + 0.23 * side, 3.0).ba - 0.5);
  if (near_ > 0.0) specked(s, q, side, uYears * near_, wide);
  s.n = n - lean.x * a - lean.y * b;
  s.tone *= 1.0 - 0.008 * brushed * roll;
  s.rough *= 1.0 - 0.04 * brushed * roll + 0.05 * laid * roll;
  // Relief too fine for a dot to show still spreads what the paint mirrors.
  float lost = 0.019 * stipple * smoothstep(0.0003, 0.003, wide), dull = s.rough * s.rough;
  s.rough = sqrt(sqrt(dull * dull + 2.0 * lost * lost));

  if (over) {
    // Where it meets the walls the filler has cracked by a hair's breadth, here and there and not all along.
    if (corner < 0.004 + wide && p.y > uHigh.y - 0.001) s.tone *= 1.0 - 0.5 * (1.0 - smoothstep(0.3 * wide, 0.0015 + wide, corner)) * min(1.0, 0.0015 / max(wide, 0.0015)) * smoothstep(-0.02, 0.08, texture(uPlaster, vec2(p.x + p.z, 0.37) / 3.1).a - 0.5);
    s.n = normalize(s.n);
    lidded(s, p, wide);
    return;
  }
  // The corner itself is filled, and round by a millimetre, more here and less there. Only from close by is that a line: from further off it is told by the light alone, which falls off towards it.
  if (corner < 0.004 + 1.2 * wide) {
    float reach = max(0.0014, 1.2 * wide), turned = (1.0 - smoothstep(0.35 * reach, reach, corner)) * min(1.0, 0.0014 / reach);
    s.n += (0.28 + 0.22 * laid) * turned * to;
    s.rough *= 1.0 - 0.15 * turned;
  }
  // Under the ledge no light comes into the joint: in photographs a line as fine as a hair, and the moulding looks nailed on because of it. It is the wall's: the moulding's own front begins as high.
  if (stuff == ${id("wall")}) s.tone *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, max(0.003, 0.7 * wide), crease)) * min(1.0, 0.003 / max(wide, 0.003)) * (0.7 + 0.6 * laid);
  // A metal bead lies under the filler at the edge of an opening: it is dead straight, and round by three millimetres. Near by that is a soft line, a little darker where it turns away and lighter
  // where the light lies along it, which comes and goes with the paint on it: without it a wall was cut off like paper. From across the room it is no line at all. At the edge itself both its
  // faces look the same way, half round, and have the same light.
  // Knocks it has one to three in all, a hazelnut long, where cases and trolleys go by between ankle and hip. A row of small dabs all the way down was taken for a torn picture.
  if (door < 0.1) {
    float far = max(0.003, wide), eased = 0.003 / far * smoothstep(far, 0.0, door), k = p.y / 0.3, luck = fract(0.618 * (floor(k) + 5.0 * floor(p.x + p.z)));
    s.n += eased * out_;
    s.tone *= 1.0 + eased * (0.22 + 0.9 * near_ * (textureLod(uPlaster, vec2(p.x + p.y + p.z, 0.37) / 1.9, 3.0).a - 0.5));
    // What shows there is the filler, but on a dark wall never much paler than the paint: in the sun it would be a white dash.
    vec2 knock = vec2(330.0 * door, 60.0 * (fract(k) - luck - 0.1)) * (0.7 + luck);
    if (luck < 0.7 && k < 3.0) s.tone = mix(s.tone, min(vec3(0.4), 1.5 * s.tone), 0.6 * uYears * eased * smoothstep(1.2, 0.5, length(knock) + 0.2 * sin(5.0 * knock.y + knock.x)));
  }
  // Hands and bags leave a breath of grey beside an opening, up to where an elbow is, and dark paint shining.
  if (door < 9.0) {
    float above = max(p.y - 1.0, 0.0), hands = uYears * exp(-door / 0.06 - 14.0 * above * above) * (0.4 + 6.0 * abs(cloud.x));
    s.rough *= 1.0 - 0.30 * hands * (1.0 - s.tone.g);
    s.tone *= 1.0 - 0.07 * hands;
  }
  // The foot of a wall is where mops and shoes come: a breath darker.
  s.tone *= 1.0 - uYears * ((0.03 + 0.05 * abs(cloud.y)) * exp(-p.y / 0.09) + (0.012 + 0.016 * full) * exp(-p.y / 0.5));
  // Over the skirting it is a little in the shade of the filler there.
  if (!(LINED && jamb)) s.tone *= 1.0 - 0.25 * line(p.y - SKIRT_HIGH, 0.002, thin.y);
  vec4 run = uMarks[${MARKS} + int(side > 14.5)];  // the further room's sides are told by 15 and more (onWall)
  vec3 off = p - run.xyz;
  if (abs(dot(off, n)) + 0.2 * abs(dot(off, a)) < 0.012 && off.y > 0.0 && p.y < uHigh.y - ${f(LEDGE.under + LEDGE.thick)}) loose(s, normalize(uEye - p), n, a, vec2(dot(off, a), off.y), run.w, wide);
  s.n = normalize(s.n);
}
// White plastic: sockets, a switch, a small box with a window, the sign over the service door, and the detector on the ceiling; and a door's handle and hinges, of satin steel. at: from the plate's middle,
// ten metres off for each kind (fittings in solid.ts). This is what a ray needs to know of them.
void plateFace(inout Face s, vec2 at, float wide) {
  float kind = floor(at.x / 10.0 + 0.5);
  vec2 q = at - vec2(10.0 * kind, 0.0);
  // The hatch to the pipes is painted with the wall.
  if (kind < 0.0) s.tone = uTone[${id("wall")}].rgb;
  else if (kind == 1.0) s.tone *= 0.65 + 0.35 * edge(length(vec2(abs(q.x) - 0.0355, q.y)) - 0.0195, wide);
  else if (kind == 4.0) s.tone = mix(s.tone, vec3(0.012, 0.19, 0.075), edge(within(q, vec2(0.147, 0.072)), wide) * (0.35 + 0.65 * edge(abs(abs(q.x) - 0.07) - 0.018, 0.012 + wide)));
  else if (kind >= ${f(LEVER)}) { s.tone = vec3(0.045, 0.043, 0.040); s.f0 = 0.54; s.rough = 0.26; }
}
void plateNear(inout Face s, vec3 p, vec3 n, vec2 at, float wide) {
  float kind = floor(at.x / 10.0 + 0.5), blur = max(0.0004, 0.7 * wide);
  vec2 q = at - vec2(10.0 * kind, 0.0);
  if (kind < 0.0) {
    // A lid of sheet steel in its frame, painted over with the wall, more than once by now, and a round lock for a square key.
    vec2 lock = q - vec2(${f(HATCH.half[0] - 0.039)}, 0.0);
    float round_ = length(lock);
    s = Face(uTone[${id("wall")}].rgb, uTone[${id("wall")}].a, uFine[${id("wall")}].x, n);
    known(s);
    s.tone *= (1.0 - 0.62 * line(within(q, vec2(${f(HATCH.half[0] - 0.0145)}, ${f(HATCH.half[1] - 0.0145)})), 0.0016, blur)) * (1.0 - 0.35 * line(round_ - 0.0115, 0.0008, blur) - 0.85 * (1.0 - edge(max(abs(lock.x), abs(lock.y)) - 0.0035, blur)));
    s.n = normalize(n - 35.0 * between(round_, vec2(0.0085, 0.0112), blur) * (vec3(n.z, 0.0, -n.x) * lock.x + vec3(0.0, lock.y, 0.0)));
    return;
  }
  if (kind >= ${f(LEVER)}) {
    // Between the three rounds of a hinge there is a dark gap, and each has its two edges eased.
    float to = p.y - ${f(LEAF.high / 2)}, on = abs(to) - ${f(LEAF.high / 2 - PIN.from)}, gap = abs(on) - 0.0185, dark = abs(gap) - 0.0009;
    if (kind > ${f(LEVER)}) s.n.y -= 0.6 * sign(gap * on * to) * (1.0 - smoothstep(0.0009, 0.0026 + 0.5 * wide, abs(gap)));
    if (kind == ${f(LEVER)} && q.y < 0.5) {
      // One of the two round plates under the handle, its edge turned round. The lower one holds the lock: a round of steel over a slimmer foot, with a slit, and a dark line about it.
      bool lower = q.y < ${f(-HANDLE.lock / 2)};
      if (lower) q.y += ${f(HANDLE.lock)};
      float lock = min(length(q - vec2(0.0, 0.006)) - 0.0085, max(abs(q.x) - 0.005, abs(q.y + 0.0055) - 0.0115));
      dark = lower ? min(abs(lock) - 0.0003, max(abs(q.x) - 0.0008, abs(q.y - 0.0055) - 0.0042)) : 1.0;
      if (lower) s.f0 -= 0.14 * (1.0 - edge(lock, blur));
      s.n = normalize(n + (vec3(n.z, 0.0, -n.x) * q.x + vec3(0.0, q.y, 0.0)) * smoothstep(${f(HANDLE.plate - 0.002)} - wide, ${f(HANDLE.plate)}, length(q)) * 38.0);
    }
    s.f0 *= 1.0 - 0.9 * (1.0 - edge(dark, blur)) * min(1.0, 0.0018 / max(wide, 0.0018));
    return;
  }
  s = Face(uTone[${id("plate")}].rgb, uTone[${id("plate")}].a, uFine[${id("plate")}].x, n);
  float high = uHigh.y;
#ifdef SLATS
  if (p.z < uDoor.z && p.z > uDoor.w) high = uDoor.y + ${f(PROUD + JAMB.lid)};  // one hangs in the passage, too
#endif
  // How far aside one looks for each metre in: what lies deeper is seen shifted by it.
  vec3 V = normalize(uEye - p);
  vec2 slant = vec2(dot(V, vec3(n.z, 0.0, -n.x)), V.y) / max(dot(V, n), 0.15);
  if (kind == 1.0) {
    // Two sockets in one frame, each a round well with its two holes, a screw between them and the springs of its earth above and under. In some frames
    // one of the two is for data: two small dark openings.
    bool data = q.x > 0.0 && fract(1.1 * (dot(p, vec3(n.z, 0.0, -n.x)) - q.x) + 0.1) < 0.5;
    q.x = abs(q.x) - 0.0355;
    slant.x *= sign(at.x - 10.0);
    s.tone *= 1.0 - 0.45 * between(within(q, vec2(0.0275)), vec2(-0.0007, 0.0), blur) * min(1.0, 0.0007 / max(wide, 0.0007));
    float well = length(q);
    if (data) s.tone *= 1.0 - 0.93 * edge(within(vec2(abs(q.x) - 0.0115, q.y + 0.004), vec2(0.0065, 0.0055)), blur);
    else if (well < 0.0205 + wide) {
      vec2 low = q - 0.0125 * slant;
      float deep = 1.0 - edge(length(low) - 0.0188, blur), up = q.y / 0.0195;
      // Light comes from over it: the upper side of the well is in its own shadow, and that falls on the floor of it.
      float shade = mix(0.62 - 0.34 * up, 0.80 - 0.42 * smoothstep(-0.006, 0.017, low.y), deep);
      float hole = 1.0 - edge(length(vec2(abs(low.x) - 0.0095, low.y)) - 0.0025, blur), screw = 1.0 - edge(length(low) - 0.0032, blur);
      shade *= 1.0 - deep * (0.92 * hole + screw * (0.35 + 0.5 * (1.0 - edge(abs(low.x + low.y) - 0.0006, blur))));
      vec3 inner = mix(s.tone * shade, vec3(0.30, 0.29, 0.27) * shade, deep * step(abs(low.x), 0.0022) * step(0.0135, abs(low.y)));
      s.tone = mix(inner, s.tone, edge(well - 0.0195, blur));
      s.rough = mix(0.5, s.rough, edge(well - 0.0195, blur));
      s.n = normalize(s.n - 0.6 * between(well, vec2(0.0190, 0.0204), blur) * (vec3(n.z, 0.0, -n.x) * q.x * sign(at.x - 10.0) + vec3(0.0, q.y, 0.0)) / max(well, 0.001));
    }
  } else if (kind == 2.0) {
    // A switch: its rocker stands in a frame, pressed in at one end.
    float rocker = within(q, vec2(0.0275));
    s.tone *= 1.0 - 0.55 * between(rocker, vec2(-0.0008, 0.0), blur) * min(1.0, 0.0008 / max(wide, 0.0008));
    if (rocker > 0.0) s.n = normalize(n + vec3(0.0, 0.07 + 0.35 * (1.0 - edge(rocker - 0.001, blur)) * sign(q.y), 0.0));
  } else if (kind == 3.0) {
    // A window of grey glass with dark figures, and slots under it for the air.
    vec2 m = q - vec2(0.0, 0.0105);
    float glass = within(m, vec2(0.040, 0.0205));
    s.tone *= mix(vec3(1.0), vec3(0.47, 0.51, 0.45), edge(glass, blur)) * (1.0 - 0.5 * between(glass, vec2(-0.0009, 0.0), blur) * min(1.0, 0.0009 / max(wide, 0.0009)));
    s.rough = mix(s.rough, 0.08, edge(glass, blur));
    // Two figures for how warm it is, two for how damp, each of seven bars, some of them lit.
    vec2 w = m / 0.0044;
    w.x = sign(w.x) * max(abs(w.x) - 1.1, 0.0);
    float k = clamp(floor(w.x / 3.0 + 2.0), 0.0, 3.0);
    vec2 g = vec2(w.x - 3.0 * (k - 1.5) + 0.12 * w.y, w.y);
    int bars = k < 0.5 ? 79 : k < 1.5 ? 80 : k < 2.5 ? 114 : 127, lying = int(clamp(floor(g.y / 1.8 + 1.5), 0.0, 2.0)), standing = 3 + (g.x > 0.0 ? 1 : 0) + (g.y > 0.0 ? 2 : 0);
    float thin = blur / 0.0044, flat_ = max(abs(g.x) - 0.75, abs(g.y - 1.8 * float(lying - 1)) - 0.2), tall = max(abs(abs(g.x) - 1.0) - 0.2, abs(abs(g.y) - 0.9) - 0.65);
    s.tone *= 1.0 - 0.75 * max((1.0 - edge(flat_, thin)) * float((bars >> lying) & 1), (1.0 - edge(tall, thin)) * float((bars >> standing) & 1));
    for (int i = 0; i < 4; i++) s.tone *= 1.0 - 0.7 * (1.0 - edge(abs(q.y + 0.0215 + 0.0045 * float(i)) - 0.0008, blur)) * step(abs(q.x), 0.026) * min(1.0, 0.0016 / max(wide, 0.0016));
  } else if (kind == 4.0) {
    // The sign over a door, drawn by us after ISO 7010 (E002): someone running to the right through a door, and an arrow down to it. White on green, and green where they are in the door.
    // It has hung there for ten years: the plastic of its box has yellowed, and its picture was stuck on by eye.
    if (q.x < -1.0) s.tone *= vec3(1.0, 0.975, 0.88);
    q += vec2(0.0008, -0.0006) + 0.007 * vec2(-q.y, q.x);
    vec2 m = 100.0 * q + vec2(6.8, 0.0), a = 100.0 * q - vec2(7.2, 0.0);
    float soft = 100.0 * blur, one = length(m - vec2(1.5, 3.9)) - 1.0;
    one = min(one, limb(m, vec2(0.9, 2.0), vec2(-0.3, -0.7), 0.95));
    one = min(one, min(limb(m, vec2(1.0, 2.2), vec2(3.0, 0.8), 0.42), limb(m, vec2(3.0, 0.8), vec2(4.1, 1.9), 0.4)));
    one = min(one, min(limb(m, vec2(0.7, 2.4), vec2(-2.0, 2.1), 0.42), limb(m, vec2(-2.0, 2.1), vec2(-2.9, 0.3), 0.4)));
    one = min(one, min(limb(m, vec2(-0.1, -1.0), vec2(2.3, -1.9), 0.58), limb(m, vec2(2.3, -1.9), vec2(1.7, -5.0), 0.5)));
    one = min(one, min(limb(m, vec2(-0.4, -1.0), vec2(-1.6, -3.4), 0.58), limb(m, vec2(-1.6, -3.4), vec2(-4.5, -3.8), 0.5)));
    float man = 1.0 - edge(one, soft), door = edge(within(m - vec2(1.7, 0.1), vec2(3.0, 5.7)), soft);
    // The arrow as the norm has it: its two wings swept up to half its height.
    a.x = abs(a.x);
    float arrow = min(max(a.x - 0.8, max(a.y - 4.6, -3.7 - a.y)), max(0.64 * abs(a.y + 3.7 - 1.2 * a.x) - 0.72, a.x - 3.5));
    float white = max(man + door - 2.0 * man * door, 1.0 - edge(arrow, soft));
    s.tone = mix(s.tone, vec3(0.012, 0.19, 0.075), (1.0 - 0.94 * white) * edge(within(q, vec2(0.147, 0.072)), blur));
  } else if (p.y > high - 0.05 && abs(n.y) < 0.5) {
    // Round a detector runs the grating the air goes in by.
    float down = high - p.y;
    s.tone *= 1.0 - 0.8 * between(down, vec2(0.0195, 0.0275), blur) * mix(0.75, step(0.28, fract(at.x * 171.0)), smoothstep(0.003, 0.001, wide));
  }
  // Plastic is a little cloudy, and dust lies on what faces up.
  s.rough *= 0.8 + 0.4 * texture(uPlaster, 4.0 * at).b;
}
`;
/** What the stored light is on a surface with relief, as code for the shader's main: only what is painted, screwed to a wall or a profile of steel has any to speak of. */
export const RELIEF_STUFFS = is("wall", "ceiling", "plate", "steel");
