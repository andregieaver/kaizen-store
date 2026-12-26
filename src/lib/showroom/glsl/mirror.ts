// A mirror floor and a mirror ceiling (D1080). Part of `photo-shaders.ts`: a ray that meets one goes on from there, weaker, and what is told here is
// all that sets a real one apart from none at all. Overhead hang cassettes of polished aluminium, as over the cars of a lift: a picture that is mirrored
// across the joint between two of them is broken there, and a little drawn. The floor is no metal: one that throws back all it is shown is taken for the room's picture upside down. It is dark stone, poured in one go under a clear coat and polished
// until it mirrors: a third of the light at one's feet and nearly all of it far off, and under that lie the stone's own light and shadow. No cassette
// hangs quite true, no mirror is quite flat, and people have walked on the floor since it was last wiped.

import { MARKS } from "../marks";
import { COATED, LAID } from "../photo-look";
import { LEDGE } from "../solid";
import { SKY_IN_MIRROR } from "./sky";
import { SUN_DISC } from "./patch";
import { BURNT_OUT } from "./windows";
import { f, id } from "./words";

/** How large the cassettes overhead are, in metres, across the room and along it. The floor has no joints at all: lines ruled over all that is seen in it were taken for a drawing. */
export const PLATES = [0.6, 1.2] as const;
/** The room's light was traced with the breath of green that silver behind glass has (`SILVER` in photo-look.ts): so much of each colour makes it bare metal. */
const BARE = [1, 0.973, 0.994];
/** How far out of true a cassette hangs at most, each way, as a slope: a fifth of a degree. The next one leans the other way, so that none lies in line with its neighbour by chance. */
export const LEAN = { least: 0.0012, most: 0.0042 };
/** How steep one that bellies is at its edge, how steep the long wave is that its sheet was rolled with, and those from hanging by its edges. */
const BELLY = 0.004;
const ROLLED = 0.0017;
const HANGS = 0.0009;
/** And the buckles a hand's breadth wide that the folding of its edges left in it: judges took a mirrored picture whose frame was straight as a ruler for a computer's. */
export const BUCKLED = 0.0006;
/** Round the opening in the roof the cassettes end in a flat frame so wide, in metres: without one what they show broke off in the air, and looked like a mistake in the picture. */
export const FRAMED = 0.035;
/** And how wide the gap is that is left between that frame and the last cassette. */
export const GAP = 0.009;
/** How steep the waves are that a floor sets in when it is poured, an arm to a step long: what is straight in the room swims a little in it. */
export const WAVES = 0.002;
/** And its ripples, an arm long and shorter: where all that a floor shows was soft alone, and evenly so, judges took it for a picture that had been blurred. Twice as steep, a frame in it was as wavy as in water. */
export const RIPPLES = 0.0014;
/**
 * How rough the mirror itself is, as the slope that half of its light goes by: too little to see near by, so what stands on it is sharp and what is far off is soft. The ceiling's metal is
 * the clearer one: whoever chooses it wants to see the room up there, works and all, only not so well that a label could be read.
 */
export const ROUGH = { floor: 0.005, ceiling: 0.0013 };
/**
 * And by how much more where people walk along the works: there the polish is worn dull. It changes from step to step, never from one dot to the next, as no more than the edges of the
 * marks do: where the blur itself changed with those, all that is seen in the floor would have ragged edges.
 */
const WALKED = 0.002;
/** So much of what the floor mirrors goes far astray in its coat: where a thing stands on it that light still finds the thing, and further off, by so much a metre, all the room. */
const HAZE = { most: 0.3, metre: 0.45 };
/**
 * How thick the film lies that a mop leaves: as the share of a look straight down that ends in it. The flatter one looks, the more of it there is in the way. Dust shows itself.
 * The grease of a sole does not: it throws what it is shown a good way aside, by such a slope, so a mark is seen against the light and hardly elsewhere. How much of it a mark throws so is the
 * same from near and from far: with as much more as the film has, the marks in the next room lay as dark dashes over the pool of light that is mirrored there. And by so much it dulls the
 * polish, so that it is seen before an even wall, too, if one looks for it.
 */
