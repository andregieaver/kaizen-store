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

export const FLOOR = /* glsl */ `
uniform int uLaid;       // which floor lies here (photo-look.ts, LAID)
uniform vec4 uWalls[2];  // each room's walls: left, right, far, near

// One piece of a floor: where on it a place is, along it and across from its corner, its size, the way it lies, and a pair of numbers no other has.
struct Laid { vec2 at; vec2 size; vec2 along; vec2 one; };
const vec2 SLANT = vec2(0.70710678);
float own(Laid l, float k) { return speck(vec3(l.one, k)); }

float cut(float row, float i) { return 0.32 * (speck(vec3(i, row, 11.0)) - 0.5); }
Laid boards(vec2 p) {
  float row = floor(-p.x / ${f(BOARD.wide)}), z = p.y / ${f(BOARD.long)} + 0.382 * row + 0.2 * speck(vec3(row, 5.0, 12.0)), i = floor(z);${CUTS}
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

float joint(float v, float every, float off, float wide) {
  float t = mod(v + 100.0 * every + off, every);
  t = min(t, every - t);
  return 1.0 - smoothstep(0.0018 - wide * 0.5, 0.0018 + wide * 0.5, t);
}
void concreteFace(inout Face s, float grain, vec3 p, vec3 n, float wide, bool near) {
  // Ground and polished concrete: a scan laid twice at sizes that never line up, so no tile shows, over that the sweeps of the trowel, broad
  // patches where it dried sooner or later, and sawn joints.
  vec2 q = vec2(p.x, -p.z), turned = mat2(0.829, 0.559, -0.559, 0.829) * q;
  float dots = log2(max(wide * 2048.0, 1e-4));
  vec3 a = near ? texture(uFloor, q / 2.5).rgb : textureLod(uFloor, q / 2.5, max(dots - 1.32, 0.0)).rgb, b = near ? texture(uFloor, q / 4.7).rgb : textureLod(uFloor, q / 4.7, max(dots - 2.23, 0.0)).rgb;
  float sweep = (near ? texture(uFloor, turned / 6.3, 1.0).b : textureLod(uFloor, turned / 6.3, max(dots - 1.66, 1.0)).b) - 0.5;
  float patch_ = noise(vec3(turned * 0.55, 3.0)) + 0.5 * noise(vec3(turned * 1.7, 9.0)) + 0.3 * noise(vec3(q * 4.3, 5.0)) - 0.9;
  float cloud = remap(a.r * a.r + b.r * b.r, 0.10, 0.42, 0.72, 1.22) * (1.0 + 0.13 * sweep + 0.26 * patch_);
  float seam = max(joint(p.x, 3.25, 0.35, max(wide, 0.0006)), joint(-p.z, 3.4, 1.2, max(wide, 0.0006)));
  if (!near || wide > 0.004) seam *= min(1.0, 0.0036 / max(wide, 0.0036));
  s.tone = mix(s.tone * mix(1.0, cloud, grain), vec3(0.03), seam);
  s.rough = max(remap(a.g, 0.25, 0.85, 0.45, 1.5) * s.rough * (1.0 - 0.3 * sweep - 0.4 * patch_), seam);
  if (near) {
    // No slab is quite flat: what it mirrors bends a little.
    float e = 0.12;
    vec3 c = p * 1.3;
    float h = noise(c);
    s.n = normalize(n - 0.0022 * vec3(noise(c + vec3(e, 0, 0)) - h, 0.0, noise(c + vec3(0, 0, e)) - h) / e);
  }
}

void floorFace(inout Face s, int stuff, vec3 p, vec3 n, float wide, bool near) {
  float grain = uFine[stuff].y;
  if (${laid("mirror")}) return;
  if (${laid("concrete")}) { concreteFace(s, grain, p, n, wide, near); return; }
  bool oak = ${laid("oak")}, wood = oak || ${laid("parquet")}, tiled = ${laid("tiles")}, white = ${laid("marble")};
  Laid l;
  if (oak) l = boards(p.xz);
  else if (wood) l = blocks(p.xz);
  else l = slabs(p.xz, tiled ? vec2(0.4) : vec2(1.2, white ? 0.6 : 1.2), white ? 0.5 : 0.0, tiled ? SLANT : vec2(1.0, 0.0));
  // How far a dot reaches along and across the piece. The floor goes on over the joints, so these know nothing of them, and leave no seam there.
  vec2 across = vec2(-l.along.y, l.along.x), dx = near ? dFdx(p.xz) : vec2(wide, 0.0), dy = near ? dFdy(p.xz) : vec2(0.0, wide);
  dx = vec2(dot(dx, l.along), dot(dx, across));
  dy = vec2(dot(dy, l.along), dot(dy, across));
  vec2 w = max(abs(dx) + abs(dy), 1e-4);
  // The pictures at rest are many, each a little beside the last: each may be sharper than one alone.
  if (near && uRest > 0.5) { dx *= 0.6; dy *= 0.6; }
  vec2 turn = vec2(own(l, 1.0) < 0.5 ? -1.0 : 1.0, own(l, 2.0) < 0.5 ? -1.0 : 1.0), at = mix(l.size - l.at, l.at, step(0.0, turn)), some = vec2(own(l, 3.0), own(l, 4.0));
  float shade = own(l, 5.0) - 0.5, shine = own(l, 6.0) - 0.5, gap, bevel, dirt;
  vec3 tone;
  if (wood) {
    float row = floor(${f(BOARD.rows)} * own(l, 7.0));
    vec2 per = vec2(1.0 / ${f(BOARD.scan)}, 236.0 / (${f(BOARD.wide)} * 2048.0));
    vec2 from = vec2(0.02 + (${f(BOARD.scan - 0.04)} - l.size.x) * some.x, (${f(BOARD.wide)} - l.size.y) * some.y);
    vec3 a = 2.0 * textureGrad(uFloor, (from + at) * per + vec2(0.0, (row * 256.0 + 10.0) / 2048.0), dx * turn * per, dy * turn * per).rgb;
    // A few boards of every floor are a good deal darker than the rest.
    float dark = step(0.93, own(l, 8.0));
    tone = a * (1.0 + 0.17 * shade - 0.17 * dark) / 0.988 * vec3(1.0 + 0.04 * some.x - 0.02, 1.0, 1.02 - 0.04 * some.x);
    s.rough *= (1.0 + 0.3 * shine) * mix(1.25, 0.9, clamp(a.g, 0.0, 1.0));
    gap = 0.0003; bevel = 0.0012; dirt = 0.16;
  } else {
    float dark = tiled ? mod(l.one.x + l.one.y, 2.0) : white ? 0.0 : 1.0;
    vec2 from = 0.03 + (2.34 - l.size) * some;
    if (dark < 0.5) turn.y = turn.x;  // marble is sawn from one block: its veins all run one way
    at = mix(l.size - l.at, l.at, step(0.0, turn));
    float a = stoneAt(from + at, dark, dx * turn, dy * turn);
    if (dark > 0.5) {
      // Only a few slabs have a bold vein.
      a = min(a, 1.06) + max(a - 1.06, 0.0) * smoothstep(0.35, 1.0, own(l, 9.0)) * 0.9;
      tone = vec3(a * (1.0 + 0.10 * shade));
    } else {
      float vein = clamp(1.0 - a, 0.0, 1.0);
      tone = a * (1.0 + 0.05 * shade) * (1.0 - vein * vec3(0.10, 0.04, -0.06)) / 0.98;
    }
    s.rough *= 1.0 + 0.25 * shine;
    gap = tiled ? 0.0012 : 0.0008; bevel = 0.0012; dirt = 0.44;
    if (tiled) {
      vec3 pale = min(s.tone * mix(1.0, 1.94, min(grain, 1.0)), vec3(0.86));
      s.tone = dark > 0.5 ? max(2.0 * s.tone - pale, 0.03 * s.tone) : pale;
    }
  }
  s.tone *= max(mix(vec3(1.0), tone, grain), 0.0);
  // The joint, and the edges beside it, which are taken off a little: this piece's own, and across the joint the next one's.
  vec2 e = min(l.at, l.size - l.at), out_ = mix(vec2(1.0), vec2(-1.0), step(l.at, l.size - l.at));
  vec2 line = strip(e, -gap, gap, w), mine = strip(e, gap, gap + bevel, w), next = strip(e, -gap - bevel, -gap, w);
  float seam = 1.0 - (1.0 - line.x) * (1.0 - line.y), side = min(1.0, max(mine.x + next.x, mine.y + next.y));
  s.tone *= mix(1.0, dirt, seam) * (1.0 - 0.18 * side);
  s.rough = mix(s.rough, 1.0, seam);
  s.f0 *= 1.0 - 0.9 * seam;
  if (near) {
    // No two pieces lie quite level, and none is quite flat.
    vec2 lean = 0.0052 * (vec2(own(l, 10.0), own(l, 11.0)) - 0.5) + 0.45 * out_ * (mine - next);
    if (wood) lean.y += 0.004 * (l.at.y / l.size.y - 0.5);
    s.n = normalize(n + vec3(l.along.x, 0.0, l.along.y) * lean.x + vec3(across.x, 0.0, across.y) * lean.y);
    if (wood) {
      // Wood shines across its grain: seen along it, it is darker than seen from the side.
      vec2 h = normalize(uEye - p).xz;
      float c = dot(h, l.along);
      s.tone *= 1.0 + 0.10 * (dot(h, h) - 2.0 * c * c);
    }
  }
}
`;
