// Oak and lacquer: frames, the passage's slats and panels, the benches (D1080). Part of `photo-shaders.ts`.

import { PANEL_WIDTH, SEAT_HIGH } from "../options";
import { BENCH, JOINT, LEAF, SAWN, SLAT } from "../solid";
import { f, id } from "./words";

/** Half of what one plank of a bench measures, across it, through it and along it; how far it is from one plank's middle to the next, and how high the middle of all of them lies. */
export const PLANK = (() => {
  const wide = (2 * BENCH.half[0] - (BENCH.planks - 1) * BENCH.air) / BENCH.planks;
  return { half: [wide / 2, BENCH.thick / 2, BENCH.half[1]], each: wide + BENCH.air, high: SEAT_HIGH + 0.025 - BENCH.thick / 2 };
})();

export const WOOD = /* glsl */ `
// Oak's pores: short dark strokes along the grain, in bands, finer than the scan holds them. at: along the grain and across it. Seen from further off they are gone, and the wood is as light as it was.
float pores(vec2 at, float seed, float wide) {
  float much = 1.0 - smoothstep(0.00035, 0.0012, wide);
  if (much <= 0.0) return 1.0;
  float band = field(vec2(at.x * 4.0, at.y * 170.0), seed), dash = field(vec2(at.x * 190.0, at.y * 2300.0), seed + 5.0);
  return 1.0 + much * (0.03 - 0.42 * smoothstep(0.58, 0.82, dash) * smoothstep(0.35, 0.65, band));
}
void frameFace(inout Face s, int stuff, vec2 at, float wide, bool near) {
  // Oak bars seen in a mirror; those looked at are told where each bar's grain runs (main).
  if (!near && uTone[stuff].r > 0.99) s.tone *= textureLod(uOak, at.xy / 1.1, max(log2(max(wide / 1.1 * 1024.0, 1e-4)), 2.0)).rgb;
}
uniform vec4 uLining;                // the passage's slats: the first one's middle, half the passage's width, its height, and how many there are
// Each slat was sawn from a board of its own: a little lighter or darker, redder or greyer than the next. k: which it is. lies: to the right (1), to the left (2) or overhead (3).
vec3 ownOak(float k, uint lies, out vec2 own) {
  own = chance(uvec2(uint(k + 4000.0), lies));
  return (0.91 + 0.18 * own.x) * mix(vec3(1.02, 1.0, 0.97), vec3(0.985, 1.0, 1.025), own.y);
}
uint lining(vec3 p) { return p.y > uDoor.y - 0.01 ? 3u : p.x > 0.0 ? 1u : 2u; }
// The same seen from so far that its breadth is one dot of the scan. along: how far up the slat, or across the passage.
vec3 oakAfar(float k, uint lies, float along) {
  vec2 own;
  float place = ${f(SAWN.each)} * k + (lies == 3u ? ${f(SAWN.over)} : lies == 1u ? ${f(SAWN.right)} : 0.0);
  return ownOak(k, lies, own) * textureLod(uOak, vec2(${f(SAWN.across)} * place + ${f(SLAT.wide / 2)}, place + along) / 1.4, 4.6).rgb;
}
void slatFace(inout Face s, vec3 p, vec2 at, float wide, bool near) {
  vec3 a = near ? texture(uOak, at.yx / 1.4).rgb : textureLod(uOak, at.yx / 1.4, max(log2(max(wide / 1.4 * 1024.0, 1e-4)), 0.0)).rgb;
  vec2 own;
  s.tone *= a * ownOak(floor((p.z - uLining.x) / ${f(SLAT.wide + SLAT.gap)} + 0.5), lining(p), own);
  if (near) s.tone *= pores(at, 40.0 * own.x, wide);
  s.rough *= mix(0.8, 1.25, 1.0 - a.r) * (0.92 + 0.16 * own.y);
}
// Where a place is on the bench nearest to it: across the seat, over the floor and along the seat, from the bench's middle. which: the bench.
vec3 onBench(vec3 p, out float which) {
  vec3 at = vec3(1e4);
  which = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 off = p.xz - uStands[i].xy, to = uStands[i].zw / ${f(BENCH.loops)};
    vec3 here = vec3(dot(off, vec2(to.y, -to.x)), p.y, dot(off, to));
    if (dot(here.xz, here.xz) < dot(at.xz, at.xz)) { at = here; which = float(i); }
  }
  return at;
}
// Which plank of a bench a place is on, all planks of a room counted through, and where on that: from its middle across it, up and along.
vec3 onPlank(vec3 p, out float which) {
  vec3 at = onBench(p, which);
  float k = clamp(floor(at.x / ${f(PLANK.each)} + 0.5), -1.0, 1.0);
  which = 3.0 * which + k + 1.0;
  return at - vec3(k * ${f(PLANK.each)}, ${f(PLANK.high)}, 0.0);
}
// Whether what faces n there is one of its two ends.
bool cutAcross(vec3 n, float which) { return abs(dot(n.xz, uStands[int(which / 3.0)].zw)) > ${f(BENCH.loops / 2)}; }
// How far a place on a plank is from its knot, across it and along: every other one has one. own: its two chance numbers.
vec2 knotBy(vec3 q, vec2 own) { return fract(own.x * 13.7) < 0.5 ? vec2(9.0) : q.xz - vec2(0.07 * (fract(own.y * 5.3) - 0.5), 0.9 * (own.y - 0.5)); }
// A seat's planks, each sawn from a board of its own: its tone and its grain go on over its edges, and where it is cut across it is darker, as all wood is.
void seatFace(inout Face s, vec3 p, vec3 n, float wide, bool near) {
  float which;
  vec3 q = onPlank(p, which);
  vec2 own = specks(vec2(which, 3.0), 7), at = vec2(0.53 + 0.41 * which + (q.x + (n.y > 0.5 ? 0.0 : sign(q.x) * (${f(PLANK.half[1])} - q.y))) / 1.4, q.z / 1.65 + own.x), by = knotBy(q, own);
  // The grain runs round a knot.
  at.x -= 0.7 * by.x * exp(-dot(by * vec2(45.0, 14.0), by * vec2(45.0, 14.0))) / 1.4;
  vec3 a = cutAcross(n, which) ? vec3(0.158, 0.103, 0.062) : near ? texture(uOak, at).rgb : textureLod(uOak, at, max(log2(max(wide / 1.4 * 1024.0, 1e-4)), 0.0)).rgb;
  s.tone *= a * (0.77 + 0.44 * own.x) * mix(vec3(1.03, 1.0, 0.95), vec3(0.97, 1.0, 1.05), own.y);
  s.rough *= mix(0.8, 1.25, 1.0 - a.r);
}
// What years have left on a bench. Told where it is looked at, not where a ray meets it. Its chance is the plaster's picture, laid wide or narrow: one look at it is a tenth of a field.
void seatNear(inout Face s, vec3 p, vec3 n, float wide) {
  float which;
  vec3 q = onPlank(p, which), in_ = vec3(${f(PLANK.half[0])}, ${f(PLANK.half[1])}, ${f(PLANK.half[2])}) - abs(q);
  vec2 own = specks(vec2(which, 3.0), 7), luck = specks(vec2(which, q.z > 0.0 ? 8.0 : 9.0), 7), to = uStands[int(which / 3.0)].zw / ${f(BENCH.loops)}, on = vec2(q.z + 1.7 * which, q.x + 0.7 * q.y);
  vec3 across = vec3(to.y, 0.0, -to.x), along = vec3(to.x, 0.0, to.y);
  // Where in the tree its heart lay: under the plank or over it, and a little aside.
  float side = own.y > 0.5 ? 1.0 : -1.0, from = 0.08 * (luck.x - 0.5), runs = 1.0, aside = 1.0;
  if (cutAcross(n, which)) {
    // The years' rings: each begins with a row of open pores, dark, and ends dense and pale. Across them run the rays, paler still.
    vec2 heart = vec2(0.1 * (own.x - 0.5), side * (0.045 + 0.05 * own.y)), c = q.xy - heart, w = normalize(vec2(from, ${f(PLANK.half[1])}) - heart);
    float r = length(c), ring = fract(r / (0.0032 + 0.0024 * own.x) + 2.2 * textureLod(uPlaster, c / 2.4 + own, 2.0).b), fine = 1.0 - smoothstep(0.0010, 0.0030, wide);
    s.tone *= 1.0 + fine * (0.17 - 0.62 * exp(-3.5 * ring) * smoothstep(0.0, 0.1, ring) + 0.9 * max(texture(uPlaster, vec2(atan(c.x, c.y) * 0.32, r * 0.4)).g - 0.55, 0.0));
    s.rough = 0.6;
    in_.z = 9.0;
    aside = abs(w.x * c.y - w.y * c.x);
    runs = in_.y / (0.006 + 0.016 * luck.y);
  } else if (n.y > 0.5) {
    // Where people sit the oil is worn off: greyer there, and dull.
    float sat = smoothstep(0.78, 0.22, abs(q.z + 0.16 * (own.x - 0.5))) * clamp(0.75 + 2.2 * (texture(uPlaster, on * vec2(0.02, 0.22)).r - 0.5), 0.2, 1.2);
    s.tone *= mix(vec3(1.0), vec3(0.85, 0.875, 0.915), sat);
    s.rough *= 1.0 + 0.35 * sat;
    // No plank stays flat or lies quite level: each is a little hollow or round, and leans its own way.
    s.n += across * (0.17 * side * q.x + 0.008 * (own.x - 0.5)) + 0.005 * (luck.y - 0.5) * along;
    s.tone *= 1.0 + 0.22 * mark(on, vec2(0.23, 0.11), 0.45, 30, 0.0006, wide);
    // Its knot, and over each loop the two plugs of oak that close the holes of its screws: end grain of another board, with a dark line round it.
    vec2 by = knotBy(q, own), plug = vec2(abs(q.x) - 0.032, abs(q.z) - ${f(BENCH.loops)});
    float ring_ = length(by / vec2(0.8, 1.25)), round_ = length(plug) - 0.0065;
    s.tone *= 1.0 - 0.62 * (1.0 - smoothstep(0.004, 0.011, ring_ + 0.006 * (texture(uPlaster, on * 0.9).r - 0.5))) - 0.22 * exp(-ring_ / 0.016) * (0.5 + 0.5 * sin(ring_ * 2100.0)) * (1.0 - smoothstep(0.001, 0.003, wide));
    s.tone *= round_ < 0.0 ? 0.70 + 0.35 * fract(which * 0.37 + step(0.0, q.x) * 0.53 + step(0.0, q.z) * 0.29) : 1.0;
    s.tone *= 1.0 - 0.6 * (1.0 - smoothstep(0.0002, 0.0005 + wide, abs(round_))) * min(1.0, 0.0008 / max(wide, 0.0008));
    // Here and there something hard fell on it.
    vec2 cell = on / vec2(0.19, 0.09), lot = specks(cell, 40), off = (fract(cell) - 0.2 - 0.6 * fract(lot * 57.0)) * vec2(0.19, 0.09) / (0.0022 + 0.003 * lot.y);
    float hit = lot.x < 0.35 ? exp(-dot(off, off)) * (1.0 - smoothstep(0.002, 0.005, wide)) : 0.0;
    s.n += 0.55 * hit * (off.y * across + off.x * along);
    s.tone *= 1.0 - 0.16 * hit;
    in_.y = 9.0;
    aside = abs(q.x - from - 0.010 * (textureLod(uPlaster, on * vec2(0.09, 0.0), 2.0).r - 0.5));
    runs = in_.z / (0.03 + 0.09 * luck.y);
  } else in_.x = 9.0;
  // Its pores are finer than the scan holds them: short strokes along the grain.
  if (in_.z < 9.0) s.tone *= 1.0 + 0.55 * (texture(uPlaster, on * vec2(0.55, 7.0)).r - 0.5);
  // Drying it has split from its ends, along the grain and towards the heart.
  float thin = 0.0008 * (1.0 - runs);
  if (thin > 0.0 && luck.y > 0.25) s.tone *= 1.0 - 0.8 * (1.0 - smoothstep(0.5 * thin, thin + wide, aside)) * min(1.0, thin / max(wide, thin));
  // Hands, coats and shoes rub its edges pale, here more and there less, and chip them.
  float rim = min(in_.x, min(in_.y, in_.z)), band = 0.0015 + 0.010 * smoothstep(0.35, 0.75, texture(uPlaster, on * vec2(0.055, 0.16)).r);
  s.tone *= 1.0 + 0.30 * (1.0 - smoothstep(0.2 * band, max(band, wide), rim)) * min(1.0, band / max(wide, band));
  s.tone *= 1.0 - 0.35 * smoothstep(0.72, 0.80, texture(uPlaster, on * vec2(0.35, 0.2)).g) * (1.0 - smoothstep(0.0012, 0.0026 + wide, rim)) * min(1.0, 0.003 / max(wide, 0.003));
  s.n = normalize(s.n);
}
// Black lacquer sprayed on panels, each hung by itself: it mirrors as sharply as a piano, and like one never quite straight. at: along the passage and up, or across it and along.
void lacquerFace(inout Face s, vec3 p, vec3 n, vec2 at, float wide, bool near) {
  bool over = abs(n.y) > 0.5;
  vec2 q = over ? at.yx : at;
  float panel = floor(q.x / ${f(PANEL_WIDTH)}), in_ = q.x - panel * ${f(PANEL_WIDTH)}, side = over ? 3.0 : n.x > 0.0 ? 1.0 : 2.0;
  float seam = min(in_, ${f(PANEL_WIDTH)} - in_);
  vec3 a = over ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 0.0, -n.x), b = over ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  // Seen along the passage a dot covers far more of a panel than its breadth: a joint is told by that, or it breaks up into dashes.
  vec3 V = normalize(uEye - p);
  float slant = V.z / max(dot(V, n), 0.02), covers = near ? wide * sqrt(1.0 + slant * slant) : wide;
  // No two of them hang in one plane, and each is a little hollow: a line mirrored in them steps at every joint.
  vec2 hung = chance(uvec2(uint(panel + 8.0), uint(side))) - 0.5, lean = vec2(0.0022, 0.0016) * hung + vec2(0.0012 * (in_ / ${f(PANEL_WIDTH)} - 0.5), 0.0);
  if (near) {
    // The skin of sprayed and polished lacquer: waves of a finger's breadth and less, a thousandth of a millimetre high, over broader ones.
    lean += 0.0006 * (texture(uPlaster, q / 1.75 + 0.29 * side).rg - 0.5) + 0.0035 * (texture(uPlaster, q / 4.3 + 0.13 * side).ba - 0.5);
    // The edges at a joint are eased, and close by they catch a line of light.
    lean.x += sign(in_ - ${f(PANEL_WIDTH / 2)}) * 0.4 * (1.0 - smoothstep(0.0006, 0.002, seam)) * (1.0 - smoothstep(0.0006, 0.0016, covers));
  }
  s.n = normalize(n + lean.x * a + lean.y * b);
  // Between two panels is nothing but dark. A dot that has a share of it mirrors that much less, but as sharply as ever (main() reads its share off the tone):
  // dulled by a trace it would lose its picture on the move, and leave a black dash.
  float gap = (1.0 - smoothstep(0.0006, 0.0006 + max(0.0006, covers), seam)) * min(1.0, 0.0012 / max(covers, 0.0012));
  s.tone *= 1.0 - gap;
  if (!near) s.f0 *= 1.0 - gap;
}
// The loops a bench stands on: flat steel tube, painted black with powder, on strips of felt.
void steelFace(inout Face s, vec3 p) {
  if (p.y < ${f(BENCH.felt - 0.0002)}) { s.tone = vec3(0.045, 0.04, 0.035); s.rough = 1.0; s.f0 = 0.0; }
}
void steelNear(inout Face s, vec3 p, vec3 n, float wide) {
  if (p.y < ${f(BENCH.felt - 0.0002)}) return;
  float which;
  vec3 q = onBench(p, which);
  vec2 to = uStands[int(which)].zw / ${f(BENCH.loops)}, on = vec2(q.z + q.x, q.y + 0.7 * q.x);
  vec3 across = vec3(to.y, 0.0, -to.x), up = vec3(0.0, 1.0, 0.0);
  bool top = n.y > 0.5;
  // Such paint has a skin like an orange's.
  vec2 skin = top ? vec2(0.0) : 0.07 * (texture(uPlaster, on / 0.33).rg - 0.5);
  s.n += skin.x * vec3(to.x, 0.0, to.y) + skin.y * up;
  // In the corners of a loop lies the seam it is welded with.
  float in_ = ${f(BENCH.out - BENCH.tube)} - abs(q.x), low = q.y - ${f(BENCH.felt + BENCH.tube)}, far = top ? in_ : min(low, ${f(PLANK.high - PLANK.half[1] - BENCH.plate)} - q.y);
  if (in_ > -0.001 && abs(dot(n.xz, to)) < 0.5) s.n += (0.5 + texture(uPlaster, q.zz * 1.4).r) * (1.0 - smoothstep(0.001, 0.0045, far)) * min(1.0, 0.004 / max(wide, 0.004)) * (top ? -sign(q.x) * across : low < 0.1 ? up : -up);
  // Shoes and mops scuff it near the floor, and dust lies on what faces up.
  float scuffed = smoothstep(0.62, 0.85, texture(uPlaster, vec2(q.z + q.x, top ? q.x - q.z : q.y) * vec2(0.45, 2.2)).r) * exp(-q.y / 0.05), dust = top ? 0.22 + 0.3 * (texture(uPlaster, q.xz * 0.15).g - 0.5) : 0.04;
  s.tone = mix(s.tone, vec3(0.13, 0.122, 0.112), min(0.45 * scuffed + 0.5 * dust, 1.0));
  s.rough = min(s.rough * (0.8 + 0.4 * texture(uPlaster, on * 0.05).r) + 0.3 * scuffed + 0.3 * dust, 0.9);
  s.n = normalize(s.n);
}
// What stands on the floor keeps light from it. The sheet of light has a sample every centimetre: it knows the wide shade of a seat, but not the last finger's breadth beside the
// steel, nor that under it, where strips of felt hold it a hair off the floor, there is all but no light. That dark line is what a bench stands on. How much of the sheet's light is left, as a
// far finer one has it, and less than that by as much as dust and the camera take: in lamplight, which comes in under a seat from every wall, the eye would miss the bench's own shade.
float standing(vec3 p, float wide) {
  float which, soft = uRest > 0.5 ? 0.012 : max(0.012, 0.7 * wide);
  vec3 at = onBench(p, which);
  vec2 off = vec2(abs(at.x) - ${f(BENCH.out)}, abs(abs(at.z) - ${f(BENCH.loops)}) - ${f(BENCH.broad / 2)});
  float far = length(max(off, 0.0));
  // How much of all that is overhead the seat takes from there.
  vec4 rims = vec4(at.xz + vec2(${f(BENCH.half[0])}, ${f(BENCH.half[1])}), at.xz - vec2(${f(BENCH.half[0])}, ${f(BENCH.half[1])}));
  rims /= sqrt(rims * rims + ${f((PLANK.high - PLANK.half[1]) ** 2)});
  float over = 0.25 * (rims.x - rims.z) * (rims.y - rims.w);
  return (1.0 - 0.50 * exp(-far / soft) * 0.012 / soft) * (1.0 - 0.38 * exp(-far / 0.050)) * exp(min(max(off.x, off.y), 0.0) / 0.0045) * (1.0 - (uSunLit.g > 0.0 ? 0.15 : 0.70) * over);
}
// The joint at the foot of a wall. At its back is a strip of metal, grey, which has some light from the room before it, the less the higher up. On its floor lies dust, here a finger's
// breadth high and there none, and the floor itself rises and falls: so the line is nowhere quite like it is a step further on. A ray finds no more than what all that is on the whole.
void gapFace(inout Face s, vec3 p) { s.tone = vec3(0.112, 0.108, 0.101) * uTone[${id("wall")}].g * exp(-p.y / 0.009) + 0.016; }
// deep: how far in on the floor of the joint a place lies; less than nothing at its back.
void gapNear(inout Face s, vec3 p, float deep, float wide) {
  // Under the service door it is the dark of a store room.
  vec2 on;
  if (atDoor(p, on) < 0.03 && abs(on.x) < ${f(LEAF.wide / 2 + 0.01)}) { s.tone = vec3(0.004); return; }
  // The floor goes on into it and loses its light on the way. What no broom reaches lies at its back.
  if (deep > -0.5) {
    float lies = smoothstep(0.35, 0.9, deep / ${f(JOINT.deep)} + 0.9 * (texture(uPlaster, vec2(p.x + p.z, deep) / 0.7).r - 0.5) + 0.8 * (textureLod(uPlaster, vec2((p.x + p.z) / 5.0, 0.3), 1.0).b - 0.5));
    s.tone = mix(uTone[${id("floor")}].rgb, vec3(0.20, 0.192, 0.178) * min(1.0, dot(uTone[${id("floor")}].rgb, vec3(1.4))), 0.75 * lies) * (1.0 - 0.7 * deep / length(vec2(deep, ${f(JOINT.high)})));
    return;
  }
  // From afar it is of one tone, and dust is never paler than the floor it lies on: a dark one's edge would fray.
  float along = p.x + p.z, high = p.y - rises(along), soft = 0.0006 + 0.5 * wide, pale = min(1.0, dot(uTone[${id("floor")}].rgb, vec3(1.4)));
  float dust = 0.25 + 1.2 * (textureLod(uPlaster, vec2(along, p.y) / 0.9, max(log2(max(wide, 1e-5) * 1140.0), 0.0)).r - 0.5), drift = textureLod(uPlaster, vec2(along / 5.0, 0.3), 1.0).b;
  s.tone = vec3(0.145, 0.141, 0.134) * uTone[${id("wall")}].g * (0.8 + 0.8 * (drift - 0.5)) * exp(-max(high, 0.0) / 0.009)
    + vec3(0.12, 0.114, 0.105) * pale * (0.2 + 1.6 * dust) * exp(-max(high, 0.0) / (0.0012 + 0.009 * smoothstep(0.42, 0.72, drift))) + 0.010;
  // Now and then a crumb of plaster lies in it, or a ball of dust.
  vec2 luck = specks(vec2(along / 0.23, 1.0), 61);
  float aside = 0.23 * (fract(along / 0.23) - 0.5) - 0.14 * (luck.y - 0.5), size = 0.003 + 0.006 * fract(luck.y * 23.0);
  if (luck.x < 0.3) s.tone = mix(s.tone, vec3(0.24, 0.232, 0.215) * pale, 1.0 - edge(length(vec2(aside / (1.0 + 2.5 * fract(luck.y * 9.0)), high)) - size, soft));
  s.tone = mix(0.75 * uTone[${id("floor")}].rgb, s.tone, edge(high, soft));
}
`;
