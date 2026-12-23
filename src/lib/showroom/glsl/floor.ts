// What the floor is made of (D1080): poured concrete, or boards, blocks, slabs and tiles laid one beside the other. Part of `photo-shaders.ts`.
//
// Every piece that is laid reads its scan at a place of its own, turned its own way, and has its own shade, its own shine and a lean of its
// own: that is what breaks a mirror picture from board to board. All of it is told as shares of the floor's colour that come to 1 taken over
// the floor, for that colour is all the tracer knows of it (`tracedColours()`).

import { LAID } from "../photo-look";
import type { FloorKey } from "../options";
import { f } from "./words";

const laid = (floor: FloorKey) => `uLaid == ${LAID.indexOf(floor)}`;
/** How wide a board is, and how far apart the cuts in a row of them are; the scan of boards is as long as `SCAN` and holds eight of them. */
export const BOARD = { wide: 0.15, long: 1.2, scan: 1.7, rows: 8 };
/** The side of the squares a herringbone's blocks are laid out on: a block is five of them long. */
export const BLOCK = 0.12;

/** Which board of its row a place is on, and from where to where that one goes: z and the cuts are counted in `BOARD.long`. Its words are run by a test, too. */
export const CUTS = /* glsl */ `
  float a = i + cut(row, i), b = i + 1.0 + cut(row, i + 1.0);
  if (z < a) { i = i - 1.0; b = a; a = i + cut(row, i); }
  else if (z >= b) { i = i + 1.0; a = b; b = i + 1.0 + cut(row, i + 1.0); }`;
/** Whose square (i, j) is: that of a block which lies along i and starts at (from, j), or of one that stands along j and starts at (i, from). */
export const HERRINGBONE = /* glsl */ `
  float d = mod(i - j, 10.0);
  bool lying = d < 4.5;
  float from = lying ? i - d : j - (9.0 - d);`;

/** How much the concrete's scan throws back taken as a whole (floor.test.ts measures it): what it is counted from. */
export const SAND = 0.147;

