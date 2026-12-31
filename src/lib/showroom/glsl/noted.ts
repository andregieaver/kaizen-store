// The pictures at rest are drawn in two steps (D1080). Short programs, one for each part of a room, write down what is seen at each dot: which piece it is, which way it faces there, how
// rough it is, and what it sends of its own in the light that falls on it. Then one program, the same for the whole room and the works in it, follows the rays from there. One that did
// both took Direct3D's compiler four times as long as any of these. Part of `photo-shaders.ts`; `photo.ts` draws them, a quarter of the picture at a time.
// All of it goes into one picture of four whole numbers: Direct3D makes a program for the first picture it draws into, and for one with several it does so a second time (dull.ts).

import { TINTS } from "../rays";
import { waysFrom } from "./dull";
import { f, id } from "./words";

type Dots = readonly [number, number];
/** A camera's projection (`e`, column by column as three.js has it) that shows a part of a picture alone: of `all` its dots, across and up, `part` from `from` on. What lies in none of them is not drawn. */
export const partSeen = (e: ArrayLike<number>, all: Dots, from: Dots, part: Dots): number[] =>
  Array.from(e, (v, k) => {
    const i = k % 4;
    return i < 2 ? (all[i] * v + (all[i] - 2 * from[i] - part[i]) * e[k - i + 3]) / part[i] : v;
  });
/** From each dot of a picture, counted from its lower left corner, to the way a camera looks there: column by column, as a mat3 is told (`uLook`). `e`: its projection; `m`: where it stands. */
export function lookOf(e: ArrayLike<number>, m: ArrayLike<number>, [wide, high]: Dots): number[] {
  const ways = waysFrom(e, m), rows = [0, 3, 6];
  return [...rows.map((row) => (2 * ways[row]) / wide), ...rows.map((row) => (2 * ways[row + 1]) / high), ...rows.map((row) => ways[row + 2] - ways[row] - ways[row + 1])];
}

/** How far a piece reaches over the ones it meets, in dots. */
export const OVER = 0.15;
/** The most of a mirrored look that a surface lets be seen. */
const MOST = "4.0";
/** The most that a ray may bring to a painting's varnish, in well lit white walls; and what a pane before a work is: so far before it, and how much of each colour it gives back. Both steps go by these. */
export const VARNISHED = "6.0";
export const PANED = "outward = 0.0022; gloss = vec3(0.86, 1.0, 1.02);";

const SAID = /* glsl */ `
// A number from 0 to 1 in so many steps, the one over it or the one under as often as it lies near them: over many pictures that comes to the number itself.
uint inSteps(float v, float most, float r) { return uint(clamp(v, 0.0, 1.0) * most + r); }
`;
/** Declared by the programs that write it, and by the one that reads it. */
export const NOTED = /* glsl */ `
#ifdef STILL
${SAID}
#endif
#ifdef NOTES
flat in int vPiece;
out highp uvec4 outNoted;
void note(vec3 itself) { outNoted = uvec4(packHalf2x16(itself.rg), packHalf2x16(vec2(itself.b, 0.0)), 0u, uint(vPiece) + 1u); }
#endif
#ifdef FOLLOWS
uniform highp usampler2D uNoted;     // what was written down
uniform mat3 uLook;                  // from a dot of the picture to the way it looks
#endif
`;

/**
 * What the second step has to know: 14 bits say which piece, 48 what it sends itself and 32 which way it faces. Then how rough it is (11), how much it mirrors straight on (8), how much of
 * that is seen (10; nothing where no ray goes on) and whether it is dark (3); or of a mirror what it leaves of each colour (24), how rough (6), and whether something lies on it there or it is bent. Where it lies and what it is made
 * of its piece says, and how light it is around there the sheets of light do.
 * Which way it faces is packed by hand: with the language's own packSnorm2x16 a Mac wrote nothing down of that nor of the piece for the walls, the ceiling and the floor, and those were black at rest.
 */