const FILM = 0.06;
const MARKED = 0.4;
const DULLED = 0.3;
/** Near the eye, where one looks down on it, a film that thin is hardly there. But it is what tells a floor from a blurred picture there: so it is thicker by this, and no thicker where it was seen before. */
const NEAR_FILM = 2.5;
const SMEARS = 0.05;
/** By how much of the light one cassette at most throws back less than another. The mean of them all is the metal's. */
const UNLIKE = 0.07;
/** So much of what polished metal mirrors is a pale veil: it is wiped, never clear. */
const MILKY = 0.025;
/** Up to a wall no mop goes: what is left there darkens the floor's last two fingers' breadths by so much at its edge. */
const UNWIPED = 0.4;
/** Half the joint between two cassettes, and how wide the bend is by which a sheet goes up into it, in metres. */
const JOINT = 0.0015;
const BEND = 0.002;
/** The picture of what lies on the floor a day after it was wiped (`FLOOR_SCANS`) shows a square so wide. */
const WORN = 2.6;
/** How often a ray goes on in a room without a mirror, and in one with a mirror: between two of them it would never end. */
export const BOUNCES = { plain: 3, mirror: 7 };

/**
 * Where the joints overhead run: how far from the middle of the building one of them lies, along x and along z. Whoever
 * hangs cassettes tries them out first, and moves them all until none that has to be cut at a wall is a sliver. `rooms`: left, right, far, near.
 */
