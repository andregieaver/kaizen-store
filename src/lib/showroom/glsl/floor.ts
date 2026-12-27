// What the floor is made of (D1080): poured concrete, or boards, blocks, slabs and tiles laid one beside the other. Part of `photo-shaders.ts`.
//
// Every piece that is laid reads its scan at a place of its own, turned its own way, and has its own shade, its own shine and a lean of its
// own: that is what breaks a mirror picture from board to board. All of it is told as shares of the floor's colour that come to 1 taken over
// the floor, for that colour is all the tracer knows of it (`tracedColours()`).

import { BLACK, LAID } from "../photo-look";
import type { FloorKey } from "../options";
import { LEAF, SKIRT, SLAT } from "../solid";
import { f } from "./words";

const laid = (floor: FloorKey) => `LAID == ${LAID.indexOf(floor)}`;
/**
 * How wide a board is, and how far apart the cuts in a row of them are: a good floor's are about two metres long, those of a cheap one a little
 * over one. The scan holds eight boards of 1.7 m, drawn out to `scan`: grain runs as long as that in many an oak.
 */
export const BOARD = { wide: 0.15, long: 1.9, scan: 2.6, rows: 8 };
/** Boards are sold in three widths, and laid by turns: all of one, they ruled the floor like a sheet of paper. */
export const WIDTHS = [0.12, 0.19, 0.15] as const;
const THREE = WIDTHS[0] + WIDTHS[1] + WIDTHS[2];
/** The side of the squares a herringbone's blocks are laid out on, and how many of them a block is long: seven by forty-two centimetres. */
export const BLOCK = 0.07;
export const BLOCKS_LONG = 6;
/**
 * How many times further than aside a floor strays what it mirrors up and down. A finish lies in waves, of the roller and of years of polish, and
 * seen flat they draw it out: the walls stand in a gallery's floor as one soft light, and the works as paler and darker columns in it.
 */
export const TALL: Record<FloorKey, number> = { concrete: 2.5, oak: 3.5, stone: 1.8, marble: 2.4, tiles: 2.4, parquet: 3.5, mirror: 1 };
/** A slab of marble, how much of the picture of one it shows, so that no two with the same picture are cut at the same place, and by how much of a slab at most a row begins later than it would by turns. */
export const SLAB = { long: 1.2, wide: 0.6, shows: 0.84, later: 0.44 };
/**
 * The marble's picture (`marble.webp`) is a field three by three: eight slabs, and in the ninth what a week leaves on a floor, a square of `worn`
 * metres as high as the field, with a rim of itself all round so that it goes on without a seam.
 */
export const MARBLES = { many: 8, wide: 4095, high: 2046, rim: 21, worn: 2.6 };

/** The black marble's picture (`marquina.webp`) has its fields where the white one has them, and tells in one number how light the stone is (about `stone`), and from `from` to `to` how white a vein. */
export const VEINED = { stone: 0.04, from: 0.07, to: 0.95 };

/** Which of the pictures the slab (i, j) is: no two of the same lie near each other. Run by a test, too. */
export const WHICH_SLAB = `mod(i + 3.0 * j, ${f(MARBLES.many)})`;

/** Which row of boards a place is in, so far across the floor, how far in from the row's edge, and how wide that row is. Its words are run by a test, too. */
export const ROWS = /* glsl */ `
  float by = floor(across / ${f(THREE)}), in_ = across - by * ${f(THREE)}, second = step(${f(WIDTHS[0])}, in_), third = step(${f(WIDTHS[0] + WIDTHS[1])}, in_);
  float row = 3.0 * by + second + third, wide = ${f(WIDTHS[0])} + ${f(WIDTHS[1] - WIDTHS[0])} * second - ${f(WIDTHS[1] - WIDTHS[2])} * third;
  in_ -= ${f(WIDTHS[0])} * second + ${f(WIDTHS[1])} * third;`;
/** Which board of its row a place is on, and from where to where that one goes: z and the cuts are counted in `BOARD.long`. Its words are run by a test, too. */
export const CUTS = /* glsl */ `
  float a = i + cut(row, i), b = i + 1.0 + cut(row, i + 1.0);
  if (z < a) { i = i - 1.0; b = a; a = i + cut(row, i); }
  else if (z >= b) { i = i + 1.0; a = b; b = i + 1.0 + cut(row, i + 1.0); }`;
/** Whose square (i, j) is: that of a block which lies along i and starts at (from, j), or of one that stands along j and starts at (i, from). */
export const HERRINGBONE = /* glsl */ `
  float d = mod(i - j, ${f(2 * BLOCKS_LONG)});
  bool lying = d < ${f(BLOCKS_LONG - 0.5)};
  float from = lying ? i - d : j - (${f(2 * BLOCKS_LONG - 1)} - d);`;

/**
 * Where a room's two boxes in the floor are: so far on either side of its middle line, and a fifth of its length from one end of it or the other, for about its middle benches stand.
 * room: its walls, left, right, far and near. Run by a test, too.
 */
export const BOXES = /* glsl */ `
  float aside = (0.19 + 0.05 * fract(0.377 * (uOwn.x + room.x))) * (room.y - room.x);
  float along = mix(room.z, room.w, 0.2 + 0.6 * step(0.5, fract(0.377 * (uOwn.y + room.z))));`;

/** How much the concrete's scan throws back taken as a whole (floor.test.ts measures it): what it is counted from. */
export const SAND = 0.147;

