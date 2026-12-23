// A mirror floor and a mirror ceiling (D1080): plates of silvered glass laid edge to edge. Part of `photo-shaders.ts`: a ray that meets one goes
// on from there, a little weaker, and what is told here is all that sets a real one apart from none at all. The silver lies under glass as thick
// as a finger, so what stands on it does not touch its own image, and the glass's upper face gives a second, faint one. No plate lies quite true
// or is quite flat, there is a joint between two of them, and people have walked on the floor since it was last wiped.

import { SKY_IN_MIRROR } from "./sky";
import { SUN_DISC } from "./straight";
import { f, id } from "./words";

/** How large the plates are, in metres: on the floor as they are sold, and smaller ones overhead, where somebody has to hold them up. */
export const PLATES = { floor: [1.25, 2.5], ceiling: [1.25, 1.25] } as const;
/** How thick the glass over the silver is, in metres: on the floor it carries people. */
const THICK = { floor: 0, ceiling: 0.004 };
/** How much light bends on its way into it. */
const BENDS = 1.5;
/** What so thick a glass leaves of each colour beside what `SILVER` says of a thin one: who lays a floor of it takes the clear kind, that has only a breath of green left. */
const CLEAR = [0.948, 0.935, 0.948];
/** Where it is cut and ground it is green all the same: what such an edge throws back of the light on it, and what it leaves of what is mirrored there. */
const EDGE = { tone: [0.1, 0.14, 0.125], leaves: [0.68, 0.86, 0.79] };
/** How far out of true a plate lies at most, each way, as a slope (0.0035 is a fifth of a degree): they are laid by hand, and on a ceiling hung. */
const LEAN = { floor: 0.0035, ceiling: 0.0026 };
/** How steep a plate that bellies is at its edge, and how steep the waves are that the rollers of the furnace leave in strong glass, a foot apart. */
const BELLY = 0.0013;
const ROLLED = 0.0006;
/** How uneven a plate rests on what is under it, as the slope of waves two hands to an arm long. Overhead it hangs by its edges, and does so half as much. */
const RESTS = 0.0008;
/** How rough the mirror itself is, as the slope that half of its light goes by: too little to see near by, so what stands on it is sharp and what is far off is soft. */
const ROUGH = { floor: 0.003, ceiling: 0.0012 };
/** The same where a shoe, a hand or a wet mop left its film, and how much of that is seen of itself. */
const SMEARED = 0.035;
const VEILED = 0.06;
/**
 * The mirror floor is no glass: it is dark stone under a clear coat that is polished until it mirrors. How much the coat mirrors seen straight on (at a flat look it is nearly all),
 * and how light the stone under it is, as a share of the floor's own colour: that takes light and shadow as any floor does.
 */
const COAT = 0.18;
const STONE = 0.42;
/** Half the joint between two plates, and how wide the edge beside it is ground off, in metres. */
const JOINT = 0.0008;
const GROUND = 0.0024;
/** The picture of a week's wear (`FLOOR_SCANS`) shows a square so wide, and this much of it lies everywhere: a floor that is wiped every morning is clear between the marks. */
const WORN = 2.6;
const EVERYWHERE = 0.05;
/** How often a ray goes on in a room without a mirror, and in one with a mirror: between two of them it would never end. */
export const BOUNCES = { plain: 3, mirror: 7 };

/**
 * Where the joints run: how far from the middle of the building one of them lies, along x and along z, for the floor and for the ceiling. Whoever
 * lays plates tries them out first, and moves them all until none that has to be cut at a wall is a sliver. `rooms`: left, right, far, near.
 */
export function platesLaid(rooms: readonly (readonly number[])[]): [number, number, number, number] {
  const best = (size: number, from: 0 | 2) => {
    const there = rooms.filter((room) => room[1] > room[0]);
    // How wide the plate is that ends at a wall: from there to the first joint on the room's side.
    const wide = (to: number) => (to % size + size) % size || size;
    const least = (at: number) => Math.min(...there.flatMap((room) => [wide(at - room[from]), wide(room[from + 1] - at)]));
    return Array.from({ length: 50 }, (_, i) => (i / 50) * size).reduce((a, b) => (least(b) > least(a) + 1e-6 ? b : a));
  };
  return [best(PLATES.floor[0], 0), best(PLATES.floor[1], 2), best(PLATES.ceiling[0], 0), best(PLATES.ceiling[1], 2)];
}

