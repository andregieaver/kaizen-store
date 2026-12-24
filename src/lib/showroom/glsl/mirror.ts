// A mirror floor and a mirror ceiling (D1080). Part of `photo-shaders.ts`: a ray that meets one goes on from there, weaker, and what is told here is
// all that sets a real one apart from none at all. Overhead hang plates of silvered glass, whose upper face gives a second, faint image. The floor is
// no glass: one that throws back all it is shown is taken for the room's picture upside down. It is dark stone, poured in one go under a clear coat and polished
// until it mirrors: a third of the light at one's feet and nearly all of it far off, and under that lie the stone's own light and shadow. No pane overhead
// lies quite true, there is a joint between two of them, no mirror is quite flat, and people have walked on the floor since it was last wiped.

import { COATED, LAID } from "../photo-look";
import { SKY_IN_MIRROR } from "./sky";
import { SUN_DISC } from "./patch";
import { f, id } from "./words";

/** How large the panes overhead are, in metres: one can hold them up. The floor has no joints at all: lines ruled over all that is seen in it were taken for a drawing. */
export const PLATES = [1.25, 1.25] as const;
/** How thick the glass over the silver is, in metres. */
const THICK = 0.004;
/** How much light bends on its way into it. */
const BENDS = 1.5;
/** What so thick a glass leaves of each colour beside what `SILVER` says of a thin one: who lays a floor of it takes the clear kind, that has only a breath of green left. */
const CLEAR = [0.948, 0.935, 0.948];
/** Where it is cut and ground it is green all the same: what such an edge throws back of the light on it, and what it leaves of what is mirrored there. */
const EDGE = { tone: [0.1, 0.14, 0.125], leaves: [0.68, 0.86, 0.79] };
/** How far out of true a pane hangs at most, each way, as a slope. */
const LEAN = 0.0026;
/** How steep a pane that bellies is at its edge, how steep the waves are that the rollers of the furnace leave in strong glass, a foot apart, and those from hanging by its edges. */
const BELLY = 0.0013;
const ROLLED = 0.0006;
const HANGS = 0.0004;
/** How steep the waves are that a floor sets in when it is poured, an arm to a step long: what is straight in the room swims a little in it. */
export const WAVES = 0.002;
/** How rough the mirror itself is, as the slope that half of its light goes by: too little to see near by, so what stands on it is sharp and what is far off is soft. */
export const ROUGH = { floor: 0.006, ceiling: 0.0012 };
/**
 * And by how much more where people walk along the works: there the polish is worn dull. It changes from step to step, never from one dot to the next, as no more than the edges of the
 * marks do: where the blur itself changed with those, all that is seen in the floor would have ragged edges.
 */
const WALKED = 0.002;
/** So much of what the floor mirrors goes far astray in its coat: where a thing stands on it that light still finds the thing, and further off, by so much a metre, all the room. */
const HAZE = { most: 0.3, metre: 0.45 };
/**
 * How thick the film lies that a mop leaves, and how thick a mark: as the share of a look straight down that ends in it. The flatter one looks, the more of it there is in the way.
 * Dust shows itself. The grease of a sole does not: it throws what it is shown a good way aside, by such a slope, so a mark is seen against the light and hardly elsewhere.
 */
const FILM = 0.06;
const MARKED = 0.3;
const SMEARS = 0.05;
/** Up to a wall no mop goes: what is left there darkens the floor's last two fingers' breadths by so much at its edge. */
const UNWIPED = 0.4;
/** Half the joint between two panes, and how wide the edge beside it is ground off, in metres. */
const JOINT = 0.0008;
const GROUND = 0.0024;
/** The picture of what lies on the floor a day after it was wiped (`FLOOR_SCANS`) shows a square so wide. */
const WORN = 2.6;
/** How often a ray goes on in a room without a mirror, and in one with a mirror: between two of them it would never end. */
export const BOUNCES = { plain: 3, mirror: 7 };

/**
 * Where the joints overhead run: how far from the middle of the building one of them lies, along x and along z. Whoever
 * hangs panes tries them out first, and moves them all until none that has to be cut at a wall is a sliver. `rooms`: left, right, far, near.
 */