export function platesLaid(rooms: readonly (readonly number[])[]): [number, number] {
  const best = (size: number, from: 0 | 2) => {
    const there = rooms.filter((room) => room[1] > room[0]);
    // How wide the one is that ends at a wall: from there to the first joint on the room's side.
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
// How far out of true a mirror is at p. clear: how much shows of what is a hand's breadth wide in it.
vec2 slopeOf(int mirror, vec2 p, float clear) {
  // The floor ran and set in slow waves, no two alike, and in ripples, here more and there less.
  if (mirror == 0) {
    vec2 ripples = sin(p.yx * vec2(16.2, 13.8) + 2.2 * sin(p * vec2(6.6, 8.4) + 1.7 * sin(p.yx * vec2(3.0, 3.6))));
    return ${f(WAVES)} * sin(p * vec2(9.0, 7.6) + 2.0 * sin(p.yx * vec2(3.1, 3.7))) + ${f(RIPPLES)} * clear * (1.0 + 0.7 * sin(2.3 * p.x + 1.3 * sin(1.9 * p.y))) * ripples;
  }
  vec2 q = p - uLaid, on = mod(q, PANE), mine = specks(q / PANE, 42), out_ = on / PANE - 0.5;
  // A sheet hangs here by its frame and there by nothing, the worst along its edges, and no two of them do so alike: so nothing straight is straight in it.
  vec2 hangs = (sin(on * vec2(11.0, 13.0) + 40.0 * mine) + sin(on.yx * vec2(17.0, 9.0) + 60.0 * mine.yx)) * (0.6 + 3.2 * out_ * out_);
  // Nearest to its folded edges it is buckled, one sheet more than the next: what is straight in the room shivers there.
  vec2 buckles = (0.5 + mine.y) * (0.1 + 3.6 * out_ * out_) * sin(on.yx * vec2(41.0, 37.0) + 2.2 * sin(on * vec2(13.0, 9.0) + 50.0 * mine) + 70.0 * mine.yx);
  // And it bellies a little, or is hollow, and the mill's rollers left a long wave in it.
  vec2 leans = mix(vec2(${f(LEAN.least)}), vec2(${f(LEAN.most)}), specks(q / PANE, 33));
  return (mod(dot(floor(q / PANE), vec2(1.0)), 2.0) < 0.5 ? leans : -leans) + ${f(HANGS)} * hangs + ${f(BUCKLED)} * clear * buckles + ${f(4 * BELLY)} * (mine.x - 0.35) * out_ + vec2(0.0, ${f(ROLLED)} * (0.4 + mine.y) * sin(8.0 * on.y + 40.0 * mine.x));
}
// At rest each picture looks by one of all the slopes that so small a place has: the further off what it finds, the further they lie apart, and at a flat look most of all up and
// down. spreads: how rough it is there. r: two numbers of chance. The way it leans goes round once with the first: where it went round seven times the same looks came again and again,
// and two hundred pictures were as rough as fifty are now.
vec2 alike(float picture) { return fract((picture + 1.0) * vec2(0.7548776662, 0.5698402910)); }
vec2 strays(float spreads, vec2 r) { float much = 0.82 * r.y, way = 6.2831853 * r.x; return spreads * sqrt(much / (1.0 - much)) * vec2(cos(way), sin(way)); }
`;

/** What a room without a mirror has of this is told at its end: nothing but `insideOf`, which black lacquer goes by too, so its programs are hardly longer than they were. */
export const MIRROR = /* glsl */ `
// n: the way it faces there. leaves: what it leaves of the light. dust: what is seen of itself, as a share of the light on it. soft: how blurred this one ray is. spreads: how far the
// mirror itself spreads what it shows, as a slope.
struct Plate { vec3 n; vec3 leaves; vec3 dust; float soft; float spreads; };
// On the move a dot has one ray, and what a mirror shows has no other smoothing of its edges. So a ray that meets a piece less than a dot from
// where that piece ends lets the rest of the dot go by. Told here: how far inside the piece it lies, in dots and 1 at most, and in past a place
// half a dot beyond the edge. one: how wide a dot is there. shares: how much of the dot is the piece's besides, if the next one goes on where it
// ends and if it stands alone, and how far off along the ray it ends.
float insideOf(Met met, int stuff, int work, vec3 q, vec3 d, float one, out vec3 past, out vec3 shares) {
  vec4 u = pieceDot(met.piece, 1), v = pieceDot(met.piece, 2);
  past = q;
  shares = vec3(0.0);
  if (u.w >= 0.0) return 1.0;
  float a = length(u.xyz), b = length(v.xyz);
  vec3 U = u.xyz / a, W = v.xyz / b, x = cross(d, W), y = cross(d, U);
  // In dots both ways, as wide as it is seen by whoever looks along the piece.
  vec2 slant = max(abs(vec2(dot(U, x), dot(W, y))) / max(vec2(length(x), length(y)), vec2(1e-4)), vec2(0.1)), wide = slant / (vec2(a, b) * one), in_ = min(met.st, 1.0 - met.st) * wide;
  bool up = in_.y < in_.x, thin = false;
  vec3 way = up ? W : U;
  float at = up ? met.st.y : met.st.x, w = up ? wide.y : wide.x, side = at - 0.5;
#ifndef STILL
  // The cut edge of a work's card, or the lip of its frame, may be thinner than a dot. Those few rays that met it made a white dot each along the picture's edge, or a dark one. So its dot
  // is shared with what lies further in, as the dots beside it are, and stands in the light of that.
  thin = w < 1.0 && work >= 0;
  if (thin) side = dot(way, texelFetch(uHung, ivec2(3, work), 0).xyz - q);
#endif
  float off = (side < 0.0 ? at : 1.0 - at) * w;
  way *= sign(side) * one / (up ? slant.y : slant.x);
  past += way * (off + 0.5);
  shares.z = met.far + dot(way, d) * off;
  if (thin) { shares.xy = vec2(min(0.5 + off, 0.95)); return 0.0; }
  // What is hardly wider than a dot would all but vanish where it stands alone, and a light everywhere: there it is reckoned as further in.
  float alone = min(off / min(0.35 * w, 1.0), 1.0), own = shines(stuff) ? alone : clamp(off, 1e-4, 1.0);
  shares.xy = vec2(min(w - off, 0.5), alone - own);
  return own;
}
#ifdef MIRRORS
uniform vec4 uMirror[2];             // the mirror floor and the mirror ceiling: what each leaves of the light, and whether it is there
const int GOES = ${BOUNCES.mirror};  // how often a ray may go on
const float MILKY = ${f(MILKY)};

${PLATES_LIE}${SKY_IN_MIRROR}
// The sky by way of a mirror: with its clouds, and by day as the panes show it (sky.ts).
vec3 skySeen(vec3 d) {
  float held;
  vec3 c = cloudySky(d);
  return uSunLit.g > 0.0 ? daySeen(c, d, held) : c;
}

#ifdef GARDEN
${BURNT_OUT}
// By day as the window itself has it.
vec3 gardenShown(vec3 c) { float times; return uGardenLit.w > 0.0 ? burntOut(c, uShows, 1.0, times) : c; }
#if defined(WORK) || defined(DULL) && LAID != ${LAID.indexOf("mirror")}
vec3 gardenSeen(vec3 p, vec3 d, int by) { return gardenShown(gardenAt(p, d, uDot)); }
#else
uniform sampler2D uGardenIn;         // the garden as an eye behind the mirror sees it, for the floor and for the ceiling (photo-garden.ts)
uniform mat4 uGardenSees[2];         // where in it a place is
uniform vec2 uGardenEnd;             // and how much of it is drawn: nothing on a phone, on the move
// The garden along a ray that a mirror sent out of the room at p. by: the mirror, if it was one alone.
vec3 gardenSeen(vec3 p, vec3 d, int by) {
  vec3 c;
  if (by > 1 || uGardenEnd.x <= 0.0) c = gardenAt(p, d, uDot);
  else {
    // What stands far off is seen where its direction is: so the plates' lean and waves show in it.
    vec4 at = uGardenSees[by] * vec4(p + 40.0 * d, 1.0);
    c = outdoors(textureLod(uGardenIn, clamp(at.xy / at.w, vec2(0.0), uGardenEnd), 0.0).rgb, uGardenLit);
  }
  return gardenShown(c);
}
#endif
#endif
// The opening in the ceiling that a place there belongs to, and how far off it is: past its sides across x, and past those across z.
vec4 openingAt(vec2 p) { return abs(p.y - uRoof[1].y) < uRoof[1].w + 0.1 ? uRoof[1] : uRoof[0]; }
vec2 offOpening(vec2 p) { vec4 roof = openingAt(p); return abs(p - roof.xy) - roof.zw; }
// How much of a dot the gap takes in which the last cassettes end. off: as offOpening has it. foot: how much of the ceiling the dot covers each way. The frame asks for it as well as they do: where
// they alone knew of it, a gap finer than a dot was a row of black dashes on a walk.
float gapAt(vec2 off, vec2 foot) {
  float to = max(off.x, off.y) - ${f(FRAMED)}, one = off.x > off.y ? foot.x : foot.y;
  return clamp((min(to + 0.5 * one, ${f(GAP)}) - max(to - 0.5 * one, 0.0)) / one, 0.0, 1.0);
}
// Which mirror a piece is: 0 the floor, 1 the ceiling itself (not the wells in it, nor the frame round them, nor the ledge under it), or -1.
int mirrorOf(int stuff, vec3 p, vec3 n) {
  if (stuff == ${id("floor")}) return uMirror[0].a > 0.5 ? 0 : -1;
  vec2 off = offOpening(p.xz);
  return stuff == ${id("ceiling")} && uMirror[1].a > 0.5 && n.y < -0.5 && p.y > uHigh.y - 0.002 && max(off.x, off.y) > ${f(FRAMED)} ? 1 : -1;
}
// How much of a dot that covers so much of a line's surroundings the line itself takes: to is how far off it is.
vec2 onLine(vec2 to, float half_, vec2 foot) { return clamp((min(to + 0.5 * foot, vec2(half_)) - max(to - 0.5 * foot, vec2(-half_))) / foot, 0.0, 1.0); }
// What the metal leaves of a look that meets it so straight, c.
vec3 metalOf(float c) { return mix(uMirror[1].rgb * vec3(${BARE.map(f).join(", ")}), vec3(1.0), pow(1.0 - c, 5.0)); }
// How much of a look that meets the floor so straight, c, its coat throws back: the rest goes on into the stone.
float coatOf(float c) { return ${f(COATED.mirrors)} + ${f(1 - COATED.mirrors)} * pow(1.0 - c, 5.0); }
// And how much of what comes from so far off goes astray in it: as much light comes from all the room instead.
float palesOf(float far) { return ${f(HAZE.most)} * (1.0 - exp(-${f(HAZE.metre)} * far)); }
// What a mirror leaves of a look at p, joints and all, for whoever sees it in passing. foot: how much of it a dot covers each way.
vec3 leavesOf(int mirror, vec2 p, float c, vec2 foot) {
  if (SILVERED && mirror == 0) return 0.97 * coatOf(c) * uMirror[0].rgb;
  vec2 on = mod(p - uLaid, PANE), line = onLine(min(on, PANE - on), ${f(JOINT + 0.3 * BEND)}, foot);
  return metalOf(c) * (0.97 - 0.9 * max(line.x, line.y));
}
// And what the stone there throws back of the light on it: in soft clouds a step or two wide, as it ran.
vec3 stoneOf(vec2 p, float c) {
  float cloud = 0.7 * field(p * 0.65 + uOwn, 31.0) + 0.3 * field(p * 2.3, 32.0);
  return (1.0 - coatOf(c)) * ${f(COATED.stone)} * (0.55 + 0.9 * cloud) * uMirror[0].rgb * uTone[${id("floor")}].rgb;
}
// How much of a mirror's small ripples and buckles a dot shows that covers so much of it. On the move one ray stands for a dot: far off it would find now a ripple's one side and now its other, and the
// mirror would crawl. There they only soften what is in it.
float clearIn(vec2 foot) { return uRest > 0.5 ? 1.0 : 1.0 - smoothstep(0.05, 0.11, max(foot.x, foot.y)); }
// A place on a mirror that a ray met. c: how straight. foot: how much of it a dot covers each way.
Plate plateOf(int mirror, vec3 p, vec3 n, float c, vec2 foot) {
  vec2 lean = slopeOf(mirror, p.xz, clearIn(foot));
  c = clamp(c, 0.03, 1.0);
  return Plate(normalize(n + vec3(lean.x, 0.0, lean.y)), leavesOf(mirror, p.xz, c, foot), vec3(0.006) + (SILVERED && mirror == 0 ? stoneOf(p.xz, c) : vec3(0.0)), 0.0, 0.0);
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
  float c = clamp(dot(v, n), 0.03, 1.0), clear = clearIn(foot);
  vec2 lean = slopeOf(mirror, p.xz, clear);
  Plate made = Plate(n, vec3(1.0), vec3(0.0), 0.0, ROUGH_CEILING);
  if (SILVERED && UNDER && mirror == 0) {
    float off = toWall(p.xz);
    // What a mop left there takes from the mirror, the more the flatter one looks, and shows itself instead: pale before a dark wall, dull before a white one, and bright in the sun.
    vec3 worn = wornAt(p.xz, off);
    float veil = 1.0 - exp(-(0.002 + ${f(FILM)} * worn.x) * (${f(NEAR_FILM)} + ${f(1 - 0.16 * NEAR_FILM)} / max(c, 0.16))), mark = min(worn.y * worn.z, 1.0);
    made.leaves *= (1.0 - veil) * (1.0 - ${f(DULLED)} * mark) * coatOf(c) * uMirror[0].rgb;
    made.dust = (0.32 * veil + 0.07 * mark + stoneOf(p.xz, c)) * (1.0 - ${f(UNWIPED)} * exp(-max(off, 0.0) * 60.0));
    // Under the film's strokes it is softer, and between them clearer.
    made.spreads = ROUGH_FLOOR * (0.5 + 1.45 * worn.x) + ${f(WALKED)} * worn.z + ${f(RIPPLES)} * (1.0 - clear);
    if (rest) {
      float smeared = step(fract(13.0 * r.x), ${f(MARKED)} * mark);
      lean += strays(mix(made.spreads, ${f(SMEARS)}, smeared), r);
      // No lamp that a mark finds may stay as a white dot.
      made.soft = 0.3 * smeared;
    }
  } else {
    // Dust, and what the cloth left that went over it when it was hung.
    float veil = 1.0 - exp(-(0.002 + 0.006 * field(p.xz * 1.1, 2.0)) / max(c, 0.16));
    vec2 q = p.xz - uLaid, on = mod(q, PANE), to = min(on, PANE - on);
    // At rest a dot is looked at in two hundred places: a joint thinner than the dot would still be a row of dashes, if each of them found all of it or nothing.
#ifdef STILL
    vec2 line = onLine(to, ${f(JOINT)}, 0.35 * foot), bend = step(${f(JOINT)}, to) * step(to, vec2(${f(JOINT + BEND)}));
#else
    // On the move no ray looks for what the bends show by which two sheets go up into their joint: it is as much wider as those darken it.
    vec2 line = onLine(to, ${f(JOINT + 0.3 * BEND)}, foot), bend = vec2(0.0);
#endif
    // Round the opening the last of them ends in a gap as wide as a finger, before the frame there: by that one sees where the mirror ends, and with it what stands in it.
    float seam = max(max(line.x, line.y), gapAt(offOpening(p.xz), foot)), bent = min(max(bend.x, bend.y), 1.0 - seam);
    if (rest) {
      // Where a sheet bends up into the joint it shows what lies across it. Of one that ends towards the eye that is hidden, and the next one's is seen.
      // It is round there, so a lamp glints along a stretch of it and not at one spot.
      vec2 edge = 1.3 * r.y * sign(on - 0.5 * PANE) * bend;
      lean += dot(v, n + vec3(edge.x, 0.0, edge.y)) > 0.0 ? edge : -edge;
      lean += strays(ROUGH_CEILING, r);
      // No lamp that one finds may stay as a white dot there, nor the strips along the walls as a row of dashes.
      made.soft = 0.5 * bent;
    }
    // And no two sheets came off the mill alike: each throws back a breath more or less than the next.
    made.leaves = metalOf(c) * (1.0 - veil) * (1.0 - seam) * (1.0 + ${f(UNLIKE)} * (0.5 - speck(vec3(q / PANE, 51.0))));
    // Between two sheets there is nothing.
    made.dust = mix(vec3(0.32 * veil), vec3(0.03), seam);
  }
  made.n = normalize(n + vec3(lean.x, 0.0, lean.y));
  return made;
}
#if defined(GLOSS) || defined(STILL) && !defined(WALLS) && !defined(WORK)
// The duct up a wall, or the cable (loose in paint.ts), where a mirror shows it: a line that goes on overhead and is broken at each joint. On a white wall by day there is little else by which one sees
// that what hangs there is a mirror and no matt grey board. d: the way of the look.
void looseMet(inout Face s, vec3 p, vec3 n, vec3 d, float wide) {
  vec4 room = wallsAt(p), run = uMarks[${MARKS} + int(uDoor.x > 0.0 && p.z < uDoor.w + 0.001)];
  vec3 a = vec3(n.z, 0.0, -n.x), off = p - run.xyz;
  if (abs(dot(off, n)) + 0.2 * abs(dot(off, a)) > 0.012 || off.y < 0.0) return;
  loose(s, -d, n, a, vec2(dot(off, a), off.y), run.w, wide);
  // Its flank has the more light the more it is turned to the room's middle (comes).
  s.tone *= 1.0 + 0.06 * dot(vec3(room.x + room.y, 0.0, room.z + room.w) - 2.0 * p, s.n - n);
}
#endif
#ifdef BEADS
// The strips on the ledge, seen in the ceiling, are finer than a dot. On a walk a dot has one look, and that met one here and missed it there: a string of beads. So each look that comes down
// along a wall is told how much of it they take, met or not: they lie .04 off the wall in lengths of two metres or so, and between two of them a hand's breadth is dark (solid.ts, taped in lamps.ts).
// wide: how wide the look is where it begins, and by how much more a metre.
uniform vec3 uPipes[2];              // the lowest and the highest corner of the pipes' box (breaks.ts, pipesOf)
vec3 stripsSeen(vec3 p, vec3 d, vec2 wide) {
  vec4 room = uDoor.x > 0.0 && p.z < uDoor.w + 0.07 ? uWalls[1] : uWalls[0];
  vec2 to = (vec2(d.x > 0.0 ? room.y - 0.04 : room.x + 0.04, d.z > 0.0 ? room.w - 0.04 : room.z + 0.04) - p.xz) / d.xz;
  bool x = to.x < to.y;
  float far = min(to.x, to.y), one = (wide.x + wide.y * far) / abs(x ? d.x : d.z), up = p.y + d.y * far - uHigh.y + ${f(LEDGE.under - 0.009)};
  vec2 ends = x ? room.zw : room.xy;
  // In the first room two of the ledges end at the pipes' box, which stands in the corner between them.
  vec2 low = x ? uPipes[0].zx : uPipes[0].xz, high = x ? uPipes[1].zx : uPipes[1].xz, at = p.xz + d.xz * far;
  if (room == uWalls[0] && low.y < (x ? at.x : at.y) && high.y > (x ? at.x : at.y)) ends = low.x > ends.x + 0.001 ? vec2(ends.x, low.x) : vec2(high.x, ends.y);
  ends += vec2(0.08, -0.08);
  float on = (x ? p.z + d.z * far : p.x + d.x * far) - ends.x, run = ends.y - ends.x, each = run / max(2.0, floor(run / 2.1 + 0.5)), along = mod(on, each);
  float takes = clamp((min(up + 0.5 * one, 0.0057) - max(up - 0.5 * one, -0.0057)) / one, 0.0, 1.0) * clamp(0.5 + (min(along, each - along) - 0.06) / one, 0.0, 1.0) * step(0.0, on) * step(on, run);
  vec3 lit = 0.7 * held(uStripLit[0], 60.0);
  // As it is added up at rest, pressed together with what lies beside it (film.ts).
  return takes * lit / (1.0 + (1.0 - takes) * max(lit.r, max(lit.g, lit.b)));
}
#endif
// The frame round the opening: metal, painted white, flat, with a rounded rim, and its four lengths meet in a mitre.
void framed(inout Face s, vec2 p, vec3 n, float wide, vec2 foot) {
  vec2 from = p - openingAt(p).xy, a = offOpening(p), edge = vec2(max(a.x, a.y), 0.0);
  edge.y = ${f(FRAMED)} - edge.x;
  vec2 rim = (1.0 - smoothstep(vec2(0.0), vec2(max(0.004, 1.5 * wide)), edge)) * min(1.0, 0.004 / max(wide, 0.004));
  float mitre = min(a.x, a.y) > 0.0 ? 1.0 - smoothstep(0.0005, 0.0005 + wide, abs(a.x - a.y)) : 0.0;
  s = Face(vec3(0.74, 0.73, 0.71) * (1.0 - 0.3 * rim.y) * (1.0 - 0.5 * mitre * min(1.0, 0.001 / max(wide, 0.001))), 0.38, 0.04, n);
  s.tone = mix(s.tone, vec3(0.03), gapAt(a, foot));
  s.n = normalize(n + 0.6 * (rim.y - rim.x) * (a.x > a.y ? vec3(sign(from.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(from.y))));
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
      soft += ${f(2 * (SUN_DISC + ROUGH.floor + RIPPLES / 2))} * far;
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
Plate plateOf(int mirror, vec3 p, vec3 n, float c, vec2 foot) { return Plate(n, vec3(0.0), vec3(0.0), 0.0, 0.0); }
Plate mirrorAt(int mirror, vec3 p, vec3 v, vec3 n, vec2 foot, vec2 r) { return plateOf(mirror, p, n, 1.0, foot); }
vec3 sunHere(vec3 p, vec3 n, float wide, vec2 r, bool roof, out float straight) { straight = sunAt(p, n, wide, r, roof); return sunny(straight); }
#endif
`;
