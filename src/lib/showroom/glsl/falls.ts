// What falls straight on everything in the room, from the spots and from the sun (D1080), laid out as the tracer's sheet of light is. What is looked at itself has that reckoned dot for
// dot, with its shadows as sharp as they are. But a ray that meets something, in lacquer, in a mirror or in the pane before a work, only looks it up here: to reckon it there as well took
// Direct3D's compiler longer than all the rest of such a program, and each picture one to three rays more for every dot. Part of `photo-shaders.ts`; `photo.ts` draws it, once for as long
// as nothing in the room is moved.

import { PIECE_DOT } from "./rays";
import { f, id } from "./words";

/** Clear of a piece's very edges, in metres: there it stands in the next one, and in its shadow or not as chance has it. */
const EDGE = 0.002;
/** The sheet has a byte for each number, or a phone had no room for it: the spots' light up to so many times a lens's own, right before a lamp, and so much warmer or colder than a lens at most. */
const MOST = "3.0", WARMEST = "0.25";

/** What the sheet says, as light: how much of the lamps' falls on a place, and how much of the sun's. counted: the sun that comes by the roof was looked for already. */
export const FELL = /* glsl */ `
vec3 lampsFell(vec4 fell) { float warm = ${WARMEST} * (2.0 * fell.a - 1.0); return ${MOST} * fell.r * uLensLit * vec3(1.0 + warm, 1.0, 1.0 - 2.2 * warm); }
#ifdef MIRRORS
vec3 sunFell(vec4 fell, bool counted) { return uSunLit * (sunny(fell.g) + fell.b); }
#else
vec3 sunFell(vec4 fell, bool counted) { return uSunLit * sunny((counted ? 0.0 : fell.g) + fell.b); }
#endif
`;

/** Every piece that has a place on the sheet, in that place, with half a sample more all round. `position`: which corner, and of which piece. */
export const FALLS_VERTEX = /* glsl */ `
precision highp int;
precision highp sampler2D;
in vec3 position;
uniform sampler2D uPieces;
uniform vec2 uSample;                // one sample, as a share of the sheet
flat out int vPiece;
out vec2 vOn;
${PIECE_DOT}
void main() {
  vPiece = int(position.z + 0.5);
  vec4 lit = pieceDot(vPiece, 4);
  vOn = lit.xy - 0.5 * uSample + position.xy * (lit.zw + uSample);
  gl_Position = pieceDot(vPiece, 2).w > 0.5 ? vec4(2.0 * vOn - 1.0, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

/**
 * The four numbers: the spots, as shares of a lens's own light; the sun that comes by the roof; the sun that comes by a window, or in a room with mirrors, where nobody asks which way it
 * came, what a mirror floor throws there; and how much warmer than a lens the lamps are that the first comes from. The first three are written as a screen's colours are, in finer steps
 * the darker they are, and the graphics card reads them back as light. The steps are blurred by a little chance.
 */
export const FALLS_FRAGMENT = (common: string) => /* glsl */ `
${common}
flat in int vPiece;
in vec2 vOn;
uniform vec2 uSample;
out vec4 outColor;
void main() {
  vec4 corner = pieceDot(vPiece, 0), s = pieceDot(vPiece, 1), t = pieceDot(vPiece, 2), lit = pieceDot(vPiece, 4);
  // What measures along the two edges says where they run (rays.ts, measuring).
  vec3 n = cross(s.xyz, t.xyz);
  vec2 each = vec2(length(s.xyz), length(t.xyz)), clear = min(${f(EDGE)} * each, 0.5), on = clamp((vOn - lit.xy) / max(lit.zw, vec2(1e-6)), clear, 1.0 - clear), apart = uSample / max(lit.zw * each, vec2(1e-6));
  vec3 p = corner.xyz + (on.x * cross(t.xyz, n) + on.y * cross(n, s.xyz)) / dot(n, n);
  n = normalize(n);
  int stuff = int(mod(corner.w, 64.0) + 0.5), work = int(floor(corner.w / 64.0)) - 1;
  float wide = min(max(apart.x, apart.y), 0.02), straight, lets = pastDoor(p, n, uSunWay, wide), noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
#ifdef GARDEN
  slatted = stuff == ${id("blind")};
#endif
  vec3 sun = sunHere(p, n, wide, vec2(0.0), true, straight), spots = spotsAt(p, n, pieceDot(vPiece, 5), stuff == ${id("card")} || stuff == ${id("plate")} ? -1 : work, wide);
  vec3 fell = vec3(spots.g / ${MOST}, straight * lets, max(sun.g - straight, 0.0) * lets);
#if defined(GARDEN) && !defined(MIRRORS)
  if (roofLets(p, (uHigh.x - p.y) / uSunWay.y, wide) < 0.002) fell = fell.xzy;
#endif
  fell += noise * step(1e-6, fell) * max(vec3(0.0774), 2.275 * pow(fell, vec3(0.5833))) / 255.0;
  outColor = vec4(fell, 0.5 + 0.5 * (spots.r / max(spots.g, 1e-6) - 1.0) / ${WARMEST});
}`;