export function platesLaid(rooms: readonly (readonly number[])[]): [number, number] {
  const best = (size: number, from: 0 | 2) => {
    const there = rooms.filter((room) => room[1] > room[0]);
    // How wide the pane is that ends at a wall: from there to the first joint on the room's side.
    const wide = (to: number) => (to % size + size) % size || size;
    const least = (at: number) => Math.min(...there.flatMap((room) => [wide(at - room[from]), wide(room[from + 1] - at)]));
    return Array.from({ length: 50 }, (_, i) => (i / 50) * size).reduce((a, b) => (least(b) > least(a) + 1e-6 ? b : a));
  };
  return [best(PLATES[0], 0), best(PLATES[1], 2)];
}

/** How a mirror lies: the letters on a wall go by it, too, where one shows them. */
export const PLATES_LIE = /* glsl */ `
uniform vec2 uLaid;                  // where the joints overhead run (platesLaid)
const float ROUGH_FLOOR = ${f(ROUGH.floor)}, ROUGH_CEILING = ${f(ROUGH.ceiling)};
const vec2 PANE = vec2(${PLATES.map(f).join(", ")});
// How far out of true a mirror is at p.
vec2 slopeOf(int mirror, vec2 p) {
  // The floor ran and set in slow waves, no two alike.
  if (mirror == 0) return ${f(WAVES)} * sin(p * vec2(9.0, 7.6) + 2.0 * sin(p.yx * vec2(3.1, 3.7)));
  vec2 q = p - uLaid, on = mod(q, PANE), mine = specks(q / PANE, 42), out_ = on / PANE - 0.5;
  // A pane hangs here by what is over it and there by nothing, the worst along its edges, and no two of them do so alike: so nothing straight is straight in it.
  vec2 hangs = (sin(on * vec2(11.0, 13.0) + 40.0 * mine) + sin(on.yx * vec2(17.0, 9.0) + 60.0 * mine.yx)) * (0.6 + 3.2 * out_ * out_);
  // And it bellies a little, or is hollow, and the furnace's rollers left their waves in it.
  return ${f(2 * LEAN)} * (specks(q / PANE, 33) - 0.5) + ${f(HANGS)} * hangs + ${f(4 * BELLY)} * (mine.x - 0.35) * out_ + vec2(0.0, ${f(ROLLED)} * (0.4 + mine.y) * sin(24.0 * on.y + 40.0 * mine.x));
}
// At rest each picture looks by one of all the slopes that so small a place has: the further off what it finds, the further they lie apart, and at a flat look most of all up and
// down. spreads: how rough it is there. r: two numbers of chance. The way it leans goes round once with the first: where it went round seven times the same looks came again and again,
// and two hundred pictures were as rough as fifty are now.
vec2 alike(float picture) { return fract((picture + 1.0) * vec2(0.7548776662, 0.5698402910)); }
vec2 strays(float spreads, vec2 r) { float much = 0.82 * r.y, way = 6.2831853 * r.x; return spreads * sqrt(much / (1.0 - much)) * vec2(cos(way), sin(way)); }
// How straight a look that meets the glass so straight, c, goes on through it; and how far along the mirror it comes up again, for the share of its way that goes along it. So much, times c, an image lies deeper than the glass's face.
float inGlass(float c) { return sqrt(1.0 - (1.0 - c * c) / ${f(BENDS ** 2)}); }
float aside(int mirror, float c) { return mirror == 0 ? 0.0 : ${f((2 * THICK) / BENDS)} / inGlass(c); }
`;