/** How the plates lie: the letters on a wall go by it, too, where a mirror shows them. */
export const PLATES_LIE = /* glsl */ `
uniform vec4 uLaid;                  // where the joints run (platesLaid)
const float ROUGH_FLOOR = ${f(ROUGH.floor)}, ROUGH_CEILING = ${f(ROUGH.ceiling)};
vec2 plateSize(int mirror) { return mirror == 0 ? vec2(${PLATES.floor.map(f).join(", ")}) : vec2(${PLATES.ceiling.map(f).join(", ")}); }
vec2 inPlates(int mirror, vec2 p) { return p - (mirror == 0 ? uLaid.xy : uLaid.zw); }
// How far out of true the plate at q of them lies.
vec2 leanOf(int mirror, vec2 q) { return (specks(q / plateSize(mirror), 23 + 10 * mirror) - 0.5) * (mirror == 0 ? ${f(2 * LEAN.floor)} : ${f(2 * LEAN.ceiling)}); }
// The same with all that is not flat in it: it bellies a little, or is hollow, and the furnace's rollers left their waves in it.
vec2 slopeOf(int mirror, vec2 q) {
  vec2 size = plateSize(mirror), on = mod(q, size), mine = specks(q / size, 41 + mirror), out_ = on / size - 0.5;
  // It rests here on what is under it and there on nothing, the worst along its edges, and no two of them do so alike: so nothing straight is straight in it.
  vec2 rests = (sin(on * vec2(11.0, 13.0) + 40.0 * mine) + sin(on.yx * vec2(17.0, 9.0) + 60.0 * mine.yx)) * (0.6 + 3.2 * out_ * out_);
  return leanOf(mirror, q) + (mirror == 0 ? ${f(RESTS)} : ${f(0.5 * RESTS)}) * rests + ${f(4 * BELLY)} * (mine.x - 0.35) * out_ + vec2(0.0, ${f(ROLLED)} * (0.4 + mine.y) * sin(24.0 * on.y + 40.0 * mine.x));
}
// At rest each picture looks by one of all the slopes that so small a place has: the further off what it finds, the further they lie apart, and at a flat look most of all up and
// down. spreads: how rough it is there. r: two numbers of chance.
vec2 alike(float picture) { return fract((picture + 1.0) * vec2(0.7548776662, 0.5698402910)); }
vec2 strays(float spreads, vec2 r) { float much = 0.88 * r.y, way = 44.0 * r.x; return spreads * sqrt(much / (1.0 - much)) * vec2(cos(way), sin(way)); }
// How straight a look that meets the glass so straight, c, goes on through it; and how far along the mirror it comes up again, for the share of its way that goes along it. So much, times c, an image lies deeper than the glass's face.
float inGlass(float c) { return sqrt(1.0 - (1.0 - c * c) / ${f(BENDS ** 2)}); }
float aside(int mirror, float c) { return (mirror == 0 ? ${f((2 * THICK.floor) / BENDS)} : ${f((2 * THICK.ceiling) / BENDS)}) / inGlass(c); }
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
// The sky by way of a mirror: with its clouds, and past the two panes of the roof (sky.ts, PANE_FRAGMENT).
vec3 skySeen(vec3 d) {
  vec3 c = cloudySky(d);
  if (uSunLit.g <= 0.0) return c;
  float past = pow(1.0 - 0.96 * pow(1.0 - min(abs(d.y), 1.0), 5.0), 4.0);
  return c * uBare * past + 0.7 * (1.0 - past) * uUsual;
}

#ifdef GARDEN
#if defined(WORK) || defined(DULL)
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
float coatOf(float c) { return ${f(COAT)} + ${f(1 - COAT)} * pow(1.0 - c, 5.0); }
// What a mirror leaves of a look at q of its plates, joints and all, for whoever sees it in passing. foot: how much of it a dot covers each way.
vec3 leavesOf(int mirror, vec2 q, float c, vec2 foot) {
  vec2 size = plateSize(mirror), on = mod(q, size), line = onLine(min(on, size - on), ${f(JOINT + 0.3 * GROUND)}, foot);
  return (SILVERED && mirror == 0 ? vec3(coatOf(c)) : faceOf(c) + silverOf(mirror, c)) * (0.97 - 0.8 * max(line.x, line.y));
}
// And what the stone there throws back of the light on it: in clouds, and each slab cut from another place in the block.
vec3 stoneOf(vec2 q, float c) {
  float cloud = 0.62 * field(q * 1.9, 31.0) + 0.38 * field(q * 7.3, 32.0) + 0.5 * specks(q / plateSize(0), 57).x;
  return (1.0 - coatOf(c)) * ${f(STONE)} * (0.72 + 0.37 * cloud) * uTone[${id("floor")}].rgb;
}
// A place on a mirror that a ray met. c: how straight. foot: how much of it a dot covers each way.
Plate plateOf(int mirror, vec3 p, vec3 n, float c, vec2 foot) {
  vec2 q = inPlates(mirror, p.xz), lean = leanOf(mirror, q);
  c = clamp(c, 0.03, 1.0);
  return Plate(normalize(n + vec3(lean.x, 0.0, lean.y)), leavesOf(mirror, q, c, foot), vec3(0.006) + (SILVERED && mirror == 0 ? stoneOf(q, c) : vec3(0.0)), vec3(0.0), 0.0, 0.0);
}
#ifndef WORK
// What visitors leave on a mirror floor in a week, from 0 to 1: the mop's strokes, dust, and the marks of shoes, most where they walk along the works and stand about a bench. off: how far off the wall is.
float wornAt(vec2 p, float off) {
  float trod = smoothstep(0.1, 0.8, off) * (1.0 - 0.4 * smoothstep(1.7, 3.0, off));
  for (int i = 0; i < 4; i++) { float by = length(max(abs(p - uStands[i].xy) - abs(uStands[i].zw), 0.0)) - 0.55; trod = max(trod, 1.3 * exp(-9.0 * by * by)); }
  // Read twice, turned and at two sizes that never line up: here the one is seen and there the other, so no shoe is met again.
  vec2 a = (p + uOwn) / ${f(WORN)}, x = dFdx(p) / ${f(WORN)}, y = dFdy(p) / ${f(WORN)};
  mat2 other = mat2(0.654, 0.511, -0.511, 0.654);
  return trod * max(mix(textureGrad(uFloor, a, x, y).r, textureGrad(uFloor, other * a, other * x, other * y).r, smoothstep(0.42, 0.58, field(p * 0.8 + uOwn, 6.0))) - ${f(EVERYWHERE)}, 0.0);
}
// A place on a mirror that is looked at from the way v. r: two numbers of chance. At rest each picture follows one of all the ways the light may have come, as often as it does.
Plate mirrorAt(int mirror, vec3 p, vec3 v, vec3 n, vec2 foot, vec2 r) {
  bool rest = uRest > 0.5;
  float c = clamp(dot(v, n), 0.03, 1.0), face = faceOf(c), worn = 0.0, smeared = 0.0;
  vec3 up = vec3(-v.x, 0.0, -v.z) * aside(mirror, c);
  float off = toWall(p.xz + up.xz);
  // What a sole or a wipe left there lies on the glass as a film: it is hardly seen itself, but blurs what is seen in it.
  if (SILVERED && mirror == 0) { worn = wornAt(p.xz, off); smeared = ${f(SMEARED)} * smoothstep(0.03, 0.45, worn); }
  else worn = 0.1 * field(p.xz * 1.1, 2.0);
  vec2 size = plateSize(mirror), q = inPlates(mirror, p.xz), on = mod(q, size), to = min(on, size - on), lean = slopeOf(mirror, q);
  // At rest a dot is looked at in two hundred places: a joint thinner than the dot would still be a row of dashes, if each of them found all of it or nothing.
  vec2 line = onLine(to, ${f(JOINT)}, rest ? 0.35 * foot : foot), cut_ = rest ? step(${f(JOINT)}, to) * step(to, vec2(${f(JOINT + GROUND)})) : onLine(to, ${f(JOINT + GROUND)}, foot) - line;
  float seam = max(line.x, line.y), ground = min(max(cut_.x, cut_.y), 1.0 - seam);
  // A thin veil hides more of what is behind it the flatter it is looked at.
  float veil = 1.0 - exp(-(0.002 + ${f(VEILED)} * worn) / max(c, 0.1));
  bool stone = SILVERED && mirror == 0;
  Plate made = Plate(n, stone ? vec3(coatOf(c)) : face + silverOf(mirror, c), vec3(0.5 * veil) + (stone ? stoneOf(q, c) : vec3(0.0)), up, 0.0, smeared + (mirror == 0 ? ROUGH_FLOOR : ROUGH_CEILING));
  if (rest) {
    // From the glass's upper face, or from the silver under it. Both weigh as much, so nothing is left to chance where both show the same.
    float both = made.leaves.g;
    if (stone) {} else if (r.x * both < face) { made.leaves = vec3(both); made.up = vec3(0.0); }
    else made.leaves = (made.leaves - face) * both / (both - face);
    // A ground edge faces the joint, and shows, dull as it is, what lies across it and overhead. Of a plate that ends towards the eye it is hidden, and the next one's is seen.
    // It is ground by hand and at no one slope, so a lamp glints along a stretch of it and not at one spot.
    vec2 edge = (0.5 + 0.8 * r.y) * sign(on - 0.5 * size) * cut_;
    lean += dot(v, n + vec3(edge.x, 0.0, edge.y)) > 0.0 ? edge : -edge;
    // All dots of a picture stray alike by as much as the mirror does everywhere, so that leaves no grain; and each its own way where a mark lies.
    lean += strays(mirror == 0 ? ROUGH_FLOOR : ROUGH_CEILING, alike(uFrame)) + strays(smeared, r);
    // No lamp that one of the wide ones finds may stay as a white dot.
    made.soft = max(0.3 * ground, 0.6 * smeared);
  }
  made.n = normalize(n + vec3(lean.x, 0.0, lean.y));
  // What would come up under a wall is dark.
  made.leaves *= step(0.0, off) * (1.0 - 1.6 * veil) * (1.0 - seam) * mix(vec3(1.0), rest ? vec3(${EDGE.leaves.map(f).join(", ")}) : vec3(0.0), ground);
  // On the move no ray looks for what a ground edge shows: walls, most of all.
  vec3 cut = (stone ? 1.5 * made.dust : vec3(${EDGE.tone.map(f).join(", ")})) + (rest ? 0.0 : 0.45) * uTone[${id("wall")}].rgb;
  made.dust = mix(mix(made.dust, cut, ground), vec3(0.03), seam);
  return made;
}
#endif
// How much of the sun the roof lets in to a place, whatever else stands in the room (as sunAt has it), and how far up a ray has to be clear.
float roofLets(vec3 p, float wide, out float up) {
  bool high = p.y > uHigh.y - 0.0005;
  float far = (uHigh.x - p.y) / uSunWay.y;
  up = high ? far - 0.008 : (uHigh.y - p.y) / uSunWay.y - 0.02;
  vec2 q = p.xz + uSunWay.xz * far, slant = sqrt(1.0 + uSunWay.xz * uSunWay.xz / (uSunWay.y * uSunWay.y)), soft = (${f(SUN_DISC)} * far + 0.5 * wide) * slant;
  for (int i = 0; i < 2; i++) {
    vec4 roof = uRoof[i];
    vec2 at = q - roof.xy;
    if (abs(at.x) > roof.z + 0.1 || abs(at.y) > roof.w + 0.1) continue;
    if (high) return 1.0;
    float seen = between(at.x, vec2(uRim.x - roof.z, roof.z - uRim.y), soft.x) * between(at.y, vec2(uRim.z - roof.w, roof.w - uRim.w), soft.y) * (1.0 - between(at.x, uBars.xy, soft.x));
    float bar = floor((at.y + roof.w - 0.5 * (uBars.z + uBars.w)) / uPanes[i] + 0.5);
    if (bar > 0.5 && bar < 2.0 * roof.w / uPanes[i] - 0.5) seen *= 1.0 - between(at.y + roof.w - bar * uPanes[i], uBars.zw, soft.y);
    return seen;
  }
  return 0.0;
}
// The sun where a room has a mirror: what comes straight, and what comes up from a mirror floor, as from a sun as far under the floor as the
// real one is over it. For that a place on the floor has to have the sun, and nothing may stand between. Where the plates wave the light
// gathers and thins, and their joints throw lines of shadow.
vec3 sunHere(vec3 p, vec3 n, float wide, vec2 r, bool roof, out float straight) {
  straight = 0.0;
  if (uSunLit.g <= 0.0) return vec3(0.0);
  vec3 s = uSunWay;
  if (uRest > 0.5) {
    vec3 a = normalize(cross(s, vec3(0.0, 1.0, 0.0))), b = cross(a, s);
    float round_ = 6.2831853 * r.y;
    s = normalize(s + ${f(SUN_DISC)} * sqrt(r.x) * (cos(round_) * a + sin(round_) * b));
  }
  vec3 down = vec3(s.x, -s.y, s.z);
  float up = 0.0, on = 0.0, back = 0.0, facing = dot(n, uSunWay), under = p.y > 0.002 && uMirror[0].a > 0.5 ? dot(n, down) : 0.0, far = p.y / s.y, blur = wide + ${f(2 * SUN_DISC)} * far, waves = 1.0;
  vec3 q = vec3(p.x + down.x * far, 0.0, p.z + down.z * far);
  // Each plate sends its share of the patch a little aside.
  if (under > 0.0) q.xz -= 2.0 * p.y * leanOf(0, inPlates(0, q.xz));
  if (facing > 0.0) straight = facing * roofLets(p, wide, up);
  if (under > 0.0) {
    back = under * roofLets(q, blur, on);
    vec2 plate = vec2(${PLATES.floor.map(f).join(", ")}), at = mod(inPlates(0, q.xz), plate), line = onLine(min(at, plate - at), ${f(JOINT + 0.3 * GROUND)}, vec2(1.4 * blur));
    waves = (1.0 - 0.9 * max(line.x, line.y)) * (1.0 + 0.32 * min(far / 3.0, 1.0) * (field(q.xz * 3.1, 8.0) + 0.6 * field(q.xz * 7.7, 9.0) - 0.8));
  }
  bool side = false;
#ifdef GARDEN
  // What does not come by the roof may come by a window (windows.ts), which looks for itself whether its way is clear.
  if (straight < 0.002 && facing > 0.0) { straight = facing * windowSun(p, n, ${f(SUN_DISC)}, wide, r); up = 0.0; }
  if (back < 0.002 && under > 0.0) { back = under * windowSun(q, vec3(0.0, 1.0, 0.0), ${f(SUN_DISC)}, blur, r); side = true; }
#endif
  back *= waves;
  // Up to the roof from here; down to the floor; and from there up to the roof.
  for (int i = 0; i < 3; i++) {
    if ((i == 0 ? straight : back) < 0.002 || i == 2 && side) continue;
    float most = i == 0 ? up : i == 1 ? far - 0.004 : on;
    Met met;
    if (most > 0.002 && meets(i == 2 ? q + vec3(0.0, 0.0008, 0.0) : p + n * 0.0008, i == 1 ? down : s, most, true, met)) { if (i == 0) straight = 0.0; else back = 0.0; }
  }
  return vec3(straight) + coatOf(uSunWay.y) * back;
}
#else
const int GOES = ${BOUNCES.plain};
int mirrorOf(int stuff, vec3 p, vec3 n) { return -1; }
Plate plateOf(int mirror, vec3 p, vec3 n, float c, vec2 foot) { return Plate(n, vec3(0.0), vec3(0.0), vec3(0.0), 0.0, 0.0); }
Plate mirrorAt(int mirror, vec3 p, vec3 v, vec3 n, vec2 foot, vec2 r) { return plateOf(mirror, p, n, 1.0, foot); }
vec3 sunHere(vec3 p, vec3 n, float wide, vec2 r, bool roof, out float straight) { straight = sunAt(p, n, wide, r, roof); return vec3(straight); }
#endif
`;