export const FLOOR = /* glsl */ `
uniform int uLaid;       // which floor lies here (photo-look.ts, LAID)
uniform float uOwn;      // a number of this showroom's own (photo-look.ts, ownNumber): no other has the same boards, or the same stains

// One piece of a floor: where on it a place is, along it and across from its corner, its size, the way it lies, and a pair of numbers no other has.
struct Laid { vec2 at; vec2 size; vec2 along; vec2 one; };
const vec2 SLANT = vec2(0.70710678);
float own(Laid l, float k) { return speck(vec3(l.one, k + uOwn)); }

// Smooth chance along a line, and on the floor: noise() asks four times and twice as often for as much.
float wave(float x, float k) { float i = floor(x), f = x - i; return mix(speck(vec3(i, k, 77.0)), speck(vec3(i + 1.0, k, 77.0)), f * f * (3.0 - 2.0 * f)); }
float field(vec2 p, float k) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(speck(vec3(i, k)), speck(vec3(i + vec2(1.0, 0.0), k)), f.x), mix(speck(vec3(i + vec2(0.0, 1.0), k)), speck(vec3(i + 1.0, k)), f.x), f.y);
}

float cut(float row, float i) { return 0.32 * (speck(vec3(i, row, 11.0 + uOwn)) - 0.5); }
Laid boards(vec2 p) {
  float row = floor(-p.x / ${f(BOARD.wide)}), z = p.y / ${f(BOARD.long)} + 0.382 * row + 0.2 * speck(vec3(row, 5.0, 12.0 + uOwn)), i = floor(z);${CUTS}
  return Laid(vec2((z - a) * ${f(BOARD.long)}, -p.x - row * ${f(BOARD.wide)}), vec2((b - a) * ${f(BOARD.long)}, ${f(BOARD.wide)}), vec2(0.0, 1.0), vec2(i, row));
}
Laid blocks(vec2 p) {
  vec2 q = vec2(dot(p, SLANT), dot(p, vec2(-SLANT.x, SLANT.y))), size = vec2(5.0, 1.0) * ${f(BLOCK)};
  float i = floor(q.x / ${f(BLOCK)}), j = floor(q.y / ${f(BLOCK)});${HERRINGBONE}
  if (lying) return Laid(q - vec2(from, j) * ${f(BLOCK)}, size, SLANT, vec2(from, 2.0 * j));
  return Laid(vec2(q.y - from * ${f(BLOCK)}, (i + 1.0) * ${f(BLOCK)} - q.x), size, vec2(-SLANT.x, SLANT.y), vec2(i, 2.0 * from + 1.0));
}
// Slabs and tiles in rows, every other row moved along by a share of a slab.
Laid slabs(vec2 p, vec2 size, float moved, vec2 along) {
  vec2 q = vec2(dot(p, along), dot(p, vec2(-along.y, along.x)));
  float j = floor(q.y / size.y);
  q.x += moved * size.x * mod(j, 2.0);
  float i = floor(q.x / size.x);
  return Laid(q - vec2(i, j) * size, size, along, vec2(i, j));
}

// How much of a dot that is w wide, its middle d off a line, the strip from a to b on this side of that line takes.
vec2 strip(vec2 d, float a, float b, vec2 w) { return clamp((b - d) / w + 0.5, 0.0, 1.0) - clamp((a - d) / w + 0.5, 0.0, 1.0); }

// The scan of two stones: how many times lighter a place is than the stone taken as a whole. dark: the limestone, not the marble.
float stoneAt(vec2 metres, float dark, vec2 gx, vec2 gy) {
  vec2 per = vec2(0.5, 1.0) / 2.4;
  float c = clamp(textureGrad(uFloor, metres * per + vec2(0.5 * dark, 0.0), gx * per, gy * per).r, 0.052, 0.948) * 2.0 - 1.0;
  return exp2(0.5 * c / (1.0 - abs(c)));
}

// How far off the nearest wall of its room is. Where the passage opens there is none, and a second room that is not there has none either.
float toWall(vec2 q) {
  float far = 9.0;
  bool open = uWalls[1].y > uWalls[1].x && abs(q.x) < 1.1;
  for (int i = 0; i < 2; i++) {
    vec4 room = uWalls[i];
    vec4 off = vec4(q.x - room.x, room.y - q.x, q.y - room.z, room.w - q.y);
    if (room.y <= room.x || min(min(off.x, off.y), min(off.z, off.w)) < -0.02) continue;
    if (open && i == 0) off.z = 9.0;
    if (open && i == 1) off.w = 9.0;
    far = min(min(off.x, off.y), min(off.z, off.w));
  }
  return far;
}

// A hairline crack across a panel between the saw's cuts: some have one. It wanders, and here and there it closes. at: how many panels in, and which.
float crackAt(vec2 at, vec2 panel, float mine, float wide) {
  vec2 which = floor(at);
  float any = speck(vec3(which, 13.0 + mine));
  if (any > 0.6) return 0.0;
  float round_ = 6.2831853 * speck(vec3(which, 14.0 + mine)), other = floor(900.0 * any);
  vec2 way = vec2(cos(round_), sin(round_)), c = panel * (at - which - 0.3 - 0.4 * vec2(speck(vec3(which, 15.0 + mine)), speck(vec3(which, 16.0 + mine))));
  float s = dot(c, way), t = dot(c, vec2(-way.y, way.x));
  if (abs(t) > 0.22) return 0.0;
  t += 0.30 * (wave(s * 1.1, other) - 0.5) + 0.07 * (wave(s * 5.3, other + 1.0) - 0.5);
  if (abs(t) > 0.03 + wide) return 0.0;
  t += 0.018 * (wave(s * 24.0, other + 2.0) - 0.5) + 0.004 * (wave(s * 130.0, other + 3.0) - 0.5);
  float open = 0.0002 + 0.0005 * wave(s * 3.1, other + 4.0);
  return strip(vec2(abs(t)), -open, open, vec2(wide)).x * smoothstep(0.22, 0.5, wave(s * 1.3, other + 5.0));
}

void concreteFace(inout Face s, float grain, vec3 p, vec3 n, vec2 dx, vec2 dy, bool near) {
  // Ground and polished concrete: a scan laid twice at sizes that never line up, so no tile shows, over that the sweeps of the trowel, broad
  // patches where it dried sooner or later, and sawn joints. Where the trowel went over it longer it is darker, and shines more.
  // Each room was poured by itself, so none has another's stains: the scan starts elsewhere there, and lies another way round.
  bool pair = uWalls[1].y > uWalls[1].x, further = pair && p.z < uWalls[1].w;
  float mine = uOwn + (further ? 32.0 : 0.0), round_ = 6.2831853 * speck(vec3(1.0, 1.0, mine));
  mat2 lies = mat2(cos(round_), sin(round_), sin(round_), -cos(round_)), turned = mat2(0.829, 0.559, -0.559, 0.829);
  vec2 q = lies * p.xz + 40.0 * vec2(speck(vec3(2.0, 1.0, mine)), speck(vec3(3.0, 1.0, mine))), r = turned * q;
  vec2 qx = lies * dx, qy = lies * dy, rx = turned * qx, ry = turned * qy, w = max(abs(dx) + abs(dy), 1e-4);
  float dot_ = max(w.x, w.y);
  vec2 two = textureGrad(uFloor, r / 5.1, rx / 5.1, ry / 5.1).rb;  // the tone, and the sweeps, which are of another floor
  float a = textureGrad(uFloor, q / 2.5, qx / 2.5, qy / 2.5).r, b = two.x, sweep = max(two.y - 0.5, -0.2);
  float patch_ = field(r * 0.55, 3.0) + 0.5 * field(r * 1.7, 9.0) + 0.3 * field(q * 4.3, 5.0) - 0.9;
  float cloud = (0.16 + 0.8 * (a * a + b * b) / ${f(2 * SAND)}) * (1.0 + 0.5 * sweep + 0.55 * patch_);  // which adds four hundredths
  // Close by the scan runs out of dots: the sand in it is told by the same scan, finer.
  float fine = near ? 1.0 - smoothstep(0.0012, 0.0035, dot_) : 0.0;
  if (fine > 0.0) { float c = textureGrad(uFloor, r / 0.71, rx / 0.71, ry / 0.71).r; cloud *= 1.0 + fine * 0.55 * (c * c / ${f(SAND)} - 1.0); }
  // Sand in the cement, and pinholes where there was air: further off all that is left of them is that no floor is smooth. The moving picture
  // looks once at each dot, and would boil with them.
  float see = !near ? 0.0 : uRest > 0.5 ? 1.0 : 1.0 - smoothstep(0.0009, 0.0022, dot_), hole = 0.0;
  if (see > 0.0) {
    cloud *= 1.0 + see * 0.42 * (0.5 * field(q * 520.0, 41.0) + 0.5 * field(q * 210.0, 42.0) - 0.5);
    vec2 cell = floor(q / 0.045);
    float any = speck(vec3(cell, 43.0));
    if (any < 0.5) hole = see * min(grain, 1.0) * (1.0 - smoothstep(0.6, 1.2, length(q / 0.045 - cell - 0.1 - 0.8 * vec2(speck(vec3(cell, 44.0)), speck(vec3(cell, 45.0)))) * 0.045 / (0.0005 + 0.011 * any * any * any)));
  }
  s.tone *= max(mix(1.0, cloud, grain), 0.0) * (1.0 - 0.6 * hole);
  s.rough = min(s.rough * (1.47 + 1.35 * (a - 0.38)) * (1.0 + 0.35 * sweep + 0.45 * patch_), 1.0);
  // Dust and the mop's edge leave it duller, and a little darker, along the walls.
  float foot = near ? toWall(p.xz) : 9.0;
  if (foot < 0.3) {
    float dull = 1.0 - smoothstep(0.0, 0.10 + 0.12 * field(q * 6.0, 7.0), foot);
    s.tone *= 1.0 - 0.13 * dull;
    s.rough = mix(s.rough, max(s.rough, 0.42), dull);
  }
  // The saw's cuts share each room out, more or less evenly, and the passage was poured up to a joint at either end.
  vec4 room = uWalls[further ? 1 : 0];
  vec2 size = room.yw - room.xz, many = max(floor(size / 3.3 + 0.5), 1.0), panel = size / many;
  vec2 at = (p.xz - room.xz) / panel - 0.3 * (vec2(speck(vec3(4.0, 1.0, mine)), speck(vec3(5.0, 1.0, mine))) - 0.5);
  vec2 e = mix(vec2(9.0), panel * abs(at - clamp(floor(at + 0.5), vec2(1.0), max(many - 1.0, 1.0))), step(1.5, many));
  if (pair) e.y = min(e.y, min(abs(p.z - uWalls[0].z), abs(p.z - uWalls[1].w)));
  // The saw's cut, its edges a little worn.
  vec2 half_ = near && min(e.x, e.y) < 0.02 ? vec2(0.0014 + 0.0011 * smoothstep(0.4, 0.95, field(q * 17.0, 21.0))) : vec2(0.0017);
  vec2 line = vec2(strip(e, -half_.x, half_.x, w));
  float seam = 1.0 - (1.0 - line.x) * (1.0 - line.y);
  if (near && dot_ < 0.02) seam = max(seam, 0.75 * crackAt(at, panel, mine, dot_));
  s.tone *= 1.0 - 0.86 * seam;
  s.rough = mix(s.rough, 1.0, seam);
  s.f0 *= 1.0 - 0.9 * seam;
  if (near) {
    // No slab is quite flat: what it mirrors bends a little.
    vec2 c = p.xz * 1.3;
    float h = field(c, 13.0);
    s.n = normalize(n - 0.018 * vec3(field(c + vec2(0.12, 0.0), 13.0) - h, 0.0, field(c + vec2(0.0, 0.12), 13.0) - h));
  }
}

void floorFace(inout Face s, int stuff, vec3 p, vec3 n, float wide, bool near) {
  float grain = uFine[stuff].y;
  if (${laid("mirror")}) return;
  // How far a dot reaches on the floor. The pictures at rest are many, each a little beside the last: each may be sharper than one alone.
  vec2 dx = near ? dFdx(p.xz) : vec2(wide, 0.0), dy = near ? dFdy(p.xz) : vec2(0.0, wide);
  if (near && uRest > 0.5) { dx *= 0.6; dy *= 0.6; }
  if (${laid("concrete")}) { concreteFace(s, grain, p, n, dx, dy, near); return; }
  bool oak = ${laid("oak")}, wood = oak || ${laid("parquet")}, tiled = ${laid("tiles")}, white = ${laid("marble")};
  Laid l;
  if (oak) l = boards(p.xz);
  else if (wood) l = blocks(p.xz);
  else l = slabs(p.xz, tiled ? vec2(0.4) : vec2(1.2, white ? 0.6 : 1.2), white ? 0.5 : 0.0, tiled ? SLANT : vec2(1.0, 0.0));
  // The same along and across the piece. The floor goes on over the joints, so these know nothing of them, and leave no seam there.
  vec2 across = vec2(-l.along.y, l.along.x);
  dx = vec2(dot(dx, l.along), dot(dx, across));
  dy = vec2(dot(dy, l.along), dot(dy, across));
  vec2 w = max(abs(dx) + abs(dy), 1e-4);
  vec2 turn = vec2(own(l, 1.0) < 0.5 ? -1.0 : 1.0, own(l, 2.0) < 0.5 ? -1.0 : 1.0), at = mix(l.size - l.at, l.at, step(0.0, turn)), some = vec2(own(l, 3.0), own(l, 4.0));
  float shade = own(l, 5.0) - 0.5, shine = own(l, 6.0) - 0.5, gap, bevel, pale = 0.0;
  vec3 tone, beside = s.tone, dirt = s.tone;  // of the piece itself, of those beside it, and of what lies in the joints
  if (wood) {
    float row = floor(${f(BOARD.rows)} * own(l, 7.0));
    vec2 per = vec2(1.0 / ${f(BOARD.scan)}, 236.0 / (${f(BOARD.wide)} * 2048.0));
    vec2 from = vec2(0.02 + (${f(BOARD.scan - 0.04)} - l.size.x) * some.x, (${f(BOARD.wide)} - l.size.y) * some.y);
    vec3 a = 2.0 * textureGrad(uFloor, (from + at) * per + vec2(0.0, (row * 256.0 + 10.0) / 2048.0), dx * turn * per, dy * turn * per).rgb;
    // A few boards of every floor are a good deal darker than the rest, and browner.
    float dark = step(0.93, own(l, 8.0));
    tone = (1.25 * a - 0.25) * (1.0 + 0.22 * shade - 0.24 * dark) / 0.983 * vec3(0.97 + 0.06 * some.x + 0.03 * dark, 1.0, 1.04 - 0.08 * some.x - 0.07 * dark);
    s.rough *= (1.0 + 0.3 * shine) * mix(1.25, 0.9, clamp(a.g, 0.0, 1.0));
    gap = 0.0003; bevel = 0.0012; dirt *= 0.16;
  } else {
    float dark = tiled ? mod(l.one.x + l.one.y, 2.0) : white ? 0.0 : 1.0;
    // Each is sawn from a place of its own, and laid either way up. Some of the marble's veins run across the others'.
    bool upright = dark < 0.5 && own(l, 7.0) < 0.3;
    vec2 size = upright ? l.size.yx : l.size, place = 0.03 + (2.34 - size) * some, gx = dx * turn, gy = dy * turn;
    float a = stoneAt(place + (upright ? at.yx : at), dark, upright ? gx.yx : gx, upright ? gy.yx : gy);
    if (dark > 0.5) {
      // Only a few slabs have a bold vein, and where the stone is paler it takes less of a polish.
      a = min(a, 1.25) + max(a - 1.25, 0.0) * smoothstep(0.25, 0.9, own(l, 9.0));
      tone = vec3(a * (1.0 + 0.12 * shade));
      s.rough *= 1.0 + 1.3 * (min(a, 1.3) - 1.0);
    } else {
      a = 1.0 + (a - 1.0) * (0.45 + 0.9 * own(l, 9.0));
      float vein = clamp(1.0 - a, 0.0, 1.0);
      // Small tiles come out of many blocks, some a little greyer or creamier than others; slabs that lie together are sawn from one.
      tone = a * (1.0 + (tiled ? 0.14 : 0.07) * shade) * (1.0 - vein * vec3(0.10, 0.04, -0.06)) * (1.0 + (tiled ? 1.0 : 0.4) * (some.x - 0.5) * vec3(0.02, 0.0, -0.05)) / 0.98;
      s.rough *= 1.0 + 0.8 * vein;
      // An owner's black marble has white veins, as in the ordinary look (floors.ts).
      if (white) pale = (1.0 - smoothstep(0.08, 0.22, dot(s.tone, vec3(0.2126, 0.7152, 0.0722)))) * smoothstep(0.06, 0.42, vein * grain);
    }
    // Close by the scan runs out of dots: the crystals of the marble and the grain of the limestone go on.
    float fine = !near ? 0.0 : uRest > 0.5 ? 1.0 : 1.0 - smoothstep(0.0006, 0.0017, max(w.x, w.y));
    if (fine > 0.0) tone *= 1.0 + fine * mix(0.07, 0.20, dark) * (0.6 * field(l.at * 820.0, 51.0) + 0.4 * field(l.at * 310.0, 52.0) - 0.5);
    s.rough *= 1.0 + 0.25 * shine;
    gap = tiled ? 0.0012 : 0.0008; bevel = 0.0012; dirt *= 0.44;
    if (tiled) {
      vec3 light = min(s.tone * mix(1.0, 1.94, min(grain, 1.0)), vec3(0.86));
      vec3 black = max(2.0 * s.tone - light, 0.03 * s.tone);
      s.tone = dark > 0.5 ? black : light;
      beside = dark > 0.5 ? light : black;
    }
  }
  s.tone = mix(s.tone * max(mix(vec3(1.0), tone, grain), 0.0), vec3(0.57, 0.555, 0.51), pale);
  // A dot on the edge of a piece takes some of the next one, too: the one picture there is on the move would show steps there.
  vec2 e = min(l.at, l.size - l.at), over = clamp(0.5 - e / w, 0.0, 0.5);
  s.tone = mix(s.tone, beside, over.x + over.y - 2.0 * over.x * over.y);
  // The joint, and the edges beside it, which are taken off a little: this piece's own, and across the joint the next one's.
  vec2 out_ = mix(vec2(1.0), vec2(-1.0), step(l.at, l.size - l.at));
  vec2 line = strip(e, -gap, gap, w), mine = strip(e, gap, gap + bevel, w), next = strip(e, -gap - bevel, -gap, w);
  float seam = 1.0 - (1.0 - line.x) * (1.0 - line.y), side = min(1.0, max(mine.x + next.x, mine.y + next.y));
  s.tone = mix(s.tone * (1.0 - 0.18 * side), dirt, seam);
  s.rough = mix(s.rough, 1.0, seam);
  s.f0 *= 1.0 - 0.9 * seam;
  // Feet, mops and years: nowhere does a floor shine quite as it does a step further on, and least of all along the walls.
  float dull = near ? 1.0 - smoothstep(0.0, 0.16, toWall(p.xz)) : 0.0;
  s.rough = min(s.rough * (0.86 + 0.28 * field(p.xz * 1.9, 3.0 + uOwn)) * (1.0 + 0.5 * dull), 1.0);
  s.tone *= 1.0 - 0.07 * dull;
  if (near) {
    // No two pieces lie quite level, and none is quite flat.
    vec2 lean = 0.0052 * (vec2(own(l, 10.0), own(l, 11.0)) - 0.5) + 0.45 * out_ * (mine - next);
    if (wood) lean.y += 0.004 * (l.at.y / l.size.y - 0.5);
    s.n = normalize(n + vec3(l.along.x, 0.0, l.along.y) * lean.x + vec3(across.x, 0.0, across.y) * lean.y);
    if (wood) {
      // Wood shines across its grain: seen along it, it is darker than seen from the side. And its fibres come out of the board at a slant, so
      // that it is lighter seen from one end than from the other: which boards stand out changes as one walks.
      vec2 h = normalize(uEye - p).xz;
      float c = dot(h, l.along);
      s.tone *= 1.0 + min(grain, 1.0) * (0.10 * (dot(h, h) - 2.0 * c * c) + 0.17 * (own(l, 12.0) - 0.5) * c);
    }
  }
}
`;