/** What a room without a mirror has of this is told at its end: nothing but `insideOf`, which black lacquer goes by too, so its programs are hardly longer than they were. */
export const MIRROR = /* glsl */ `
// n: the way it faces there. leaves: what it leaves of the light. dust: what is seen of itself, as a share of the light on it. up: where the light comes up out of the glass, from
// where it went in. soft: how blurred this one ray is. spreads: how far the mirror itself spreads what it shows, as a slope.
struct Plate { vec3 n; vec3 leaves; vec3 dust; vec3 up; float soft; float spreads; };
// On the move a dot has one ray, and what a mirror shows has no other smoothing of its edges. So a ray that meets a piece less than a dot from
// where that piece ends lets the rest of the dot go by. Told here: how far inside the piece it lies, in dots and 1 at most, and in past a place
// half a dot beyond the edge. one: how wide a dot is there.
float insideOf(Met met, vec3 q, vec3 d, float one, out vec3 past) {
  vec4 u = pieceDot(met.piece, 1), v = pieceDot(met.piece, 2);
  past = q;
  if (u.w >= 0.0) return 1.0;
  float a = length(u.xyz), b = length(v.xyz);
  vec3 U = u.xyz / a, W = v.xyz / b, x = cross(d, W), y = cross(d, U);
  // Both edges as far off as they are seen, for whoever looks along the piece.
  vec2 in_ = min(met.st, 1.0 - met.st) / vec2(a, b), slant = max(abs(vec2(dot(U, x), dot(W, y))) / max(vec2(length(x), length(y)), vec2(1e-4)), vec2(0.1)), off = in_ * slant / one;
  if (off.x < off.y) past += U * (met.st.x < 0.5 ? -1.0 : 1.0) * (in_.x + 0.5 * one / slant.x);
  else past += W * (met.st.y < 0.5 ? -1.0 : 1.0) * (in_.y + 0.5 * one / slant.y);
  // What is hardly wider than a dot would all but vanish: there it is reckoned as further in.
  off /= min(0.35 * slant / (vec2(a, b) * one), vec2(1.0));
  return min(min(off.x, off.y), 1.0);
}
#ifdef MIRRORS
uniform vec4 uMirror[2];             // the mirror floor and the mirror ceiling: what each leaves of the light, and whether it is there
const int GOES = ${BOUNCES.mirror};  // how often a ray may go on

${PLATES_LIE}${SKY_IN_MIRROR}
// The sky by way of a mirror: with its clouds, and by day as the panes show it (sky.ts).
vec3 skySeen(vec3 d) {
  float held;
  vec3 c = cloudySky(d);
  return uSunLit.g > 0.0 ? daySeen(c, d, held) : c;
}

#ifdef GARDEN
#if defined(WORK) || defined(DULL) && LAID != ${LAID.indexOf("mirror")}
vec3 gardenSeen(vec3 p, vec3 d, int by) { return gardenAt(p, d, uDot); }
#else
uniform sampler2D uGardenIn;         // the garden as an eye behind the mirror sees it, for the floor and for the ceiling (photo-garden.ts)
uniform mat4 uGardenSees[2];         // where in it a place is
uniform vec2 uGardenEnd;             // and how much of it is drawn: nothing on a phone, on the move
// The garden along a ray that a mirror sent out of the room at p. by: the mirror, if it was one alone.
vec3 gardenSeen(vec3 p, vec3 d, int by) {
  if (by > 1 || uGardenEnd.x <= 0.0) return gardenAt(p, d, uDot);
  // What stands far off is seen where its direction is: so the plates' lean and waves show in it.
  vec4 at = uGardenSees[by] * vec4(p + 40.0 * d, 1.0);
  return outdoors(textureLod(uGardenIn, clamp(at.xy / at.w, vec2(0.0), uGardenEnd), 0.0).rgb, uGardenLit);
}
#endif
#endif
// Which mirror a piece is: 0 the floor, 1 the ceiling itself (not the wells in it, nor the ledge under it), or -1.
int mirrorOf(int stuff, vec3 p, vec3 n) {
  if (stuff == ${id("floor")}) return uMirror[0].a > 0.5 ? 0 : -1;
  return stuff == ${id("ceiling")} && uMirror[1].a > 0.5 && n.y < -0.5 && p.y > uHigh.y - 0.002 ? 1 : -1;
}
// How much of a dot that covers so much of a line's surroundings the line itself takes: to is how far off it is.
vec2 onLine(vec2 to, float half_, vec2 foot) { return clamp((min(to + 0.5 * foot, vec2(half_)) - max(to - 0.5 * foot, vec2(-half_))) / foot, 0.0, 1.0); }
// What the glass and the silver leave of a look that meets them so straight, c: apart, the upper face alone, and all that comes back through it.
float faceOf(float c) { return 0.04 + 0.96 * pow(1.0 - c, 5.0); }
vec3 silverOf(int mirror, float c) {
  float face = faceOf(c);
  vec3 back = pow(uMirror[mirror].rgb * vec3(${CLEAR.map(f).join(", ")}), vec3(1.0 / inGlass(c)));
  // Some of it is thrown back by the upper face from below, and comes round again.
  return (1.0 - face) * (1.0 - face) * back / (1.0 - face * back);
}
// How much of a look that meets the floor so straight, c, its coat throws back: the rest goes on into the stone.
float coatOf(float c) { return ${f(COATED.mirrors)} + ${f(1 - COATED.mirrors)} * pow(1.0 - c, 5.0); }
// And how much of what comes from so far off goes astray in it: as much light comes from all the room instead.
float palesOf(float far) { return ${f(HAZE.most)} * (1.0 - exp(-${f(HAZE.metre)} * far)); }
// What a mirror leaves of a look at p, joints and all, for whoever sees it in passing. foot: how much of it a dot covers each way.
vec3 leavesOf(int mirror, vec2 p, float c, vec2 foot) {
  if (SILVERED && mirror == 0) return 0.97 * coatOf(c) * uMirror[0].rgb;
  vec2 on = mod(p - uLaid, PANE), line = onLine(min(on, PANE - on), ${f(JOINT + 0.3 * GROUND)}, foot);
  return (faceOf(c) + silverOf(mirror, c)) * (0.97 - 0.8 * max(line.x, line.y));
}
// And what the stone there throws back of the light on it: in soft clouds a step or two wide, as it ran.
vec3 stoneOf(vec2 p, float c) {
  float cloud = 0.7 * field(p * 0.65 + uOwn, 31.0) + 0.3 * field(p * 2.3, 32.0);
  return (1.0 - coatOf(c)) * ${f(COATED.stone)} * (0.55 + 0.9 * cloud) * uMirror[0].rgb * uTone[${id("floor")}].rgb;
}
// A place on a mirror that a ray met. c: how straight. foot: how much of it a dot covers each way.
Plate plateOf(int mirror, vec3 p, vec3 n, float c, vec2 foot) {
  vec2 lean = slopeOf(mirror, p.xz);
  c = clamp(c, 0.03, 1.0);
  return Plate(normalize(n + vec3(lean.x, 0.0, lean.y)), leavesOf(mirror, p.xz, c, foot), vec3(0.006) + (SILVERED && mirror == 0 ? stoneOf(p.xz, c) : vec3(0.0)), vec3(0.0), 0.0, 0.0);
}
#ifndef WORK
// What lies on a mirror floor a day after it was wiped, from 0 to 1: the film of the mop, in broad strokes, and the marks of shoes, scuffs and dried drops. off: how far off the wall is.
// Beside them, how much is walked there: most along the works and about a bench.
vec3 wornAt(vec2 p, float off) {
  float trod = smoothstep(0.1, 0.8, off) * (1.0 - 0.4 * smoothstep(1.7, 3.0, off));
  for (int i = 0; i < 4; i++) { float by = length(max(abs(p - uStands[i].xy) - abs(uStands[i].zw), 0.0)) - 0.55; trod = max(trod, 1.3 * exp(-9.0 * by * by)); }
  // Read twice, turned and at two sizes that never line up: here the one is seen and there the other, so no shoe is met again.
  vec2 a = (p + uOwn) / ${f(WORN)}, x = dFdx(p) / ${f(WORN)}, y = dFdy(p) / ${f(WORN)};
  mat2 other = mat2(0.654, 0.511, -0.511, 0.654);
  float here = field(p * 0.8 + uOwn, 6.0);
  vec2 lies = mix(textureGrad(uFloor, a, x, y).rg, textureGrad(uFloor, other * a, other * x, other * y).rg, smoothstep(0.42, 0.58, here));
  // Along a wall the mop goes once, and in a hurry.
  return vec3(lies + vec2(0.3 * exp(-4.0 * max(off, 0.0)), 0.0), trod * (0.4 + 1.2 * here));
}
// A place on a mirror that is looked at from the way v. At rest each picture follows one of all the ways the light may have come, as often as it does. The dots of four rows and four
// columns go sixteen ways that fill the room between them, each a little beside its own, by r, two numbers of chance. Did all go the same way, what is soft would be so many sharp
// pictures side by side, like the strokes of a brush; did each throw its own dice, it would be grain.
Plate mirrorAt(int mirror, vec3 p, vec3 v, vec3 n, vec2 foot, vec2 r) {
  bool rest = uRest > 0.5;
  r = fract(alike(uFrame) + 0.25 * mod(floor(gl_FragCoord.xy), 4.0) + 0.04 * r);
  float c = clamp(dot(v, n), 0.03, 1.0);
  vec3 up = vec3(-v.x, 0.0, -v.z) * aside(mirror, c);
  vec2 lean = slopeOf(mirror, p.xz);
  float off = toWall(p.xz + up.xz);
  Plate made = Plate(n, vec3(step(0.0, off)), vec3(0.0), up, 0.0, ROUGH_CEILING);  // what would come up under a wall is dark
  if (SILVERED && mirror == 0) {
    // What a mop left there takes from the mirror, the more the flatter one looks, and shows itself instead: pale before a dark wall, dull before a white one, and bright in the sun.
    vec3 worn = wornAt(p.xz, off);
    float veil = 1.0 - exp(-(0.002 + ${f(FILM)} * worn.x) / max(c, 0.16));
    made.leaves *= (1.0 - veil) * coatOf(c) * uMirror[0].rgb;
    made.dust = (0.32 * veil + stoneOf(p.xz, c)) * (1.0 - ${f(UNWIPED)} * exp(-max(off, 0.0) * 60.0));
    made.spreads = ROUGH_FLOOR + ${f(WALKED)} * worn.z;
    if (rest) {
      float smeared = step(fract(13.0 * r.x) * max(c, 0.16), ${f(MARKED)} * worn.y * worn.z);
      lean += strays(mix(made.spreads, ${f(SMEARS)}, smeared), r);
      // No lamp that a mark finds may stay as a white dot.
      made.soft = 0.3 * smeared;
    }
  } else {
    float face = faceOf(c), veil = 1.0 - exp(-(0.002 + 0.007 * field(p.xz * 1.1, 2.0)) / max(c, 0.16));
    vec2 on = mod(p.xz - uLaid, PANE), to = min(on, PANE - on);
    // At rest a dot is looked at in two hundred places: a joint thinner than the dot would still be a row of dashes, if each of them found all of it or nothing.
    vec2 line = onLine(to, ${f(JOINT)}, rest ? 0.35 * foot : foot), cut_ = rest ? step(${f(JOINT)}, to) * step(to, vec2(${f(JOINT + GROUND)})) : onLine(to, ${f(JOINT + GROUND)}, foot) - line;
    float seam = max(line.x, line.y), ground = min(max(cut_.x, cut_.y), 1.0 - seam);
    vec3 leaves = face + silverOf(mirror, c);
    if (rest) {
      // From the glass's upper face, or from the silver under it. Both weigh as much, so nothing is left to chance where both show the same.
      float both = leaves.g;
      if (r.x * both < face) { leaves = vec3(both); made.up = vec3(0.0); }
      else leaves = (leaves - face) * both / (both - face);
      // A ground edge faces the joint, and shows, dull as it is, what lies across it and overhead. Of a pane that ends towards the eye it is hidden, and the next one's is seen.
      // It is ground by hand and at no one slope, so a lamp glints along a stretch of it and not at one spot.
      vec2 edge = (0.5 + 0.8 * r.y) * sign(on - 0.5 * PANE) * cut_;
      lean += (dot(v, n + vec3(edge.x, 0.0, edge.y)) > 0.0 ? edge : -edge) + strays(ROUGH_CEILING, r);
      // No lamp that it finds may stay as a white dot.
      made.soft = 0.3 * ground;
    }
    made.leaves *= leaves * (1.0 - veil) * (1.0 - seam) * mix(vec3(1.0), rest ? vec3(${EDGE.leaves.map(f).join(", ")}) : vec3(0.0), ground);
    // On the move no ray looks for what a ground edge shows: walls, most of all. Between the panes there is nothing.
    made.dust = mix(mix(vec3(0.32 * veil), vec3(${EDGE.tone.map(f).join(", ")}) + (rest ? 0.0 : 0.45) * uTone[${id("wall")}].rgb, ground), vec3(0.03), seam);
  }
  made.n = normalize(n + vec3(lean.x, 0.0, lean.y));
  return made;
}
#endif
// How much of the sun the roof lets in to a place, whatever else stands in the room (as sunAt has it), and how far up a ray has to be clear.
float sunOver(vec3 p, float wide, out float up) {
  float far = (uHigh.x - p.y) / uSunWay.y;
  up = p.y > uHigh.y - 0.0005 ? far - 0.008 : (uHigh.y - p.y) / uSunWay.y - BELOW;
  return roofLets(p, far, wide);
}
// The sun where a room has a mirror: what comes straight, and what comes up from a mirror floor, as from a sun as far under the floor as the
// real one is over it. For that a place on the floor has to have the sun, and nothing may stand between. Where the floor waves the light
// gathers and thins.
vec3 sunHere(vec3 p, vec3 n, float wide, vec2 r, bool roof, out float straight) {
  straight = 0.0;
  if (uSunLit.g <= 0.0) return vec3(0.0);
  vec3 s = uSunWay;
  if (uRest > 0.5) {
    float round_ = 6.2831853 * r.y;
    s.xz += 1.2 * sunWide() * sqrt(r.x) * vec2(cos(round_), sin(round_));
  }
  vec3 down = vec3(s.x, -s.y, s.z), q = p;
  float far = p.y / s.y, up = 0.0, lets = 0.0, soft = wide;
  // In three turns: what comes straight to here; what falls on the floor there, and comes up from it; and whether its way from there to here is clear.
  for (int i = 0; i < 3; i++) {
    if (i == 1) {
      if (!SILVERED || p.y < 0.002) break;
      q = vec3(p.x + down.x * far, 0.0, p.z + down.z * far);
      soft += ${f(2 * (SUN_DISC + ROUGH.floor))} * far;
    }
    if (i < 2) {
      lets = max(dot(n, i == 0 ? uSunWay : down), 0.0);
      if (lets > 0.0) {
        float comes = sunOver(q, soft, up);
#ifdef GARDEN
        // What does not come by the roof may come by a window (windows.ts).
        if (comes < 0.002) comes = windowSun(q, sunWide(), soft, up);
#endif
        lets *= comes;
      }
    }
    float most = i < 2 ? up : far - 0.004;
    Met met;
    if (lets > 0.002 && most > 0.002 && meets(i == 1 ? q + vec3(0.0, 0.0008, 0.0) : p + n * 0.0008, i < 2 ? s : down, most, true, met)) lets = 0.0;
    if (i == 0) { straight = lets; lets = 0.0; }
  }
  if (lets > 0.0) lets *= 1.0 + 0.32 * min(far / 3.0, 1.0) * (field(q.xz * 3.1, 8.0) + 0.6 * field(q.xz * 7.7, 9.0) - 0.8);
  return sunny(straight) + coatOf(uSunWay.y) * uMirror[0].rgb * lets;
}
#else
const int GOES = ${BOUNCES.plain};
int mirrorOf(int stuff, vec3 p, vec3 n) { return -1; }
Plate plateOf(int mirror, vec3 p, vec3 n, float c, vec2 foot) { return Plate(n, vec3(0.0), vec3(0.0), vec3(0.0), 0.0, 0.0); }
Plate mirrorAt(int mirror, vec3 p, vec3 v, vec3 n, vec2 foot, vec2 r) { return plateOf(mirror, p, n, 1.0, foot); }
vec3 sunHere(vec3 p, vec3 n, float wide, vec2 r, bool roof, out float straight) { straight = sunAt(p, n, wide, r, roof); return sunny(straight); }
#endif
`;