export const WRITES = /* glsl */ `
  float lot = fract(61.0 * turn.x + 7.0 * turn.y);
  vec2 lies_ = n.xz / dot(abs(n), vec3(1.0));
  if (n.y < 0.0) lies_ = (1.0 - abs(lies_.yx)) * vec2(lies_.x < 0.0 ? -1.0 : 1.0, lies_.y < 0.0 ? -1.0 : 1.0);
  uint more = silver >= 0
    ? inSteps(plate.leaves.r, 255.0, lot) | inSteps(plate.leaves.g, 255.0, lot) << 8 | inSteps(plate.leaves.b, 255.0, lot) << 16 | inSteps(rough / 0.1, 63.0, lot) << 24 | (plate.soft > 0.01 ? 1u << 30 : 0u)
    : inSteps(rough, 2047.0, lot) | inSteps(sqrt(f0), 255.0, lot) << 11 | inSteps(rays ? sqrt(gloss.g / ${MOST}) : 0.0, 1023.0, lot) << 19 | inSteps(dark, 7.0, lot) << 29;
  uvec2 kept_ = uvec2(32767.0 * lies_ + 32767.5);
  outNoted = uvec4(packHalf2x16(min(itself.rg, 6e4)), packHalf2x16(vec2(min(itself.b, 6e4), 0.0)) | more << 16, kept_.x | kept_.y << 16, uint(vPiece) + 1u | uint(glass) << 14 | uint(swapped) << 15 | more & 0xffff0000u);
`;