export const FLOOR = /* glsl */ `
#ifndef LAID
#define LAID 0
#endif
// Which floor lies here (photo-look.ts, LAID) is told when the program is made: the others are left out of it, or it would take twice as long.
const bool CONCRETE = ${laid("concrete")}, OAK = ${laid("oak")}, WOOD = OAK || ${laid("parquet")}, TILED = ${laid("tiles")}, MARBLE = ${laid("marble")}, SILVERED = ${laid("mirror")};
// The small picture of dull mirrors (dull.ts) has only what a floor mirrors, soft, and what is no floor shows one from afar: what is small on the floor itself is left out of their programs.
#if defined(DULL) || defined(GLOSS) || defined(WORK) || defined(WALLS) || defined(THINGS)
const bool SMALL = false;
#else
const bool SMALL = true;
#endif
const float TALL = ${(Object.keys(TALL) as FloorKey[]).filter((floor) => TALL[floor] > 1).map((floor) => `${laid(floor)} ? ${f(TALL[floor])} : `).join("")}1.0;
const bool WAVY = !SILVERED;          // those of which TALL is more than 1
const bool SOILED = MARBLE || TILED;  // polished so clear that it shows, in what it mirrors, all that lies on it
uniform vec4 uStands[4]; // the benches: each one's middle, and the way from there to one of its ends (standNumbers)
uniform vec2 uOwn;       // two whole numbers of this showroom's own (photo-look.ts, ownNumber): no other has the same boards, or the same stains. Added to a place, never to what tells one use of chance from another

// One piece of a floor: where on it a place is, along it and across from its corner, its size, the way it lies, and a pair of numbers no other has.
struct Laid { vec2 at; vec2 size; vec2 along; vec2 one; };
const vec2 SLANT = vec2(0.70710678);
float own(Laid l, float k) { return speck(vec3(l.one + uOwn, k)); }
// Four at one look. All but the first are the first ones of its neighbours: each of the four is for something else.
vec4 owns(Laid l, int k) { return drawn(ivec2(l.one + uOwn), k); }

float cut(float row, float i) { return 0.32 * (speck(vec3(vec2(i, row) + uOwn, 11.0)) - 0.5); }
Laid boards(vec2 p) {
  float across = -p.x;${ROWS}
  float z = p.y / ${f(BOARD.long)} + 0.382 * row + 0.2 * speck(vec3(vec2(row, 5.0) + uOwn, 12.0)), i = floor(z);${CUTS}
  return Laid(vec2((z - a) * ${f(BOARD.long)}, in_), vec2((b - a) * ${f(BOARD.long)}, wide), vec2(0.0, 1.0), vec2(i, row));
}
Laid blocks(vec2 p) {
  vec2 q = vec2(dot(p, SLANT), dot(p, vec2(-SLANT.x, SLANT.y))), size = vec2(${f(BLOCKS_LONG)}, 1.0) * ${f(BLOCK)};
  float i = floor(q.x / ${f(BLOCK)}), j = floor(q.y / ${f(BLOCK)});${HERRINGBONE}
  if (lying) return Laid(q - vec2(from, j) * ${f(BLOCK)}, size, SLANT, vec2(from, 2.0 * j));
  return Laid(vec2(q.y - from * ${f(BLOCK)}, (i + 1.0) * ${f(BLOCK)} - q.x), size, vec2(-SLANT.x, SLANT.y), vec2(i, 2.0 * from + 1.0));
}
// Slabs and tiles in rows. A row of marble begins with what was left over from the last one, so its joints lie somewhere along the slabs of the next, and nowhere quite in their middle.
Laid slabs(vec2 p, vec2 size, vec2 along) {
  vec2 q = vec2(dot(p, along), dot(p, vec2(-along.y, along.x)));
  float j = floor(q.y / size.y);
  if (MARBLE) q.x += size.x * (0.5 * mod(j, 2.0) + ${f(SLAB.later)} * speck(vec3(vec2(j, 5.0) + uOwn, 12.0)));
  float i = floor(q.x / size.x);
  return Laid(q - vec2(i, j) * size, size, along, vec2(i, j));
}

// How much of a dot that is w wide lies on this side of a line, its middle d inside of it. At rest many pictures, each a little beside the last, make a soft edge of it. A walk has one: there each dot
// counts for less the further off it is, or a fine joint seen aslant is a row of dashes, dark where it runs along the dots' middles and pale where it runs between them.
vec2 inside(vec2 d, vec2 w) {
#ifdef STILL
  return clamp(d / w + 0.5, 0.0, 1.0);
#else
  return smoothstep(-w, w, d);
#endif
}
// And of the strip from a to b on this side of that line, d off it.
vec2 strip(vec2 d, vec2 a, vec2 b, vec2 w) { return inside(b - d, w) - inside(a - d, w); }

// A look at the floor's picture. On a walk there is one picture at a time, and the card gathers what lies along a dot that is seen flat. At rest each of many lies a little beside the last,
// and together they gather it: one look as fine as a dot is wide is enough there, and none mixes in what lies beyond a joint, as the filter of a computer without a graphics card does.
vec4 seenAt(vec2 at, vec2 gx, vec2 gy) {
#ifdef STILL
  vec2 dots = vec2(textureSize(uFloor, 0));
  return textureLod(uFloor, at, log2(min(length(gx * dots), length(gy * dots))));
#else
  return textureGrad(uFloor, at, gx, gy);
#endif
}
// The scan of the limestone: how much lighter a place is than the stone taken as a whole, in stops.
float stoneAt(vec2 metres, vec2 gx, vec2 gy) {
  float c = clamp(seenAt(metres / 2.4, gx / 2.4, gy / 2.4).r, 0.052, 0.948) * 2.0 - 1.0;
  return 0.5 * c / (1.0 - abs(c));
}
// A place of one of the marble slabs, told as shares of the picture of it: 1 is the marble taken as a whole.
vec3 slabAt(float which, vec2 at, vec2 gx, vec2 gy) { return 2.0 * seenAt((vec2(mod(which, 3.0), floor(which / 3.0)) + at) / 3.0, gx / 3.0, gy / 3.0).rgb; }
// What a week leaves on a polished floor, from 0 to 1: the mop's strokes, dust, the marks of shoes. Read twice, turned and at two sizes that never line up: here the one is seen and there
// the other, so no shoe is met again.
float leftAt(vec2 a, vec2 gx, vec2 gy) {
  const vec2 whole = vec2(${f(MARBLES.wide)}, ${f(MARBLES.high)}), square = vec2(${f(MARBLES.high / 3 - 2 * MARBLES.rim)});
  return seenAt((whole * 2.0 / 3.0 + ${f(MARBLES.rim)} + fract(a) * square) / whole, gx * square / whole, gy * square / whole).r;
}
float soilAt(vec2 p) {
  vec2 a = (p + uOwn) / ${f(MARBLES.worn)}, x = dFdx(p) / ${f(MARBLES.worn)}, y = dFdy(p) / ${f(MARBLES.worn)};
  mat2 other = mat2(0.654, 0.511, -0.511, 0.654);
  return mix(leftAt(a, x, y), leftAt(other * a, other * x, other * y), smoothstep(0.42, 0.58, field(p * 0.8 + uOwn, 6.0)));
}

// The colour of a pale tile, and of the dark stone beside it, which only leans to the owner's hue: together they come to the floor's. Honed stones are four or five to one, and only at the
// end of the owner's grain is it the chessboard of white and black: there the pale one is nearly twice as light as the floor, which photo-look.ts leaves room for (PALEST).
vec3 tileOf(vec3 whole, float grain, bool pale) {
  vec3 stone = mix(whole, (grain > 1.0 ? 0.66 - 0.3 * grain : 0.36) * mix(vec3(dot(whole, vec3(0.2126, 0.7152, 0.0722))), whole, 0.4), min(grain, 1.0));
  return pale ? 2.0 * whole - stone : stone;
}

// A passage that is lined has no skirting. One that is painted as the rooms are has theirs, right through.
#if defined(LACQUER) || defined(SLATS)
const bool LINED = true;
#else
const bool LINED = false;
#endif
#ifdef LACQUER
const bool FREE = true;  // black panels are wiped, and no dust is left along them: it would be seen twice
#else
const bool FREE = false;
#endif
// How far off the skirting of the nearest wall of its room is. In a lined passage there is none, nor before the service door, where its leaf and all who come through it keep the floor clean.
// Before the opening it is how far off the nearer end of the wall beside it is. Did that wall just stop to count there, the way worn along it would break off in a straight line across the floor.
vec4 room;  // and that room's walls
float toWall(vec2 q) {
  bool pair = uWalls[1].y > uWalls[1].x, further = pair && q.y < uWalls[1].w;
  room = uWalls[further ? 1 : 0];
  float end = further ? room.w - q.y : q.y - room.z, open = pair ? 1.1 - abs(q.x) : 0.0;
#ifdef SLATS
  // Slats end over the floor, before a gap that no mop gets into: what lies along their foot lies in there, too.
  if (end < 0.0 && open > ${f(-SLAT.deep)}) open = max(open, 0.001);
#endif
  if (open > 0.0) end = length(vec2(open, end > 0.0 ? end : FREE ? 4.0 * min(-end, q.y - uWalls[1].w) : 0.0));
  float far = min(min(q.x - room.x, room.y - q.x), min(end, further ? q.y - room.z : room.w - q.y));
  vec2 on;
  float deep = atDoor(vec3(q.x, 0.0, q.y), on);
  return far < -0.02 ? 9.0 : far - ${f(SKIRT.thick)} + max(0.3 - deep, 0.0) * smoothstep(${f(LEAF.wide / 2 + LEAF.frame)}, ${f(LEAF.wide / 2 - 0.1)}, abs(on.x));
}

// How far off the skirting the place on the floor is that is looked at. The two faces below find it out, and inAngle is asked after them, once, so that the rays' half of the program need not
// carry it.
float atFoot = 9.0;
// Into the angle between floor and skirting no machine comes. What the mop has pushed along dries there, dark on a pale floor and pale on a dark one: a finger broad here and next to nothing
// there, like a film whose edge goes in and out, with a crumb of paint in it now and then. It is too fine to be seen as grains: drawn as such it was a net of little worms.
void inAngle(inout Face s, vec2 q, float wide) {
  if (atFoot > 0.08) return;
  float off = atFoot;
#ifdef SLATS
  // Along a passage's slats there is no skirting and no such angle: they end over the floor. That film lay as a black strip with teeth before them for whoever looks along their foot, where a floor shines most and
  // the film does not. There it is gone a finger's breadth in from the mouth, and what is left is the thin soft shade of what stands so close over the floor.
  float within = min(uWalls[0].z - q.y, q.y - uWalls[1].w), clear = 1.1 - abs(q.x), broad = 0.009 + 0.5 * wide;
  off += 4.0 * max(within, 0.0);
  s.tone *= 1.0 - 0.55 * smoothstep(-0.015, 0.0, within) * min(1.0, 0.009 / broad * exp(-max(clear, 0.0) / broad));
#endif
  vec4 grit = texture(uPlaster, q / 1.3) - 0.5;
  float much = clamp(4.0 * textureLod(uPlaster, q / 2.7, 4.0).a - 1.6, 0.0, 1.0), lies = 0.75 * exp(-max(off, 0.0) / ((0.004 + 0.016 * much) * exp2(4.0 * grit.b) + 0.5 * wide));
  s.tone = mix(mix(s.tone, vec3(0.07, 0.065, 0.057), (0.35 + 0.4 * much) * lies), vec3(0.45), 0.7 * much * smoothstep(0.17, 0.2, grit.r * grit.g));
  s.rough = mix(s.rough, 0.7, lies);
}
// How much of the dust along the walls lies so far off the skirting. It thins out over two hands, and as fast at one place of a wall as at the next: a floor seen flat shows the lit wall at its
// other end, and where the edge of a duller strip went in and out by a hand, that was a row of dark teeth along the wall.
float dustBy(float off) { return exp(-max(off, 0.0) / 0.07); }

// Where people walk: before the works, a good step off the walls, straight on through the opening, and round the benches. There the polish goes first.
float walked(vec2 q, float off) {
  float a = 1.8 * off - 2.4, way = exp(-a * a), far = max(max(q.y - uWalls[0].z, uWalls[1].w - q.y), 0.0);
  if (uWalls[1].y > uWalls[1].x) way = max(way, exp(-3.5 * q.x * q.x - 0.14 * far * far));
  for (int i = 0; i < 2; i++) { a = 3.0 * length(max(abs(q - uStands[i].xy) - abs(uStands[i].zw), 0.0)) - 1.7; way = max(way, exp(-a * a)); }
  return way;
}
// What a day leaves: here and there the streak of a heel, bent and broken, a scratch, and a drop that was paint or dried dull, which is only seen in
// what the floor mirrors. x: how dark, or under nought how much lighter, y: how dull. (Strokes of the mop lay here, too, duller and shinier by a sixth. Before white walls nobody saw them, but where a
// window with trees behind it lay in the floor, they broke it into dark fronds.)
vec2 marks(vec2 q) {
  vec2 cell = floor(q / 1.3);
  vec4 a = drawn(ivec2(cell + uOwn), 63), b = drawn(ivec2(cell + uOwn), 64);
  vec2 way = normalize(a.zw - 0.5), c = q - 1.3 * (cell + 0.2 + 0.6 * a.xy);
  float s = dot(c, way), t = dot(c, vec2(-way.y, way.x)) + (6.0 * b.x - 3.0) * s * s;
  float heel = step(b.x, 0.62) * (1.0 - smoothstep(0.0012, 0.0045, abs(t))) * (1.0 - smoothstep(0.02, 0.03 + 0.06 * b.y, abs(s))) * step(0.45, drawn(ivec2(vec2(s * 90.0, t * 500.0) + 900.0 * a.x), 65).x);
  // A thing was dragged over it: a scratch, thin as a hair and a little lighter. In a varnish it is a wider arc, and all one sees of it is that it does not shine.
  c = q - 1.3 * (cell + 0.2 + 0.6 * b.zw);
  way = normalize(b.xy - 0.5);
  s = dot(c, way);
  t = step(a.w, 0.3) * (1.0 - smoothstep(0.0003, WOOD ? 0.0022 : 0.0014, abs(dot(c, vec2(-way.y, way.x)) + (WOOD ? 5.0 * a.z - 2.5 : 0.4) * s * s))) * (1.0 - smoothstep(0.1, 0.24, abs(s)));
  if (WOOD) return vec2(0.45 * heel, 1.5 * t);
  else {
    float drop = 1.0 - smoothstep(0.8, 1.05, length(q - 1.3 * (cell + 0.03 + 0.94 * b.zw)) / (0.004 + 0.022 * a.x * b.y));
    return vec2(0.3 * heel - 0.15 * t - 0.8 * drop * step(b.w, 0.07), drop);
  }
}
// How the ground under a floor leans: none is a plane, so what it mirrors bends slowly. It is how steeply a smooth patch of chance rises, both ways.
vec3 bent(vec2 p) {
  vec2 i = floor(p), f = p - i, s = f * f * (3.0 - 2.0 * f), g = 0.0145 * f * (1.0 - f);
  vec4 v = drawn(ivec2(i), 13);
  return vec3(g.x * mix(v.y - v.x, v.w - v.z, s.y), 0.0, g.y * mix(v.z - v.x, v.w - v.y, s.x));
}

// What years do to a poured floor: in some of the panels between the saw's cuts a hairline crack runs from a corner into the panel. It wanders, forks, closes here and there and dies away,
// and dirt has gone into its edges. at: how many panels in, and which.
float crackAt(vec2 at, vec2 panel, vec2 mine, float wide) {
  vec2 which = floor(at);
  vec4 a = drawn(ivec2(which + mine), 13), b = drawn(ivec2(which + mine), 14);
  if (a.x > 0.6) return 0.0;
  vec2 c = panel * mix(at - which, 1.0 - at + which, step(0.5, a.yz));
  float other = floor(900.0 * b.x), round_ = 0.35 + 0.87 * a.w, long_ = 1.5 + 2.2 * b.y;
  vec2 way = vec2(cos(round_), sin(round_));
  float s = dot(c, way), t = dot(c, vec2(-way.y, way.x));
  if (abs(t) > 0.8 || s > long_) return 0.0;
  // All of its trembling while it still has two sides: added to how far off it is, the finest drew the line twice, each side the other's mirror, as a chain of loops.
  t += min(s, 1.0) * (0.55 * (wave(s * 1.1, other) - 0.5) + 0.13 * (wave(s * 4.3, other + 1.0) - 0.5))
    + min(4.0 * s, 1.0) * (0.013 * (wave(s * 23.0, other + 2.0) - 0.5) + 0.005 * (wave(s * 67.0, other + 3.0) - 0.5));
  float fork = max(s - (0.4 + 0.3 * b.z) * long_, 0.0), here = wave(s * 2.1, other + 4.0);
  t = min(abs(t), abs(t + (b.w < 0.5 ? 0.6 : -0.6) * fork));
  if (t > 0.03 + wide) return 0.0;
  float dies = min(1.0, 3.0 * (long_ - s)), open = (0.0003 + 0.0006 * here) * dies;
  return max(strip(vec2(t), vec2(-open), vec2(open), vec2(wide)).x, 0.2 * dies * exp(-260.0 * t)) * smoothstep(0.06, 0.3, here);
}

void concreteFace(inout Face s, float grain, vec3 p, vec3 n, vec2 dx, vec2 dy, bool near) {
  // Ground and polished concrete: a scan laid twice at sizes that never line up, so no tile shows, over that the sweeps of the trowel, broad
  // patches where it dried sooner or later, and sawn joints. Where the trowel went over it longer it is darker, and shines more. Sealed, a slab
  // is calm: the second time the scan is read soft, for its slow clouds alone.
  // Each room was poured by itself, so none has another's stains: the scan starts elsewhere there, and lies another way round.
  bool pair = uWalls[1].y > uWalls[1].x, further = pair && p.z < uWalls[1].w;
  vec2 mine = uOwn + (further ? vec2(101.0, 59.0) : vec2(0.0));
  float round_ = 6.2831853 * speck(vec3(mine, 21.0));
  mat2 lies = mat2(cos(round_), sin(round_), sin(round_), -cos(round_)), turned = mat2(0.829, 0.559, -0.559, 0.829);
  vec2 q = lies * p.xz + 40.0 * specks(mine, 22), r = turned * q;
  vec2 qx = lies * dx, qy = lies * dy, rx = turned * qx, ry = turned * qy, w = max(abs(dx) + abs(dy), 1e-4);
  float dot_ = max(w.x, w.y);
  vec2 two = textureLod(uFloor, r / 5.1, 5.5).rb;  // the tone, and the sweeps, which are of another floor
  float b = two.x, sweep = max(two.y - 0.5, -0.2), patch_ = 0.7 * field(r * 0.4, 3.0) + 0.55 * field(r * 1.1, 9.0) - 0.625;
  // The scan has a score of dark holes as wide as a thumb: one here and there is left whole, where the slab dried last, and over most of them lies cement. Else they come back every 2.5 m.
  float a = max(seenAt(q / 2.5, qx / 2.5, qy / 2.5).r, 0.335 - 0.5 * max(patch_, 0.0));
  // From a step off its clouds are too wide to be seen as clouds, and would only blur it: what counts there is what is small, its sand, its pores and its scratches.
  float wide_ = near ? mix(0.4, 1.0, smoothstep(1.5, 4.5, distance(uEye, p))) : 1.0;
  float cloud = (0.55 * a * a + 0.45 * mix(${f(SAND)}, b * b, wide_)) / ${f(SAND)} * (1.0 + wide_ * (0.3 * sweep + 0.4 * patch_));
  // Close by the scan runs out of dots: the sand in it is told by the same scan, finer.
  float fine = SMALL && near ? 1.0 - smoothstep(0.0012, 0.0035, dot_) : 0.0;
  if (fine > 0.0) { float c = max(seenAt(r / 0.71, rx / 0.71, ry / 0.71).r, 0.3); cloud *= 1.0 + fine * 0.6 * (c * c / ${f(SAND)} - 1.0); }
  // Sand of a millimetre or two, the odd bit of gravel, and pores where there was air, each with an edge of its own: it is by the finest that is to be seen on it that one tells a floor from
  // a picture of one. Where the slab dried last there are many, and elsewhere few. None is smaller than a dot can show. The moving picture looks once at each dot, and would boil with them.
  float hole = 0.0;
  if (SMALL && near) for (int i = 0; i < 3; i++) {
    float size = i == 0 ? 0.0055 : i == 1 ? 0.019 : 0.045, see = 1.0 - (uRest > 0.5 ? smoothstep(0.35, 1.0, dot_ / size) : smoothstep(0.03, 0.12, dot_ / size));
    if (see <= 0.0) continue;
    vec2 cell = floor(q / size);
    vec4 one = drawn(ivec2(cell), 41 + i);
    vec2 off = (q / size - cell - 0.3 - 0.4 * one.yz) * size;  // so far from its cell's border that none is cut off there
    float round_ = i == 2 ? 0.0006 + 0.0045 * one.x * one.x : size * (0.06 + 0.19 * one.x);
    see *= step(one.x, 0.45 + 0.7 * clamp(patch_, -0.4, 0.25)) * smoothstep(1.1, 0.8, length(off * vec2(1.0, 0.7 + 0.6 * one.w)) / round_);
    if (i == 2) hole = see * min(grain, 1.0);
    else cloud *= 1.0 + see * (0.62 * one.w - 0.30);
  }
  // No cement is one grey: in photographs of such floors the darker places are the warmer ones, and beside that the hue wanders a little.
  s.tone *= max(mix(1.0, cloud, grain), 0.0) * (1.0 - 0.75 * hole) * (1.0 + min(grain, 1.0) * vec3(1.0, 0.0, -1.0) * clamp(0.06 * sweep - 0.13 * (cloud - 1.0), -0.05, 0.05));
  s.rough = min(s.rough * (1.47 + 0.6 * (a - 0.38)) * (1.0 + 0.18 * sweep + 0.45 * patch_), 1.0);
  // Dust and the mop's edge leave it duller, and a little darker, along the walls. It comes before the shine below, for seen flat that strip shines as the rest does.
  float foot = atFoot = near ? toWall(p.xz) : 9.0, dull = dustBy(foot);
  s.tone *= 1.0 - 0.13 * dull;
  s.rough = mix(s.rough, max(s.rough, 0.42), dull);
  float given = 1.0;
  if (SMALL && near) {
    // Here and there its skin has crazed, in a net of lines as fine as hair.
    float net = abs(field(q * 19.0, 47.0) - 0.5) / (24.0 * dot_);
    s.tone *= 1.0 - 0.11 * clamp(1.0 - net, 0.0, 1.0) * min(0.0012 / dot_, 1.0) * smoothstep(0.62, 0.75, field(q * 1.4, 48.0));
    float way = walked(p.xz, foot) * (0.8 + 0.5 * patch_);
    vec2 left = marks(p.xz);
    s.tone = mix(s.tone * (1.02 - 0.10 * way), vec3(0.17, 0.165, 0.16), 0.8 * max(left.x, 0.0)) * (1.0 - 0.05 * left.y - 1.2 * min(left.x, 0.0));
    given += 0.4 * way + 0.7 * left.y;
  }
  // Its seal is whole in one place and worn in the next. And seen flat it shines, as every sealed floor does: a lit wall lies on it as a long soft glow. The small picture of a walk has to know that,
  // too: it took the floor for twice as rough as it is, and the room beyond the passage lay on it as one pale patch until the visitor stood still.
  if (near) s.rough = min(s.rough * given * (0.95 + 0.3 * patch_) * (1.0 - 0.55 * smoothstep(0.62, 0.16, normalize(uEye - p).y)), 1.0);
  // The saw's cuts share each room out, more or less evenly, and the passage was poured up to a joint at either end.
  vec4 room = uWalls[further ? 1 : 0];
  vec2 size = room.yw - room.xz, many = max(floor(size / 3.3 + 0.5), 1.0), panel = size / many;
  vec2 at = (p.xz - room.xz) / panel - 0.3 * (specks(mine, 23) - 0.5);
  // One of them runs straight on through the opening, for both were sawn in one go.
  if (pair) at.x = p.x / panel.x + floor(0.5 * many.x) + 0.7 * (speck(vec3(uOwn, 23.0)) - 0.5) / panel.x;
  vec2 e = mix(vec2(9.0), panel * abs(at - clamp(floor(at + 0.5), vec2(1.0), max(many - 1.0, 1.0))), step(1.5, many));
  if (pair) e.y = min(e.y, min(abs(p.z - uWalls[0].z), abs(p.z - uWalls[1].w)));
  // The saw's cut, its edges a little worn.
  vec2 half_ = near && min(e.x, e.y) < 0.02 ? vec2(0.0014 + 0.0011 * smoothstep(0.4, 0.95, field(q * 17.0, 21.0))) : vec2(0.0017);
  vec2 line = strip(e, -half_.xx, half_.xx, w);
  float seam = 1.0 - (1.0 - line.x) * (1.0 - line.y);
  if (SMALL && near && dot_ < 0.03) seam = max(seam, 0.8 * crackAt(at, panel, mine, dot_));
  s.tone *= 1.0 - 0.86 * seam;
  s.rough = mix(s.rough, 1.0, seam);
  s.f0 *= 1.0 - 0.9 * seam;
  if (near) s.n = normalize(n - bent(p.xz * 1.3));
}

void laidFace(inout Face s, float grain, vec3 p, vec3 n, vec2 dx, vec2 dy, bool near) {
  Laid l;
  if (OAK) l = boards(p.xz);
  else if (WOOD) l = blocks(p.xz);
  else l = slabs(p.xz, TILED ? vec2(0.4) : vec2(${f(SLAB.long)}, MARBLE ? ${f(SLAB.wide)} : ${f(SLAB.long)}), TILED ? SLANT : vec2(1.0, 0.0));
  // The same along and across the piece. The floor goes on over the joints, so these know nothing of them, and leave no seam there.
  vec2 across = vec2(-l.along.y, l.along.x);
  dx = vec2(dot(dx, l.along), dot(dx, across));
  dy = vec2(dot(dy, l.along), dot(dy, across));
  vec2 w = max((uRest > 0.5 ? WOOD ? 1.6 : 2.0 : 1.4) * sqrt(dx * dx + dy * dy), 1e-4);  // a joint is no sharper than a lens draws it
  float afar = near ? smoothstep(1.5, 5.0, distance(uEye, p)) : 1.0;  // the light on a floor seen flat veils what is under it: there more of it must stand against that
  vec4 lot = owns(l, 1), lot2 = owns(l, 2), lot3 = owns(l, 22);
  vec2 turn = 2.0 * step(0.5, lot.xy) - 1.0;
  if (MARBLE) turn.y = turn.x;  // turned half round its veins still run the way of all the others: turned over they would not
  vec2 at = mix(l.size - l.at, l.at, step(0.0, turn)), some = lot.zw;
  float given = s.rough, shade = lot2.x - 0.5, shine = lot2.y - 0.5, bevel = 0.0012, pale = 0.0, chip = 0.0;
  vec2 gap, lies = l.at;  // half as wide as the joints along the piece and across it are; and the place as the piece itself lies
  vec3 tone, beside = s.tone, dirt = s.tone;  // of the piece itself, of those beside it, and of what lies in the joints
  if (WOOD) {
    // Two kinds of timber lie in every floor. Nearly half of it was sawn across the rings: its lines run on from end to end and hardly show. The scan has only the other kind, with its arches; but those,
    // drawn out three times as long, are such lines. With nothing but arches, each as bold as the next, the boards were a print of wood.
    float calm = step(lot2.w, 0.45), go = 1.0 - 0.68 * calm;
    float row = floor(${f(BOARD.rows)} * lot2.z);
    vec2 per = vec2(go / ${f(BOARD.scan)}, 236.0 / (max(l.size.y, ${f(BOARD.wide)}) * 2048.0));
    vec2 from = vec2((0.02 + (${f(BOARD.scan - 0.04)} - go * l.size.x) * some.x) / go, max(${f(BOARD.wide)} - l.size.y, 0.0) * some.y);
    // No board is drawn as sharply as the one beside it: in one the grain lies at the face, in the next it is planed and polished away.
    float deep = 1.0 + 0.6 * lot3.x * lot3.x;
    vec3 a = 2.0 * seenAt((from + at) * per + vec2(0.0, (row * 256.0 + 10.0) / 2048.0), deep * dx * turn * per, deep * dy * turn * per).rgb;
    // Timber is sorted: laid, the boards are of nearly one tone, so most of what makes the scan's own boards differ is taken out. One in fifteen stands out all the same, darker and browner.
    a /= mix(vec3(1.0), 2.0 * textureLod(uFloor, vec2((from.x + at.x) * per.x, (row + 0.5) / 8.0), 8.0).rgb, OAK ? 0.75 : 0.9);
    float dark = smoothstep(0.93, 0.97, lot2.w), heart = step(abs(lot2.w - 0.8), 0.08);
    if (OAK) tone = mix(vec3(0.99), a, 1.0 - 0.3 * calm - 0.2 * afar) * (1.0 + 0.25 * shade - 0.13 * dark - 0.10 * heart + 0.02 * calm) / 0.985 * vec3(0.97 + 0.06 * some.x + 0.03 * dark, 1.0, 1.045 - 0.09 * some.x - 0.07 * dark - 0.05 * heart);
    else {
      // The blocks of a herringbone hardly differ from the next: when they did, the floor was taken for a tiled texture. It was laid pack by pack instead, and the sun has bleached it here and not there:
      // over some steps they grow darker or lighter, each of them whole.
      tone = mix(vec3(0.99), a, 0.75 - 0.11 * calm - 0.09 * afar) * (1.0 + 0.05 * shade - 0.06 * dark - 0.03 * heart + 0.02 * calm) / 0.997 * vec3(0.98 + 0.03 * some.x + 0.04 * dark + 0.02 * heart, 1.0, 1.04 - 0.06 * some.x - 0.07 * dark - 0.05 * heart);
      tone *= 1.0 + 0.36 * (field((p.xz - (l.at.x - 0.5 * l.size.x) * l.along - (l.at.y - 0.5 * l.size.y) * across) * 0.6 + uOwn, 58.0) - 0.5);
    }
    // No board is one tone from end to end: heartwood runs into paler sapwood, and the years' lines stand close here and wide there. The scan has
    // this only as fine grain, which is gone a few steps off.
    if (SMALL && near) tone *= 1.0 + (OAK ? 0.13 : 0.18) * (field(vec2(at.x * 1.6, at.y * 15.0) + 61.0 * some, 31.0) - 0.5) + (OAK ? 0.11 : 0.17) * (field(vec2(at.x * 2.3, at.y * 62.0) + 97.0 * some, 32.0) - 0.5);
    // Two or three blocks of a parquet were replaced since, with oak that has not yet darkened.
    if (!OAK && lot3.z > 0.994) tone *= vec3(1.18, 1.21, 1.27);
    // One coat of varnish lies over them all, far smoother than the wood under it, unless an owner wants the floor all but without shine: from board to board it hardly differs.
    s.rough *= mix(1.0, OAK ? 0.42 : 0.36, smoothstep(0.62, 0.33, s.rough)) * exp2(0.6 * shine);
    s.f0 *= OAK ? 1.25 : 1.4;  // varnish bends light more than glass does
    // Wood works: one joint is shut, the next stands open, and each comes and goes along the board. Where it is open it is dark, and elsewhere the mop has filled it with dust. Of a herringbone's, which
    // are short, four in five are shut and all but gone.
    float open = OAK ? lot3.y : smoothstep(0.78, 0.95, lot3.y), here = near ? smoothstep(0.1, 0.9, field(vec2(l.at.x * 2.7, 4.0) + 53.0 * some, 33.0)) : 0.5;
    gap = vec2(OAK ? 0.0002 + 0.0009 * open * open * here : 0.00008 + 0.0008 * open * here);
    chip = open * here;
    if (!OAK) {
      // It was sanded and lacquered where it lies: no edge is eased. And here and there a small knot was filled.
      bevel = 0.0004;
      vec2 knot = l.at - l.size * vec2(0.15 + 0.7 * lot2.w, 0.2 + 0.6 * lot2.x);
      float is = step(lot3.z, 0.035), away = length(knot * vec2(0.5 + 0.4 * some.y, 1.0)) / (0.0015 + 0.004 * some.x * some.x);
      tone *= 1.0 - is * (0.28 * exp(-0.35 * away) + 0.42 * smoothstep(1.3, 0.7, away));
    }
    dirt = mix(0.2 * dirt, vec3(0.26, 0.24, 0.21), 0.3 - 0.3 * here);
  } else {
    float dark = TILED ? mod(l.one.x + l.one.y, 2.0) : MARBLE ? 0.0 : 1.0;
    vec2 gx = dx * turn, gy = dy * turn;
    if (SOILED) {
      // Marble: the next slab of the same picture lies some steps off, is cut elsewhere and as often as not turned half round. Of each tile only a part of a slab is seen,
      // and it lies any way round.
      vec4 a_ = owns(l, 7);
      if (TILED && a_.x < 0.5) { at = at.yx; gx = gx.yx; gy = gy.yx; }
      // An owner's black marble has white veins, as in the ordinary look (floors.ts). Of black tiles only such were taken as have none: a single one in a floor looks like a scratch.
      float i = l.one.x, j = l.one.y, which, black;
      if (TILED) black = dark * min(grain * grain, 1.0);
      else black = step(dot(s.tone, vec3(0.2126, 0.7152, 0.0722)), ${f(BLACK)});
      vec2 k;
      if (TILED) { k = vec2(0.8, 1.6); which = floor(${f(MARBLES.many)} * lot2.z); }
      else { k = ${f(SLAB.shows)} * min(0.74 + 0.26 * lot2.z, 1.25 / l.size.x) / vec2(${f(SLAB.long)}, ${f(SLAB.wide)}); which = ${WHICH_SLAB}; }
      vec2 place = 0.062 + (0.876 - k * l.size) * some + at * k;
      // The same picture is met again within one look over a room, so in each slab its veins are bent their own way, and drawn at a size of their own: nobody finds one of them twice.
      if (MARBLE) place += vec2(0.037, 0.038) * sin(at.yx * vec2(7.6, 4.4) + 31.0 * some.yx) + 0.011 * sin(at.yx * vec2(19.0, 11.0) + 47.0 * some);
      if (MARBLE && a_.x < 0.5 * black) place.x = 1.0 - place.x;
      vec3 a = slabAt(which, place, gx * k, gy * k);
      float seen = a.g;
      a += 0.65 * max(0.8 - a, 0.0);  // nor the few black spots by which one would know it. And light goes into marble and comes out again beside: no vein is as dark as ink
      // Of the tiles most are calm.
      if (TILED) tone = mix(vec3(1.0), a, 0.15 + 0.7 * a_.y * a_.z) * (1.0 + 0.24 * shade) * (1.0 - 0.08 * a_.w * a_.w * vec3(0.1, 0.25, 1.0)) / 0.992;
      else {
        // The slabs were sawn from four blocks, and those are unlike: half of them are calm, some are grey all through and clouded, some have the veins, now and then a single strong one, and one in
        // ten is warmer. All of one block they were taken for a picture laid again and again.
        float kind = a_.y, grey = step(abs(kind - 0.61), 0.11);
        if (a_.x > 0.84) a = 0.616 + 0.4 * a - 0.9 * max(0.86 - a, 0.0);
        tone = mix(vec3(kind < 0.5 ? 1.02 : 1.0), a, kind < 0.5 ? 0.22 : kind < 0.72 ? 0.45 : kind < 0.9 ? 0.72 : 0.35) * (kind > 0.9 ? vec3(1.0, 0.975, 0.93) : 1.0 - grey * vec3(0.16, 0.145, 0.13))
          * (1.0 + (0.09 + 0.13 * grey) * (field(l.at * vec2(2.4, 3.6) + 61.0 * some, 35.0) - 0.5) + 0.1 * shade) / 0.973;
      }
      // Years of feet and mops have given the tiles one polish, over the veins and nearly so from piece to piece: a wall's foot, a doorway and a dark panel stand in it whole. The slabs were
      // honed, as in most old museums: what they mirror is soft. Black ones were not: honed, they are slate.
      s.rough *= (TILED ? 0.72 : 2.1 - 1.2 * black) * exp2(0.7 * shine);
      s.f0 *= 1.3;  // calcite bends light more than varnish does
      if (SMALL && black > 0.0) {
        // One is nearly black and the next a good deal greyer, and each is clouded: grey where years of fine scratches lie in it.
        if (TILED) tone = mix(tone, (exp2(1.2 * shade) / 1.03 + 0.65 * (0.6 * field(l.at * 8.0 + 61.0 * some, 35.0) + 0.4 * field(l.at.yx * 31.0 + 97.0 * some, 36.0) - 0.5)) * (1.0 + 0.12 * (some.x - 0.5) * vec3(1.0, 0.0, -1.0)), black);
        else {
          // It has a picture of its own (scanFor): how light the stone is, and above that how white its vein. Three slabs in four show the veins of the picture's slab, and one in three, turned over,
          // those of another: so some have none, some have both, and nobody meets the same veins twice.
          float other = slabAt(mod(which + 1.0 + floor(6.99 * a_.w), ${f(MARBLES.many)}), vec2(1.0 - place.x, place.y), gx * k, gy * k).g;
          tone = vec3(${f(1 / (2 * VEINED.stone))} * seen * (1.0 + 0.5 * shade));
          pale = clamp(max(seen * step(0.25, a_.z), other * step(0.68, a_.y)) * ${f(0.5 / (VEINED.to - VEINED.from))} - ${f(VEINED.from / (VEINED.to - VEINED.from))}, 0.0, 1.0) * min(grain, 1.0);
        }
      }
    } else {
      // Only a few slabs of the limestone have a bold vein, and where the stone is paler it takes less of a polish.
      float a = exp2(stoneAt(0.03 + (2.34 - l.size) * some + at, gx, gy));
      a = min(a, 1.25) + max(a - 1.25, 0.0) * smoothstep(0.25, 0.9, own(l, 7.0));
      tone = vec3(a * (1.0 + 0.2 * shade));
      s.rough *= (1.0 + 0.6 * (min(a, 1.3) - 1.0)) * exp2(0.5 * shine);
    }
    // Close by the scan runs out of dots: the crystals of the marble and the grain of the limestone go on, in no two pieces the same.
    float fine = !SMALL || !near ? 0.0 : uRest > 0.5 ? 1.0 : 1.0 - smoothstep(0.0006, 0.0017, max(w.x, w.y));
    if (fine > 0.0) tone *= 1.0 + fine * mix(0.11, 0.20, dark) * (drawn(ivec2(l.at * 560.0 + 41.0 * l.one), 51).x - 0.5);
    // Laid by hand, each a hair out of its place and askew, so no joint is quite as wide as the next. And here and there an edge has lost a splinter.
    vec4 off = owns(l, 23) - 0.5;
    lies += (TILED ? 0.0019 : 0.0014) * off.xy + 0.0036 * off.z * (l.at.yx - 0.5 * l.size.yx) * vec2(1.0, -1.0);
    gap = vec2(TILED ? 0.0012 + 0.0010 * lot2.w : MARBLE ? 0.0006 + 0.0004 * lot2.w : 0.0013);
    vec2 to = min(l.at, l.size - l.at);
    if (SMALL && near) gap += 0.004 * smoothstep(0.86, 1.0, wave((to.x < to.y ? l.at.y : l.at.x) * 21.0 + 60.0 * off.w, l.one.x + 2.0 * l.one.y));
    // Grout is grey, darker where people walk, and nowhere quite one tone; between slabs of marble it was mixed to the stone. Now and then a piece has lost a corner, and that was filled.
    dirt = 0.46 * dirt + 0.02;
    if (MARBLE) { dirt *= 0.87; chip = 0.5 * max(off.w - 0.462, 0.0); }
    if (TILED) {
      dirt = vec3(0.21, 0.20, 0.185);
      chip = 0.05 * max(off.w - 0.16, 0.0);
      vec3 whole = s.tone;
      s.tone = tileOf(whole, grain, dark < 0.5);
      beside = tileOf(whole, grain, dark > 0.5);
    }
  }
  // Feet, mops and years: nowhere does a floor shine quite as it does a step further on, and least of all along the walls, where dust lies: pale on
  // black stone, grey on white. Of wood each board has it its own way along its length: what it mirrors changes at a joint, and there is no patch with an outline that no board has.
  float worn;
  if (WOOD) worn = wave(l.at.x * 1.3 + 90.0 * some.x, l.one.x + 3.0 * l.one.y);
  else worn = field(p.xz * 1.9 + uOwn, 3.0);
  float off = atFoot = near ? toWall(p.xz) : 9.0, dull = dustBy(off), way = near ? walked(p.xz, off) : 0.0;
  way *= 0.45 + 0.8 * worn;
  s.tone = mix(s.tone * max(mix(vec3(1.0), tone, grain), 0.0), vec3(0.57, 0.555, 0.51), pale);
  // A dot on the edge of a piece takes some of the next one, too: the one picture there is on the move would show steps there.
  vec2 e = min(lies, l.size - lies), over = clamp(0.5 - e / w, 0.0, 0.5);
  s.tone = mix(s.tone, beside, over.x + over.y - 2.0 * over.x * over.y);
  // The joint, and the edges beside it, which are taken off a little: this piece's own, and across the joint the next one's.
  vec2 out_ = 1.0 - 2.0 * step(l.at, l.size - l.at);
  vec2 from_ = inside(-gap - e, w), to_ = inside(gap - e, w), line = to_ - from_, mine = inside(gap + bevel - e, w) - to_, next = from_ - inside(-gap - bevel - e, w), both = mine + next;
  float seam = 1.0 - (1.0 - line.x) * (1.0 - line.y), side = min(1.0, max(both.x, both.y));
  if (SOILED && chip > 0.0 && out_ == turn) seam = max(seam, smoothstep(chip, 0.7 * chip, length(e)));
  // And one in a dozen has cracked right through, where the ground under it gave way: a line as fine as hair, that wanders.
  if (SMALL && near && SOILED && lot.x * lot.y > 0.64) {
    vec2 go = normalize(vec2(1.0, some.x - 0.5)), from_ = l.at - l.size * (0.3 + 0.4 * some.y);
    float along_ = dot(from_, vec2(-go.y, go.x));
    seam = max(seam, 0.75 * min(0.001 / w.x, 1.0) * max(1.0 - abs(dot(from_, go) + 0.05 * (wave(9.0 * along_, 71.0 + l.one.x) - 0.5)) / w.x, 0.0));
  }
  float eased = 1.0 - 0.18 * side;
  if (SMALL && near) {
    // An eased edge faces the light from the middle of its room or away from it: one side of a joint is a hair lighter than the floor, and the other darker.
    vec2 light = normalize(vec2(0.0, 0.5 * (p.z < uWalls[0].z ? uWalls[1].z + uWalls[1].w : uWalls[0].z + uWalls[0].w)) - p.xz + 1e-3);
    eased = 1.0 - (WOOD ? 0.24 : 0.10) * side + 0.32 * dot(out_ * (mine - next), vec2(dot(light, l.along), dot(light, across)));
  }
  s.tone = mix(s.tone * eased, WOOD ? mix(dirt, vec3(0.30, 0.28, 0.25), 0.6 * dull) : dirt * (1.25 - 0.4 * worn - 0.35 * way), seam);
  s.rough = mix(s.rough, 1.0, seam);
  s.f0 *= 1.0 - 0.9 * seam;
  // By the joints the mop leaves its grey behind, and the polish is worn off first.
  if (SMALL && !WOOD && near) {
    float span = TILED ? 0.009 : 0.005, reach_ = max(span, 0.5 * max(w.x, w.y)), rim = span / reach_ * exp(-max(min(e.x, e.y), 0.0) / reach_) * (1.0 - seam) * (0.4 + 1.2 * worn);
    if (TILED) rim *= 1.0 + 1.3 * exp(-45.0 * (e.x + e.y));  // most of all where four of them meet
    s.tone = mix(s.tone, dirt, (TILED ? 0.36 : 0.22) * rim);
    s.rough *= 1.0 + 0.8 * rim;
  }
  if (MARBLE && near) {
    // The sealer was put on with a wide mop, in strokes that lap, and feet have taken it off again where they go.
    vec2 m = mat2(2.345, -0.414, 0.414, 2.345) * p.xz;
    vec2 lane = drawn(ivec2(floor(m.yy) + uOwn), 9).xy;
    s.rough *= (0.81 + 0.22 * wave(0.46 * m.x + 40.0 * lane.x, 61.0) + 0.16 * lane.y - 0.12 * smoothstep(0.44, 0.5, abs(fract(m.y) - 0.5))) * (1.0 + 0.45 * way);
  }
  s.rough = min(s.rough * (0.9 + 0.2 * worn) * (1.0 + 0.9 * dull + (WOOD ? 0.0 : 0.25) * way), 1.0);
  if (WOOD) {
    // Dirt has crept into the wood on both sides of a joint that stands open, and between blocks of all those along the walls, where no machine comes.
    float reach_ = max(0.005, max(w.x, w.y));
    s.tone *= (1.02 - 0.07 * way) * (1.0 - (OAK ? 0.4 * chip : 0.4 * chip + 0.3 * smoothstep(0.5, 0.0, off)) * 0.005 / reach_ * exp(-max(min(e.x, e.y), 0.0) / reach_));
  }
  s.tone = mix(s.tone * (1.03 - 0.06 * worn), min(vec3(0.30, 0.29, 0.27), 1.5 * s.tone + 0.012), 0.12 * dull + (WOOD ? 0.0 : 0.05) * way);
  if (near) {
    // Nobody walks along a line, so the varnish is worn off without an edge: a patch with one would be a puddle.
    if (WOOD) s.rough = mix(s.rough, max(s.rough, min(0.34, 1.15 * given)), (OAK ? 0.2 : 0.7) * smoothstep(0.0, 1.25, way));
    if (SOILED) {
      // Where a week has left its marks the image is a little softer, but nowhere does it break up.
      float soil = smoothstep(0.05, 0.62, soilAt(p.xz) * (0.6 + 1.1 * way));
      s.rough = mix(s.rough, max(s.rough, 0.2), 0.3 * max(soil, 0.6 * min(way, 1.0)));
      s.tone = mix(s.tone, vec3(0.34, 0.33, 0.31), (TILED ? 0.17 : 0.1 * min(0.5 + 2.0 * s.tone.g, 1.0)) * soil);  // on black marble half as much is seen as well
    } else if (SMALL) {
      vec2 left = vec2(0.0);
      for (int i = 0; i < (WOOD ? 2 : 1); i++) { vec2 m = marks(i == 0 ? p.xz : p.zx * (OAK ? 0.36 : 2.7) + 47.0) * (i == 0 ? 1.0 : OAK ? 0.5 + 0.5 * way : 0.4 + 0.6 * way); left = vec2(left.x + m.x, max(left.y, m.y)); }
      s.tone = mix(s.tone, vec3(0.17, 0.165, 0.16), max(left.x, 0.0)) * (1.0 - min(left.x, 0.0));
      s.rough = min(s.rough * (1.0 + 1.2 * left.y), 1.0);
    }
    // What is seen flat shines, and what lies on it as well: there the light no longer finds the small roughness of a finish.
    s.rough *= 1.0 - (WOOD ? 0.25 : 0.4) * smoothstep(0.40, 0.12, normalize(uEye - p).y);
    // No two pieces lie quite level, and none is quite flat: a stone's edges are ground a hair lower than its middle, and a board is cupped.
    // By that each throws what it mirrors a hair aside, and an edge in it is broken from piece to piece.
    vec2 lean = (TILED ? 0.010 + 0.012 * smoothstep(0.86, 0.90, lot2.w) : OAK ? 0.012 : WOOD ? 0.013 : 0.007) * (owns(l, 10).xy - 0.5) + (WOOD ? vec2(0.0, 0.012) : vec2(0.0035)) * (l.at / l.size - 0.5);
    n -= bent(p.xz * 1.1 + uOwn);
    s.n = normalize(n + vec3(l.along.x, 0.0, l.along.y) * lean.x + vec3(across.x, 0.0, across.y) * lean.y);
    if (WOOD) {
      // Wood shines across its grain: seen along it, it is darker than seen from the side. And its fibres come out of the board at a slant, so
      // that it is lighter seen from one end than from the other: which boards stand out changes as one walks.
      vec2 h = normalize(uEye - p).xz;
      float c = dot(h, l.along);
      s.tone *= 1.0 + min(grain, 1.0) * ((OAK ? 0.10 : 0.03) * (dot(h, h) - 2.0 * c * c) + (OAK ? 0.08 : 0.06) * (lot3.w - 0.5) * c);
      // The lacquer sank into the fibres and lies in fine furrows along them: of the two ways the blocks lie, those one looks along show the room softer than those one looks across.
      if (!OAK) {
        s.rough *= 0.9 + 0.25 * c * c / max(dot(h, h), 0.01);
        // What the lacquer throws back never reaches the wood: seen flat, from across the room, there is less of the wood and more of the room in it.
        s.tone *= 1.0 - 0.95 * pow(1.0 - clamp(normalize(uEye - p).y, 0.0, 1.0), 5.0);
      }
    }
  }
}
// Where a lamp or a screen is plugged in: two boxes let into the floor of each room, on either side of its middle and off the way, with lids of brushed steel a hand wide. Each lies in a frame,
// in a gap where dust gathers, with a slot for the cable at one side.
void boxIn(inout Face s, vec2 q, float wide) {${BOXES}
  vec2 o = vec2(abs(q.x - 0.5 * (room.x + room.y)) - aside, q.y - along);
  float e = max(abs(o.x), abs(o.y)) - 0.068, lid = min(-e / wide, 1.0);
  if (e > 0.0) return;
  float dark = min(0.0014 / wide, 1.0) * clamp(1.5 - abs(abs(e + 0.0045) - 0.0035) / wide, 0.0, 1.0) + step(abs(o.x), 0.013) * step(abs(o.y - 0.052), 0.005);
  s.tone = mix(s.tone, vec3(0.115, 0.11, 0.10), lid) * (1.0 - 0.85 * dark);
  s.rough = mix(s.rough, 0.34, lid);
  s.f0 = mix(s.f0, 0.25 - 0.23 * dark, lid);
}
void floorFace(inout Face s, int stuff, vec3 p, vec3 n, float wide, bool near) {
  if (!SILVERED) {
    // How far a dot reaches on the floor. The pictures at rest are many, each a little beside the last: each may be sharper than one alone. But only
    // close by: a lens draws what lies some steps off softer than a scan is.
    float keen = uRest > 0.5 ? mix(0.6, 1.1, smoothstep(1.4, 5.5, distance(uEye, p))) : 1.0;
    vec2 dx = near ? keen * dFdx(p.xz) : vec2(wide, 0.0), dy = near ? keen * dFdy(p.xz) : vec2(0.0, wide);
    if (CONCRETE) concreteFace(s, uFine[stuff].y, p, n, dx, dy, near);
    else laidFace(s, uFine[stuff].y, p, n, dx, dy, near);
    if (SMALL && near && uFitted) boxIn(s, p.xz, wide);
  }
}
`;
