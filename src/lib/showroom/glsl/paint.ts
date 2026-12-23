// Painted plaster, and the white plastic of what is screwed to it (D1080). Part of `photo-shaders.ts`.

import { MARKS } from "../marks";
import { RAIL_OFFSET } from "../options";
import { JOINT, LEAF, LEDGE, LEVER } from "../solid";
import { f, id } from "./words";

/** How far under the ceiling the strips lie that light it, and how far from their wall (`ledge` in `solid.ts`). */
const COVE = { under: LEDGE.under - 0.009, off: 0.04 };

export const PAINT = /* glsl */ `
uniform vec4 uDoor;                  // the opening to the passage: half its width, its height, and the two walls it is in (no width: there is none)

uniform vec4 uMarks[${MARKS}];         // what was mended on the walls (marks.ts): where the middle of each is, and its kind with a chance number of its own after the point
uniform vec4 uLeaf;                  // the service door: the middle of its leaf at the foot of its wall, and the way from there to its lever (leafNumbers; none: far off)

// How far inside that leaf a place is, less than nothing outside of it, and where on it: from its middle towards the lever, and over the floor.
float onLeaf(vec3 p, out vec2 at) {
  vec2 off = p.xz - uLeaf.xy;
  at = vec2(dot(off, uLeaf.zw), p.y);
  return abs(off.x * uLeaf.w - off.y * uLeaf.z) < 0.01 ? min(${f(LEAF.wide / 2)} - abs(at.x), ${f(LEAF.high)} - p.y) : -9.0;
}
// No floor is level: along a wall it rises into the joint at its foot by so many metres, in slow waves, so that the joint stands open by nine millimetres here and by all it was built with there.
// along: x and z of the place, added.
float rises(float along) { return 0.007 * smoothstep(0.36, 0.64, textureLod(uPlaster, vec2(along / 9.0, 0.83), 3.5).b); }
vec4 wallsAt(vec3 p) { return uDoor.x > 0.0 && p.z < uDoor.w + 0.07 ? uWalls[1] : uWalls[0]; }
// How far a place is from the four corners of its room, and the way the wall there faces: the nearest one.
float cornerAt(vec3 p, vec3 n, out vec3 to) {
  vec4 w = wallsAt(p), off = vec4(p.x - w.x, w.y - p.x, p.z - w.z, w.w - p.z);
  if (abs(n.x) > 0.5) off.xy = vec2(9.0);
  if (abs(n.z) > 0.5) off.zw = vec2(9.0);
  float d = min(min(off.x, off.y), min(off.z, off.w));
  to = d == off.x ? vec3(1.0, 0.0, 0.0) : d == off.y ? vec3(-1.0, 0.0, 0.0) : d == off.z ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 0.0, -1.0);
  return d;
}
// The stored light does not say where it comes from, and relief is nothing but light from one side. To a wall it comes from over it, as steeply as it
// comes out (reckoned from what the sheets hold), to the ceiling from the strips along its edges, so low that every unevenness shows.
vec3 comes(vec3 p, vec3 n, vec3 L) {
  vec4 w = wallsAt(p);
  if (n.y < -0.5 && p.y > uHigh.y - 0.01) {
    vec4 off = max(vec4(p.x - w.x, w.y - p.x, p.z - w.z, w.w - p.z) - ${f(COVE.off)}, 0.0), way = 1.3 * off / (off * off + ${f(COVE.under ** 2)}) / (1.0 + 0.25 * off);
    vec3 low = min(uStripLit.g / 60.0 / max(L.g, 1e-4), 3.0) * vec3(way.y - way.x, 0.0, way.w - way.z);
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
  int i = door && p.z < 0.5 * (uDoor.z + uDoor.w) ? 1 : 0;
  if (door && p.z < uDoor.z && p.z > uDoor.w) {
    // Out of the passage by one of its two ends.
    i = d.z > 0.0 ? 0 : 1;
    p += d * (((i == 0 ? uDoor.z : uDoor.w) - p.z) / d.z);
    if (abs(p.x) > uDoor.x || p.y < 0.0 || p.y > uDoor.y) return vec3(0.0);
  }
  vec4 w = uWalls[i], roof = uRoof[i];
  vec3 t = (vec3(d.x > 0.0 ? w.y : w.x, d.y > 0.0 ? uHigh.y : 0.0, d.z > 0.0 ? w.w : w.z) - p) / d;
  float far = min(t.x, min(t.y, t.z));
  bool low = far == t.y;
  vec3 q = p + d * far, n = low ? vec3(0.0, -sign(d.y), 0.0) : far == t.x ? vec3(-sign(d.x), 0.0, 0.0) : vec3(0.0, 0.0, -sign(d.z));
  float facing = dot(n, uSunWay);
  // What finds the opening to the other room goes on through it.
  if (facing <= 0.0 || door && !low && abs(q.x) < uDoor.x && q.y < uDoor.y && abs(q.z - (i == 0 ? uDoor.z : uDoor.w)) < 0.002) return vec3(0.0);
  vec2 at = q.xz + uSunWay.xz * (uHigh.x - q.y) / uSunWay.y - roof.xy, in_ = step(vec2(uRim.x - roof.z, uRim.z - roof.w), at) * step(at, vec2(roof.z - uRim.y, roof.w - uRim.w));
  // The bars are too thin for a blurred mirror to show: they only take their share.
  return uSunLit * facing * in_.x * in_.y * (1.0 - (uBars.y - uBars.x) / (2.0 * roof.z)) * (1.0 - (uBars.w - uBars.z) / uPanes[i]) * (low ? uTone[${id("floor")}].rgb : uTone[${id("wall")}].rgb + bleach(uTone[${id("wall")}].rgb));
}
// What a matt surface mirrors of the light around it, all blurred into one: a wall's faint bloom, stronger along it than straight on.
float bloom(float f0, float rough, float c) {
  vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a = min(r.x * r.x, exp2(-9.28 * c)) * r.x + r.y;
  return max(f0 * (r.z - 1.04 * a) + r.w + 1.04 * a, 0.0);
}

// What lies flush in a ceiling: the lids over its sprinklers, each round and with a shadow about it, and a hatch to what runs over it, that is no more than a line.
void lidded(inout Face s, vec3 p, float wide) {
  if (abs(p.y - uHigh.y) > 0.01) return;
  vec4 w = wallsAt(p);
  vec2 mid = 0.5 * (w.xz + w.yw), half_ = 0.5 * (w.yw - w.xz), at = p.xz - mid;
  // Between the lamp rail and the opening in the roof, where nothing else is.
  float line = 0.5 * (half_.x - ${f(RAIL_OFFSET)} + 0.36 * half_.x), blur = max(0.0006, 0.7 * wide);
  vec2 lid = vec2(abs(at.x) - line, abs(at.y) - 0.6 * half_.y);
  float round_ = length(lid);
  if (round_ < 0.06) {
    float gap = between(round_, vec2(0.0405, 0.0425), blur) * min(1.0, 0.002 / max(wide, 0.002));
    s.tone *= (1.0 - 0.8 * gap) * (1.0 + 0.02 * (1.0 - edge(round_ - 0.0405, blur)));
    s.n = normalize(s.n + 0.35 * vec3(lid.x * sign(at.x), 0.0, lid.y * sign(at.y)) / 0.04 * between(round_, vec2(0.037, 0.0405), blur));
  }
  vec2 hatch = abs(at - vec2(line, -0.2 * half_.y)) - 0.2;
  float off = max(hatch.x, hatch.y);
  if (abs(off) < 0.03 + wide) s.tone *= 1.0 - 0.55 * (1.0 - smoothstep(0.0006, 0.0006 + blur, abs(off))) * min(1.0, 0.0013 / max(wide, 0.0013));
}
// Where on its wall or ceiling a place lies, and which that is: none is painted quite like the next. cloud: how its paint is a little lighter here and darker there.
vec2 onWall(vec3 p, vec3 n, out float side, out vec2 cloud) {
  vec2 q = abs(n.y) > 0.5 ? p.xz : vec2(dot(p, vec3(n.z, 0.0, -n.x)), p.y);
  side = dot(n, vec3(1.0, 3.0, 5.0)) + (uDoor.x > 0.0 && p.z < uDoor.w ? 20.0 : 9.0);
  cloud = textureLod(uPlaster, q / 4.3 + 0.31 * side, 3.5).ba - 0.5;
  return q;
}
void paintFace(inout Face s, int stuff, vec3 p, vec3 n, float wide) {
  float side;
  vec2 cloud;
  onWall(p, n, side, cloud);
  // What the surface itself mirrors is part of the colour a paint is known by: what lies under it gives that much less, or dark paint would look dusty.
  // Dark and matt it mirrors less too, straight on: no more than two thirds of the weakest of its colours, or ink would turn grey and bottle green pale.
  float matt = smoothstep(0.3, 0.6, s.rough), mirrored = bloom(s.f0, s.rough, 1.0), held = mix(1.0, min(1.0, 0.65 * min(s.tone.r, min(s.tone.g, s.tone.b)) / mirrored), matt);
  s.f0 *= held;
  s.tone -= matt * held * mirrored;
  // No two walls took the paint alike, and none is one tone all over: broad clouds of a hundredth or so.
  s.tone *= 1.0 + 0.012 * (speck(vec3(side, 4.0, 2.0)) - 0.5) + (0.035 + 0.05 * smoothstep(1.0, 2.0, uFine[stuff].y)) * cloud.x;
  // Over a metre or two it drifts more than that, and a little in colour.
  vec2 drift = textureLod(uPlaster, (abs(n.y) > 0.5 ? p.zx : vec2(p.y, p.x + p.z) + 0.3 * p.yy) / 11.0 + 0.17 * side, 5.0).ba - 0.5;
  s.tone *= 1.0 + 0.16 * drift.x + 0.035 * drift.y * vec3(1.0, 0.0, -1.3);
  // Of the service door there is no more to see than the line round its leaf.
  vec2 on;
  s.tone *= 1.0 - 0.88 * (1.0 - smoothstep(0.0013, 0.0017 + wide, abs(onLeaf(p, on)))) * min(1.0, 0.003 / max(wide, 0.003));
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
// What was done to a wall after it was painted. How much of a place new paint covers, and how much of it something rubbed. a: along the wall.
vec2 mended(vec3 p, vec3 a, out float lot) {
  int k = 0;
  float far = 0.16;
  for (int i = 0; i < ${MARKS}; i++) { vec3 off = p - uMarks[i].xyz; float d = dot(off, off); if (d < far) { far = d; k = i; } }
  float kind = floor(uMarks[k].w), cover = 0.0;
  lot = fract(uMarks[k].w);
  if (far >= 0.16) return vec2(0.0);
  // Nothing done by hand has a straight edge, and nothing painted by hand covers evenly.
  vec2 on = vec2(dot(p - uMarks[k].xyz, a), p.y - uMarks[k].y), frays = texture(uPlaster, on / 1.1 + lot).ba - 0.5;
  float thin = 0.45 + 1.1 * texture(uPlaster, on / 2.9 + lot).g;
  on += vec2(0.07, 0.15) * frays;
  // Round a switch hands have left their grey, more of it beside the plate than over it.
  if (kind > 3.5) return vec2(0.0, 0.6 * exp(-dot(on / vec2(0.095, 0.075), on / vec2(0.095, 0.075))) * (0.5 + thin * 0.6));
  if (kind > 2.5) return vec2(0.0, (1.0 - smoothstep(0.2, 1.0, length((on + vec2(0.0, 0.5 * (lot - 0.5) * on.x)) / vec2(0.14, 0.018)))) * smoothstep(0.42, 0.62, texture(uPlaster, on * vec2(0.25, 2.2) + lot).r));
  if (kind < 0.5) {
    // With a small roller: three strokes beside each other, none like the next, each of which runs dry at its ends.
    for (int j = 0; j < 3; j++) {
      vec2 one = fract(lot * vec2(17.3, 71.7) * float(j + 1)), at = abs(on - vec2(0.08 * (float(j) - 1.0) + 0.03 * (one.x - 0.5) + 0.35 * (one.y - 0.5) * on.y, 0.22 * (one.x - 0.5)));
      cover = max(cover, (1.0 - smoothstep(0.034, 0.058, at.x)) * (1.0 - smoothstep(0.03 + 0.09 * one.y, 0.10 + 0.13 * one.y, at.y)) * (0.75 + 0.25 * one.x));
    }
    return vec2(cover * thin, 0.0);
  }
  // With a brush: one dab, or one over each of the two holes a work hung from.
  if (kind > 1.5) on.x = abs(on.x) - 0.14 - 0.12 * lot;
  return vec2(thin * (1.0 - smoothstep(0.35, 1.2, length(on / (kind > 1.5 ? vec2(0.034, 0.030) : vec2(0.095, 0.05 + 0.04 * lot))) + 2.5 * frays.x)), 0.0);
}
// What is on the paint: told where it is looked at, not where a ray meets it, and called by itself so that the rays' half of the program need not carry it.
void paintNear(inout Face s, int stuff, vec3 p, vec3 n, float wide) {
  bool over = abs(n.y) > 0.5;
  float side, grain = uFine[stuff].y;
  vec2 cloud, q = onWall(p, n, side, cloud);
  vec3 a = over ? vec3(1.0, 0.0, 0.0) : vec3(n.z, 0.0, -n.x), b = over ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  // Up to the middle of its slider the grain is a roller's; from there on the wall is more and more one laid on by hand.
  float hand = smoothstep(1.0, 2.0, grain), roll = min(grain, 1.0) * (1.0 - 0.7 * hand);
  // Whoever stands right before a wall sees all of its grain. From two or three metres off a photograph hardly shows any, and none at all where the roller was full: an even one would be a pattern.
  float nose = smoothstep(0.0017, 0.0005, wide), full = smoothstep(-0.06, 0.06, textureLod(uPlaster, q / 6.1 + 0.53 * side, 4.0).a - 0.5), grainy = mix(0.55 * full, 1.0, nose);
  // The roller goes up and down in lanes a hand's breadth or two wide, never quite upright. Each holds a little more or less paint than the next, which shows in its grain and its sheen
  // and hardly in its tone: bands from floor to ceiling would be a curtain's. Where two meet there is sometimes a low ridge.
  float at = (q.x + 0.05 * (fract(3.7 * side) - 0.5) * q.y) / 0.235 + 7.31 * side, lane = floor(at), beside = at - lane;
  float laid = (mix(speck(vec3(lane, side, 1.0)), speck(vec3(lane + 1.0, side, 1.0)), smoothstep(0.55, 1.0, beside)) - 0.5) * clamp(0.5 + 6.0 * cloud.x, 0.0, 1.2);
  // Nor does it lay the paint quite evenly from one thumb's breadth to the next.
  s.tone *= 1.0 + 0.006 * roll * laid + 0.03 * grainy * (texture(uPlaster, q / 2.1 + 0.4 * side).r - 0.5);
  // Wide apart, and none like the next, a stroke lies over one that was dry already: a soft upright band a hundredth lighter or darker, which ends where the arm did.
  float lap = smoothstep(-0.03, 0.05, textureLod(uPlaster, vec2(q.x / 5.3 + 0.29 * side, q.y / 17.0), 4.0).b - 0.5) - 0.5;
  s.tone *= 1.0 + 0.016 * lap * roll;
  s.rough *= 1.0 - 0.06 * lap * roll;
  float ridge = (beside - 0.93) * 0.235 / max(0.003, wide), seldom = smoothstep(0.55, 0.8, speck(vec3(lane, side, floor(q.y / 1.7 + 3.0 * laid)))) * smoothstep(0.0, 0.3, fract(q.y / 1.7 + 3.0 * laid));
  vec2 lean = vec2(roll * 0.03 * seldom * min(1.0, 0.003 / max(wide, 0.003)) * -ridge * exp(1.0 - ridge * ridge), 0.0);

  // Beside a corner, under the ledge and over the floor the paint was cut in with a brush: smoother there, in a band as wide as the brush.
  vec3 to;
  float corner = cornerAt(p, n, to), crease = 9.0, rim = corner;
  bool jamb = false;
  float door = 9.0;
  vec3 out_ = vec3(0.0);
  if (!over) {
    if (uDoor.x > 0.0) {
      jamb = p.z < uDoor.z - 0.002 && p.z > uDoor.w + 0.002;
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
    if (jamb) corner = 9.0;
    crease = abs(uHigh.y - ${f(LEDGE.under + LEDGE.thick)} - p.y);
    rim = min(min(corner, crease), p.y);
  }
  float brushed = 1.0 - smoothstep(0.045, 0.11, rim + 0.25 * cloud.y);
  // Here and there it was mended. What was gone over again is a shade off, more so the darker the paint, and shines a little more or less: on a wall that has been up for years no new paint is quite the old.
  float lot = 0.0;
  vec2 done = over ? vec2(0.0) : mended(p, a, lot);
  float filled = done.x, other = filled * (lot > 0.3 ? 1.0 : -0.8);
  s.tone *= 1.0 + (0.042 + 0.045 * (1.0 - s.tone.g)) * other * vec3(0.96, 1.0, 1.06);
  s.rough *= 1.0 - 0.10 * other;
  s.tone = mix(s.tone, min(vec3(0.30, 0.29, 0.275), 1.6 * s.tone), 0.13 * done.y);
  // The leaf of a service door is painted with the wall, but it is no part of it: smoother, glossier, a shade off, not quite in its plane, and grey where hands push it.
  vec2 on;
  float in_ = over ? -9.0 : onLeaf(p, on), leaf = step(0.0, in_);
  if (leaf > 0.0) {
    vec2 hand_ = (on - vec2(0.31, 1.20)) / vec2(0.11, 0.19);
    s.tone *= 1.0 - 0.016 - 0.075 * exp(-dot(hand_, hand_)) * (0.5 + 5.0 * abs(cloud.x)) - 0.22 * mark(on, vec2(0.21, 0.13), 0.7, 50, 0.0012, wide) * smoothstep(0.42, 0.10, on.y);
    s.rough *= 0.84;
    lean += vec2(0.004, -0.003);
  }
  bool hinged = false;
  if (in_ > -0.06) {
    // It hangs a few millimetres behind the wall's face: what is over it and beside it throws a narrow shade on it. The gap about it is wider where it opens than where it hangs, and is never
    // quite even. Both its edges are eased, and take light or lose it as they are turned.
    bool top = in_ > ${f(LEAF.high)} - p.y - 1e-5;
    float gap = (top ? 0.0017 : on.x > 0.0 ? 0.0021 : 0.0012) + 0.0008 * cloud.y, beside = abs(in_) - gap, rim_ = max(0.0016, 0.7 * wide);
    s.tone *= 1.0 - leaf * (top ? 0.50 : 0.24) * exp(-max(beside, 0.0) / (top ? 0.009 : 0.005));
    s.tone *= 1.0 - 0.9 * (1.0 - edge(beside, 0.0005 + 0.7 * wide)) * min(1.0, 2.0 * gap / max(wide, 2.0 * gap));
    vec2 to_ = (top ? vec2(0.0, 1.0) : vec2(sign(on.x * dot(a.xz, uLeaf.zw)), 0.0)) * (2.0 * leaf - 1.0);
    lean -= 0.6 * to_ * (1.0 - smoothstep(0.0, rim_, abs(beside - 0.0008))) * min(1.0, 0.0016 / rim_);
    // Its steel frame is let into the wall, and round that the paint has cracked, here and there.
    s.tone *= 1.0 - 0.4 * (1.0 - smoothstep(0.0003, 0.0004 + wide, abs(in_ + 0.045))) * min(1.0, 0.0006 / max(wide, 0.0006)) * smoothstep(0.45, 0.6, texture(uPlaster, q / 3.1).b);
    // It turns on two hinges of steel, each a pin in three rounds.
    vec2 pin = vec2(on.x + ${f(LEAF.wide / 2)}, abs(p.y - ${f(LEAF.high / 2)}) - ${f(LEAF.high / 2 - 0.24)});
    float bare = max(abs(pin.x) - 0.0075, abs(pin.y) - 0.045);
    hinged = bare < 0.0;
    if (hinged) {
      s = Face(vec3(0.05, 0.049, 0.047) * (1.0 - 0.85 * (1.0 - edge(abs(abs(pin.y) - 0.015) - 0.0004, 0.7 * wide)) * min(1.0, 0.0008 / max(wide, 0.0008))), 0.34, 0.5, n);
      lean = vec2(-sign(dot(a.xz, uLeaf.zw)) * 1.6 * pin.x / 0.0075, 0.0);
    } else s.tone *= 1.0 - 0.4 * exp(-bare / 0.006);
  }
  float stipple = roll * grainy * (0.9 + 0.4 * laid) * (1.0 - 0.6 * brushed) * (1.0 - 0.5 * filled) * (1.0 - 0.45 * leaf);
  // In each lane its grain begins elsewhere: a wall shows no pattern that comes again.
  vec2 fine = textureGrad(uPlaster, q / 0.43 + vec2(0.37, 0.61) * lane, dFdx(q) / 0.43, dFdy(q) / 0.43).rg - 0.5;
  lean += 0.105 * (stipple + 0.12 * hand) * fine;
  // Laid on by hand: the trowel's swells and ridges, lighter where it pressed.
  if (hand > 0.0) {
    vec2 stroke = texture(uPlaster, q / 2.6 + 0.17 * side).ba - 0.5;
    lean += 0.17 * hand * stroke;
    s.tone *= 1.0 + 0.09 * hand * (stroke.x + 0.5 * stroke.y);
    s.rough *= 1.0 - 0.12 * hand * stroke.y;
  }
  // And it dries uneven, a thumb's breadth high here and low there: where a lamp stands close over a wall, that is what one sees of its paint from across the room.
  lean += 0.036 * roll * grainy * (texture(uPlaster, q / 2.3 + 0.41 * side).rg - 0.5);
  // No wall is plane: over a metre or two it swells by a millimetre or two, more so where the roller was full. That is what the edge of a lamp's pool shows from across the room.
  lean += (0.05 + 0.10 * full) * (textureLod(uPlaster, q.yx / 7.3 + 0.23 * side, 3.0).ba - 0.5);
  // Behind the paint are boards, and where two meet the filler lies a hair higher, two hands wide, in one place more than in the next: light along the wall shows it, if anything does.
  float board = q.x / 1.25 + 0.37 * side, row = over ? 2.5 * (fract(q.y / 2.5 + 0.21 * side) - 0.5) : q.y - (fract(0.5 * floor(board)) < 0.25 ? 2.5 : 1.25);
  vec2 rise = vec2(1.25 * (fract(board + 0.5) - 0.5), row) / 0.1;
  // The filler drinks more of the paint than the board does, or less.
  s.tone *= 1.0 + 0.024 * (1.0 - leaf) * (1.0 - hand) * (speck(vec3(floor(board + 0.5), side, 2.0)) - 0.4) * (0.7 + 3.0 * cloud.y) * exp(-0.5 * rise.x * rise.x);
  lean -= (over ? 0.004 : 0.042) * (1.0 - leaf) * (1.0 - hand) * smoothstep(-0.10, 0.12, cloud.yx) * rise * exp(-0.5 * rise * rise);
  s.n = n - lean.x * a - lean.y * b;
  if (hinged) { s.n = normalize(s.n); return; }
  s.tone *= 1.0 - 0.014 * brushed * roll;
  s.rough *= 1.0 - 0.04 * brushed * roll + 0.05 * laid * roll;
  // Relief too fine for a dot to show still spreads what the paint mirrors.
  float lost = 0.019 * stipple * smoothstep(0.0003, 0.003, wide), dull = s.rough * s.rough;
  s.rough = sqrt(sqrt(dull * dull + 2.0 * lost * lost));

  if (over) { s.n = normalize(s.n); lidded(s, p, wide); return; }
  // The corner itself is filled, and round by a millimetre. Only from close by is that a line: from further off it is told by the light alone, which falls off towards it.
  if (corner < 0.004 + 1.2 * wide) {
    float reach = max(0.0014, 1.2 * wide), turned = (1.0 - smoothstep(0.35 * reach, reach, corner)) * min(1.0, 0.0014 / reach);
    s.n += 0.5 * turned * to;
    s.rough *= 1.0 - 0.15 * turned;
  }
  // Under the ledge no light comes into the joint.
  s.tone *= 1.0 - 0.05 * (1.0 - smoothstep(0.0, max(0.006, wide), crease)) * min(1.0, 0.006 / max(wide, 0.006));
  // The edge of an opening is eased, and worn by hands and by what is carried through it.
  if (door < 0.1) {
    float chip = 0.5 + 1.6 * (texture(uPlaster, vec2(p.x + p.z, p.y) / 0.6).r - 0.5), edge_ = max(0.0028, 1.2 * wide);
    s.n += (1.0 - smoothstep(0.0, edge_, door)) * min(1.0, 0.0028 / edge_) * out_;
    float worn = (1.0 - smoothstep(0.0, max(0.0022, wide), door - 0.002 * chip)) * smoothstep(0.45, 0.8, chip) * min(1.0, 0.0022 / max(wide, 0.0022));
    // What shows there is plaster, but on a dark wall never much paler than the paint: in the sun it would be a row of white dashes.
    s.tone = mix(s.tone, min(vec3(0.42, 0.40, 0.37), 1.5 * s.tone), 0.4 * worn);
  }
  // Hands leave a breath of grey beside an opening, and backs over the benches on either side of it.
  if (door < 9.0) {
    vec2 high = p.y - vec2(1.1, 0.72);
    s.tone *= 1.0 - (0.07 * exp(-door / 0.07 - 12.0 * high.x * high.x) + 0.034 * exp(-30.0 * high.y * high.y) * (1.0 - smoothstep(0.4, 0.8, abs(abs(p.x) - 0.5 * (uDoor.x + wallsAt(p).y))))) * (0.5 + 5.0 * abs(cloud.x));
  }
  // The foot of a wall is where mops and shoes come: a breath darker, with a few scuffs, most of them by the opening and the door, where what is carried through leaves some at the height of a hip.
  // Between the height of a shin and that of a knee they are what carts and hoovers left: as thick as a finger, and fainter.
  float foot = exp(-p.y / 0.09), busy = max(door < 9.0 ? exp(-door / 0.8) : 0.0, exp(3.0 * min(in_, 0.0)));
  s.tone *= 1.0 - (0.03 + 0.05 * abs(cloud.y)) * foot - (0.012 + 0.016 * full) * exp(-p.y / 0.5);
  // Nor does its paint end over the joint in a ruler's line.
  if (p.y < 0.03) s.tone *= 1.0 - 0.88 * (1.0 - edge(p.y - ${f(JOINT.high)} - 0.006 * max(textureLod(uPlaster, vec2(q.x / 1.9, 0.7 + side), 1.0).a - 0.5, 0.0), 0.0004 + 0.5 * wide));
  bool cart = p.y > 0.25 && p.y < 0.75;
  if (p.y < 0.75 + 0.35 * busy) s.tone = mix(s.tone, vec3(0.16, 0.155, 0.15), (cart ? 0.11 : 0.22) * mark(q, vec2(0.62, 0.25), (cart ? 0.17 : 0.10) + 0.3 * busy, 54 + int(side), cart ? 0.0045 : 0.0011, wide));
  s.n = normalize(s.n);
}
// How far a place is from a stroke with round ends.
float limb(vec2 q, vec2 a, vec2 b, float half_) { vec2 d = b - a; return length(q - a - d * clamp(dot(q - a, d) / dot(d, d), 0.0, 1.0)) - half_; }
// White plastic: sockets, a switch, a small box with a window, the plate over the way out, and the detector on the ceiling; and a door's lever, of brushed steel. at: from the plate's middle,
// ten metres off for each kind (fittings in solid.ts). This is what a ray needs to know of them.
void plateFace(inout Face s, vec2 at, float wide) {
  float kind = floor(at.x / 10.0 + 0.5);
  vec2 q = at - vec2(10.0 * kind, 0.0);
  if (kind == 1.0) s.tone *= 0.65 + 0.35 * edge(length(vec2(abs(q.x) - 0.0355, q.y)) - 0.0195, wide);
  else if (kind == 4.0) s.tone = mix(s.tone, vec3(0.012, 0.19, 0.075), edge(within(q, vec2(0.147, 0.072)), wide) * (0.35 + 0.65 * edge(abs(abs(q.x) - 0.07) - 0.018, 0.012 + wide)));
  else if (kind == ${f(LEVER)}) { s.tone = vec3(0.04, 0.039, 0.037); s.f0 = 0.52; s.rough = 0.3; }
}
void plateNear(inout Face s, vec3 p, vec3 n, vec2 at, float wide) {
  float kind = floor(at.x / 10.0 + 0.5), blur = max(0.0004, 0.7 * wide);
  vec2 q = at - vec2(10.0 * kind, 0.0);
  if (kind == ${f(LEVER)}) {
    // Drawn over a belt, and touched by everybody. In the plate is its lock: a round of steel with a slit, and a dark line about it.
    float lock = min(length(q + vec2(0.0, 0.070)) - 0.0085, -within(q + vec2(0.0, 0.0815), vec2(0.0050, 0.0115)));
    s.rough += 0.10 * (field(q.y > 0.5 ? p.xy * vec2(9.0, 2600.0) + p.z * 9.0 : q * vec2(2600.0, 9.0), 2.0) - 0.5) * smoothstep(0.002, 0.0006, wide) + 0.05 * field(p.xy * 40.0 + p.z * 40.0, 6.0);
    s.f0 *= (1.0 - 0.8 * between(lock, vec2(-0.0006, 0.0002), blur) * min(1.0, 0.0008 / max(wide, 0.0008))) * (1.0 - 0.9 * edge(within(q + vec2(0.0, 0.0705), vec2(0.0007, 0.0042)), blur) * min(1.0, 0.0014 / max(wide, 0.0014)));
    return;
  }
  s = Face(uTone[${id("plate")}].rgb, uTone[${id("plate")}].a, uFine[${id("plate")}].x, n);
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
    // A small window with dark figures, and a slot under it for the air.
    float glass = within(q - vec2(0.0, 0.018), vec2(0.022, 0.013));
    s.tone *= mix(1.0, 0.5, edge(glass, blur));
    s.rough = mix(s.rough, 0.08, edge(glass, blur));
    // Two figures for how warm it is, two for how damp, each of seven bars, some of them lit.
    vec2 w = (q - vec2(0.0, 0.018)) / 0.0024;
    w.x = sign(w.x) * max(abs(w.x) - 1.1, 0.0);
    float k = clamp(floor(w.x / 3.0 + 2.0), 0.0, 3.0);
    vec2 g = vec2(w.x - 3.0 * (k - 1.5) + 0.12 * w.y, w.y);
    int bars = k < 0.5 ? 79 : k < 1.5 ? 80 : k < 2.5 ? 114 : 127, lying = int(clamp(floor(g.y / 1.8 + 1.5), 0.0, 2.0)), standing = 3 + (g.x > 0.0 ? 1 : 0) + (g.y > 0.0 ? 2 : 0);
    float thin = blur / 0.0024, flat_ = max(abs(g.x) - 0.75, abs(g.y - 1.8 * float(lying - 1)) - 0.2), tall = max(abs(abs(g.x) - 1.0) - 0.2, abs(abs(g.y) - 0.9) - 0.65);
    s.tone *= 1.0 - 0.75 * max((1.0 - edge(flat_, thin)) * float((bars >> lying) & 1), (1.0 - edge(tall, thin)) * float((bars >> standing) & 1));
    for (int i = 0; i < 4; i++) s.tone *= 1.0 - 0.7 * (1.0 - edge(abs(q.y + 0.024 + 0.0045 * float(i)) - 0.0008, blur)) * step(abs(q.x), 0.018) * min(1.0, 0.0016 / max(wide, 0.0016));
  } else if (kind == 4.0) {
    // The way out, drawn by us: someone running through a door, and an arrow down to it. White on green, and green where they are in the door.
    vec2 m = 100.0 * q + vec2(6.8, 0.0), a = 100.0 * q - vec2(7.2, 0.0);
    float soft = 100.0 * blur, one = length(m - vec2(1.5, 3.9)) - 1.0;
    one = min(one, limb(m, vec2(0.9, 2.0), vec2(-0.3, -0.7), 0.95));
    one = min(one, min(limb(m, vec2(1.0, 2.2), vec2(3.0, 0.8), 0.42), limb(m, vec2(3.0, 0.8), vec2(4.1, 1.9), 0.4)));
    one = min(one, min(limb(m, vec2(0.7, 2.4), vec2(-2.0, 2.1), 0.42), limb(m, vec2(-2.0, 2.1), vec2(-2.9, 0.3), 0.4)));
    one = min(one, min(limb(m, vec2(-0.1, -1.0), vec2(2.3, -1.9), 0.58), limb(m, vec2(2.3, -1.9), vec2(1.7, -5.0), 0.5)));
    one = min(one, min(limb(m, vec2(-0.4, -1.0), vec2(-1.6, -3.4), 0.58), limb(m, vec2(-1.6, -3.4), vec2(-4.5, -3.8), 0.5)));
    float man = 1.0 - edge(one, soft), door = edge(within(m - vec2(1.7, 0.1), vec2(3.0, 5.7)), soft);
    float arrow = min(max(abs(a.x) - 1.0, max(a.y - 4.4, -0.4 - a.y)), max(0.72 * (abs(a.x) - 0.95 * (a.y + 4.6)), a.y + 0.4));
    float white = max(man + door - 2.0 * man * door, 1.0 - edge(arrow, soft));
    s.tone = mix(s.tone, vec3(0.012, 0.19, 0.075), (1.0 - 0.94 * white) * edge(within(q, vec2(0.147, 0.072)), blur));
  } else if (p.y > uHigh.y - 0.05 && abs(n.y) < 0.5) {
    // Round a detector runs the grating the air goes in by.
    float down = uHigh.y - p.y;
    s.tone *= 1.0 - 0.8 * between(down, vec2(0.0195, 0.0275), blur) * mix(0.75, step(0.28, fract(at.x * 171.0)), smoothstep(0.003, 0.001, wide));
  }
  // Plastic is a little cloudy, and dust lies on what faces up.
  s.rough *= 0.95 + 0.1 * field(at * 60.0, 6.0);
}
`;
/** What the stored light is on a surface with relief, as code for the shader's main: only what is painted, screwed to a wall or part of a bench has any to speak of. */
export const RELIEF_STUFFS = (["wall", "ceiling", "plate", "seat", "steel"] as const).map((stuff) => `vStuff == ${id(stuff)}`).join(" || ");