/** The first look as it was written down, under the names it has in the programs that do all in one step. */
export const READS = /* glsl */ `
  uvec4 noted = texelFetch(uNoted, ivec2(gl_FragCoord.xy), 0);
  outColor = vec4(0.0);
  int piece = int(noted.w & 16383u) - 1;
  if (piece < 0) return;
  vec4 corner = pieceDot(piece, 0), side = pieceDot(piece, 1), other = pieceDot(piece, 2), lit = pieceDot(piece, 4);
  int vStuff = int(mod(corner.w, 64.0) + 0.5);
  vec3 itself = vec3(unpackHalf2x16(noted.x), unpackHalf2x16(noted.y).x);
  if (shines(OF)) { outColor = vec4(pressed(itself), OF == ${id("strip")} ? -1.0 : 0.0); return; }
  // Its dot looks through it at one place alone. No work hangs quite straight, and here it does: so on a frame's narrow side, seen aslant, that place would lie beside it.
  vec3 stands = cross(side.xyz, other.xyz), N = normalize(stands), look = uLook * vec3(AT_DOT, 1.0), over = uEye + look * (dot(corner.xyz - uEye, N) / dot(look, N)) - corner.xyz, V = -normalize(look);
  vec2 on_ = clamp(vec2(dot(over, side.xyz), dot(over, other.xyz)), 0.0, 1.0);
  vec3 vPlace = corner.xyz + (on_.x * cross(other.xyz, stands) + on_.y * cross(stands, side.xyz)) / dot(stands, stands);
  float far = distance(uEye, vPlace), wide = far * uDot;
  vec2 shift = chance(uvec2(AT_DOT));
  bool window_ = OF == ${id("window")}, pane = window_ || OF == ${id("pane")}, glass = (noted.w & (1u << 14)) != 0u, moved = (noted.w & (1u << 15)) != 0u, swapped = false, outer = false;
  uint more = noted.y >> 16 | noted.w & 0xffff0000u;
  vec2 lies_ = vec2(noted.z & 65535u, noted.z >> 16) / 32767.0 - 1.0;
  vec3 way_ = vec3(lies_.x, 1.0 - abs(lies_.x) - abs(lies_.y), lies_.y);
  if (way_.y < 0.0) way_.xz = (1.0 - abs(way_.zx)) * vec2(lies_.x < 0.0 ? -1.0 : 1.0, lies_.y < 0.0 ? -1.0 : 1.0);
  way_ = normalize(way_);
  int silver = mirrorOf(OF, vPlace, N);
  Plate plate = Plate(N, vec3(0.0), vec3(0.0), 0.0, 0.0);
  Face s = Face(vec3(0.0), 0.0, 0.0, way_);
  vec3 gloss = vec3(1.0);
  float outward = 0.0, dark = 0.0, brightest = OF == ${id("work")} && !glass ? ${VARNISHED} : 2.0;
  bool plaster = OF == ${id("wall")} || OF == ${id("ceiling")}, afar = OF == ${id("felt")} || OF == ${id("slat")}, matt = plaster || afar;
#ifdef MIRRORS
  if (silver >= 0) {
    float spread = 0.1 * float(more >> 24 & 63u) / 63.0;
    plate = Plate(way_, vec3(more & 255u, more >> 8 & 255u, more >> 16 & 255u) / 255.0, vec3(0.0), (more & (1u << 30)) == 0u ? 0.0 : silver == 0 ? 0.3 : 0.5, spread * spread);
    dark = step(0.01, plate.soft);
  } else
#endif
  {
    s.rough = float(more & 2047u) / 2047.0;
    s.f0 = float(more >> 11 & 255u) / 255.0;
    s.f0 *= s.f0;
    gloss *= float(more >> 19 & 1023u) / 1023.0;
    gloss *= gloss * ${MOST};
    dark = float(more >> 29) / 7.0;
#ifdef SUITED
    // Gold mirrors in its own colour: how much of the red and the blue beside the green stands with its piece (rays.ts, tinted).
    if (OF == ${id("frame")} && s.f0 > 0.1) gloss.rb *= vec2(mod(floor(0.5 * other.w), 1024.0), floor(other.w / 2048.0)) / ${f(TINTS)};
#endif
    // The pane before a work, and one of the two panes of the roof's glass; and the lining's face, for its slats seen from afar.
    if (glass) { ${PANED} }
    outer = pane && fract(shift.x + uFrame * 0.6180339887) > 0.5;
#ifdef SLATS
    if (moved) outward = max(way_.y < -0.5 ? vPlace.y - uLining.z : abs(vPlace.x) - uLining.y, 0.0);
#endif
  }
  // How light it is there: from the lamps and the sky, and what falls straight on it.
#ifdef GARDEN
  // What a photographed garden is seen through has one pane (photo-shaders.ts), and one of its windows a sash of its own.
  if (window_ && uGardenLit.w < 0.0) outer = false;
  // Drawn a hair larger than it is (OVER), and told as if it were not: so its gasket lies where a walk has it.
  vec2 vSize = 1.0 / vec2(length(side.xyz), length(other.xyz)), vDisc = (2.0 * on_ - 1.0) * vSize / (vSize + ${f(2 * OVER)} * wide);
#endif
  on_ = lit.xy + lit.zw * on_;
  vec4 falling_ = textureLod(uFalls, on_, 0.0);
  vec3 around_ = pane ? vec3(0.0) : textureLod(uLight, on_, 0.0).rgb, L = around_, instead = L;
  if (!pane) L += sunFell(falling_, false) + lampsFell(falling_);
`;

/** For the letters on the walls, which are drawn over a picture at rest once its rays are followed: whether something stands between the eye and a place. On a walk nothing is written there. */
export const PAST = /* glsl */ `
uniform highp usampler2D uNoted;
bool hidden(vec3 to) {
  int piece = int(texelFetch(uNoted, ivec2(gl_FragCoord.xy), 0).w & 16383u) - 1;
  vec3 n = cross(pieceDot(piece, 1).xyz, pieceDot(piece, 2).xyz);
  return piece >= 0 && dot(pieceDot(piece, 0).xyz - uEye, n) / dot(to - uEye, n) < 0.998;
}
`;
