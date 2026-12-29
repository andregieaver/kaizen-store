// The single traces of a wall's years (D1080): `worn.ts` says where each is. Each is a flat piece right before its wall and takes, or gives, a share of whatever light the wall sends out there
// (`Zero, SrcColor`). So one short program does for every colour of paint, by day and in the evening, and the room's long programs know nothing of it.

import { BEFORE, TRACES } from "../worn";
import type { TraceKind } from "../worn";
import { PIECE_DOT } from "./rays";
import { f } from "./words";

const kindIs = (kind: TraceKind) => `kind == ${TRACES.indexOf(kind)}`;

export const WORN_VERTEX = /* glsl */ `
in vec3 position, on;
in vec4 what;
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 uPaint;
out vec3 vOn, vPlace;
flat out vec4 vWhat;
void main() {
  vOn = on;
  vPlace = position;
  vWhat = what;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  // The last two kinds are for dark paint. On any other nothing of them would be seen: so they are not drawn.
  if (what.x > ${f(TRACES.indexOf("dust") - 0.5)} && dot(uPaint, vec3(0.2126, 0.7152, 0.0722)) >= 0.4) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
}`;

/** The picture is kept pressed (`glsl/film.ts`), and what is taken of that in hundredths is seen as half as many on a screen, on white walls by day as on dark ones in the evening. */
export const WORN_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uPieces;
uniform highp usampler2D uNoted;
${PIECE_DOT}
uniform vec3 uPaint;                 // the walls' own colour
uniform float uWorn;                 // how much of all of them there is: 1 as it comes, 0 as if painted this morning
in vec3 vPlace, vOn;                 // where in the room; and where on it, from its middle, in metres: along it and across; and how much light comes along the wall, from the right
flat in vec4 vWhat;                  // which it is, its own chance number, and half of its length and width
out vec4 outColor;
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float told(int i, uint seed) { return float(pcg(uint(i) * 73856093u + pcg(seed * 19349663u))) / 4294967296.0; }
// Chance heights from -1 to 1, one apart, joined by soft hills, or straight: that has corners. And the same on a plane.
float hills(float x, uint seed) { float i = floor(x), f = x - i; f = f * f * (3.0 - 2.0 * f); return 2.0 * mix(told(int(i), seed), told(int(i) + 1, seed), f) - 1.0; }
float breaks(float x, uint seed) { float i = floor(x); return 2.0 * mix(told(int(i), seed), told(int(i) + 1, seed), x - i) - 1.0; }
float clouds(vec2 x, uint seed) { float i = floor(x.y), f = x.y - i; return mix(hills(x.x, seed + 31u * uint(int(i) + 400)), hills(x.x, seed + 31u * uint(int(i) + 401)), f * f * (3.0 - 2.0 * f)); }
// A hump with soft sides, 1 in its middle. Multiplied out: a card may reckon pow() by way of a logarithm, and of less than nothing that is no number.
float hump(float x) { return exp(-x * x); }
// How much of a dot is filled by a line that is so far off. broad: half of its width; dot_: how much of the wall the dot covers.
float line(float off, float broad, float dot_) { float w = max(broad, 0.5 * dot_); return (1.0 - smoothstep(w - 0.5 * dot_, w + 0.5 * dot_, abs(off))) * min(1.0, 2.0 * broad / dot_); }
// It goes over a picture at rest once its rays are followed, and how far off everything is is forgotten by then. But which piece is seen at a dot is written down (noted.ts), and a trace is seen on the one
// it lies on alone: a label hides it, though it is no thicker than a coin and stands across the room. On a walk nothing is written there.
bool hidden() {
  int piece = int(texelFetch(uNoted, ivec2(gl_FragCoord.xy), 0).w & 16383u) - 1;
  vec3 n = cross(pieceDot(piece, 1).xyz, pieceDot(piece, 2).xyz);
  return piece >= 0 && abs(dot(vPlace - pieceDot(piece, 0).xyz, n)) > ${f(2 * BEFORE)} * length(n);
}
void main() {
  int kind = int(vWhat.x + 0.5);
  uint own = uint(vWhat.y * 60000.0) * 16u;
  vec2 q = vOn.xy, half_ = vWhat.zw, dot_ = max(vec2(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y)))), 1e-5);
  float wide = max(dot_.x, dot_.y), up = 0.5 + 0.5 * q.x / half_.x;
  // soft: so many hundredths more or less of the light. gap: how much of a dot sends none. grey, chalk: how much of it is covered by what was rubbed on, or by dust of filler. shine: how much of it is newer
  // paint, which mirrors more.
  float soft = 0.0, gap = 0.0, grey = 0.0, chalk = 0.0, shine = 0.0;
  // Dark matt paint takes every touch, and shows it: what is lighter than that is soon too much, where pale paint asks for more before one sees anything.
  float light = max(dot(uPaint, vec3(0.2126, 0.7152, 0.0722)), 0.03), dark = 1.0 - smoothstep(0.05, 0.4, light), full = 1.7 - 0.7 * dark;
  // Light comes from over a wall, and from where the room's middle is: that flank of whatever stands out is the brighter one.
  float right = clamp(3.0 * vOn.z, -1.0, 1.0);
  if (${kindIs("joint")}) {
    // Paint dries otherwise on what was filled over a joint than on the boards beside it: a band a hand wide, a shade off, that stands out by a millimetre. One sees it where light falls along the wall,
    // for a stretch, and then has lost it. In places its tape shows, by two edges close beside each other: one is lit and one in shade, and only what dust lies between them is dark by itself.
    float off = q.y + 0.004 * hills(q.x * 3.0, own + 1u), t = off / 0.05;
    float shows = clamp(0.12 + 0.3 * hills(q.x * 1.4, own + 2u) + hump((up - 0.62 - 0.2 * told(2, own)) / 0.2), 0.0, 1.0);
    soft = 2.2 * (told(0, own) < 0.5 ? -1.0 : 1.0) * (1.0 - smoothstep(0.75, 1.35, abs(t))) + 2.4 * right * t * exp(0.5 - 0.5 * t * t);
    float edge = off - 0.026 - 0.0008 * breaks(q.x * 31.0, own + 5u);
    soft = shows * (soft + 7.0 * (right < 0.0 ? -1.0 : 1.0) * smoothstep(-0.3, 0.2, hills(q.x * 2.1, own + 3u)) * (line(edge - 0.0012, 0.0012, dot_.y) - line(edge + 0.0012, 0.0012, dot_.y)));
    gap = 0.4 * shows * smoothstep(-0.25, 0.15, hills(q.x * 1.7, own + 4u)) * line(edge, 0.0006, dot_.y);
    shine = 1.4 * shows * (1.0 - smoothstep(0.75, 1.35, abs(t)));
  } else if (${kindIs("lap")}) {
    // Each time the roller went a little further up or less: over that there is only what the brush laid. And where two of its lanes lie over each other there is more paint, which on dark walls one sees
    // from there down as far as the lamps' light falls along the wall.
    float lane = q.x / 0.225 + 9.0 * vWhat.y, ends = 1.0 - smoothstep(0.45, 1.0, abs(q.x) / half_.x), under = half_.y - q.y, over = under - 0.085 - 0.03 * hills(lane * 0.7, own + 1u) - 0.018 * (told(int(floor(lane)), own + 2u) - 0.5) - 0.003 * hills(q.x * 37.0, own + 3u);
    int two = int(floor(lane + 0.5));
    float off = (lane - float(two)) * 0.225 + 0.08 * (told(two, own + 6u) - 0.5) + 0.003 * hills(q.y * 9.0, own + uint(two + 60));
    shine = 1.7 * ends * (1.0 - smoothstep(0.25, 1.0, under / (half_.y * (0.7 + 1.3 * told(two, own + 4u))))) * max(0.0, 1.8 * told(two, own + 5u) - 0.2) * (1.0 - smoothstep(0.004, 0.022, abs(off)));
    soft = ends * (2.4 * hump((over - 0.006) / 0.007) - 3.2 * (1.0 - smoothstep(-0.014, 0.014, over)));
  } else if (${kindIs("filled")}) {
    // Filled with a fingertip, wiped smooth, and gone over with a brush as small as that, which is never set down right on the middle. One of the two was done with less care.
    int hole = q.x > 0.0 ? 1 : 0;
    vec2 at = vec2(abs(q.x) - half_.x + half_.y, q.y + 0.012 * (told(hole, own + 1u) - 0.5));
    float turn = atan(at.y, at.x) + 7.0, size = 0.014 + 0.01 * told(hole, own + 2u), r = length(at * vec2(1.0, 1.2));
    vec2 brush = mat2(0.8, 0.6, -0.6, 0.8) * (at - 0.018 * (vec2(told(hole, own + 6u), told(hole, own + 7u)) - 0.5));
    float some = hole == int(told(5, own) + 0.5) ? 1.0 : 0.45, dab = some * (1.0 - smoothstep(0.55, 0.85, length(brush * vec2(1.0, 1.5)) / half_.y * (1.0 + 0.3 * hills(turn, own + 4u)) + 0.12 * hills(brush.y * 420.0, own + 8u)));
    float over = some * (1.0 - smoothstep(0.7 * size, 1.1 * size, r * (1.0 + 0.25 * hills(turn * 1.3, own + 3u))));
    soft = (5.0 - 2.0 * dark) * over + 1.8 * dab;
    chalk = 0.007 * over + 0.002 * dab;
    shine = 0.35 * dab;
  } else if (${kindIs("plate")}) {
    // The plate stands out by as much as it is thick: its upper edge catches the light, and under the lower one there is a little shade. Over it runs the slot, filled and rubbed down, but not everywhere.
    vec2 p = vec2(q.y, q.x + half_.x - half_.y), d = abs(p) - 0.033;
    float off = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.008, lit = clamp(p.y / 0.036, -1.0, 1.0);
    soft = 1.2 * (1.0 - smoothstep(-0.002, 0.002, off)) + (lit > 0.0 ? 9.0 : 15.0) * lit * abs(lit) * line(off, 0.0012, wide) - 6.0 * max(-lit, 0.0) * step(0.0, off) * exp(-off / 0.005);
    float side = q.y + 0.003 * hills(q.x * 2.3, own + 1u), edge = abs(side) - 0.017 - 0.0012 * hills(q.x * 23.0, own + 2u);
    float shows = step(0.041, p.y) * clamp(0.4 + 0.5 * hills(q.x * 1.9, own + 3u) + hump((up - 0.3 - 0.35 * told(4, own)) / 0.22), 0.0, 1.0);
    soft += shows * (2.0 * (1.0 - smoothstep(-0.003, 0.002, edge)) + 4.5 * (side * (right < 0.0 ? -1.0 : 1.0) > 0.0 ? 1.0 : -1.0) * line(edge, 0.0014, dot_.y));
  } else if (${kindIs("touched")}) {
    // Two or three lanes of a small roller, each begun and ended elsewhere, with a hair of paint along the outer edges.
    float lanes = floor((half_.y - 0.01) / ${f(0.095 / 2)} + 0.5), at = (q.y + half_.y - 0.01) / 0.095, lane = clamp(floor(at), 0.0, lanes - 1.0);
    float high = half_.x * (0.96 - 0.4 * told(int(lane), own + 1u)), low = -half_.x * (0.96 - 0.4 * told(int(lane), own + 2u)), wet = 0.012 * clouds(vec2(q.x * 40.0, at * 5.0), own + 3u);
    float beside = min(at, lanes - at) * 0.095 + 0.002 * hills(q.x * 29.0, own + 4u), cover = smoothstep(-0.004, 0.004, beside) * (1.0 - smoothstep(-0.03, 0.012, q.x - high + wet)) * smoothstep(-0.012, 0.03, q.x - low + wet);
    soft = cover * (0.9 + 0.5 * clouds(q * vec2(9.0, 21.0), own + 5u)) + 1.6 * cover * line(beside, 0.0015, dot_.y);
    // Straight on it is hardly seen. From aside it mirrors a little more of the room than the paint round it: how far aside is told by how much wider than high the wall under a dot is.
    shine = cover * (0.8 + 0.4 * clouds(q * vec2(5.0, 17.0), own + 6u)) * (0.45 + 2.0 * smoothstep(0.15, 0.6, 1.0 - min(1.0, dot_.x / dot_.y)));
  } else if (${kindIs("hands")}) {
    // Fingers and sleeves, never at the same place: a soft grey, most in the middle, drawn out upwards.
    float reach = length(q / half_) + 0.3 * clouds(q * vec2(17.0, 27.0), own + 1u);
    grey = (0.07 + 0.02 * dark) * (1.0 - smoothstep(0.1, 0.95, reach)) * (0.7 + 0.3 * clouds(q * vec2(14.0, 95.0) + 0.6 * q.yx, own + 2u));
  } else if (${kindIs("rubbed")}) {
    // Nearly level, for it was carried or wheeled: each line begins where the thing touched, blunt, and trails off.
    float way = told(0, own) < 0.5 ? -1.0 : 1.0, x = q.x * way, much = 0.0;
    for (int i = 0; i < 3; i++) {
      float from = -half_.x * (0.96 - 0.5 * told(i + 1, own)), t = (x - from) / (half_.x * (0.5 + 0.9 * told(i + 4, own)));
      float at = half_.y * (1.3 * told(i + 7, own) - 0.65) + 0.03 * (told(i + 10, own) - 0.5) * q.x + 0.0016 * hills(q.x * 13.0, own + uint(i));
      if (t > 0.0 && t < 1.0) much += (1.0 - t) * smoothstep(0.0, 0.004, x - from) * line(q.y - at, 0.0012 + 0.0035 * told(i + 13, own), dot_.y) * (0.65 + 0.35 * hills(q.x * 70.0, own + uint(i + 5)));
    }
    grey = (0.085 + 0.05 * dark) * min(much, 1.2) + (0.02 + 0.02 * dark) * (1.0 - smoothstep(0.2, 1.0, length(q / half_) + 0.25 * clouds(q * vec2(13.0, 60.0), own + 9u)));
  } else if (${kindIs("dust")}) {
    // Thickest by the wall, where no broom gets to, and here and there wiped off by a cloth or a sleeve. On white paint one sees none of it. From far off a dot is deeper than all of the skirting.
    float lies = clamp(0.35 + 0.6 * hills(q.x * 1.3, own + 1u) + 0.4 * hills(q.x * 6.0, own + 2u) + 0.3 * hills(q.x * 41.0, own + 3u), 0.0, 1.0);
    grey = 0.11 * dark * lies * (0.7 + 0.3 * q.y / half_.y) * min(1.0, 2.0 * half_.y / dot_.y);
  } else if (${kindIs("lanes")}) {
    // Where two lanes of the roller lie over each other there is more paint, and each lane has a little more or less than the next. No two are as wide as each other, none is seen all the way up, and
    // whole stretches of a wall show none. From aside one sees more of them.
    float at = q.y / 0.215 + 40.0, lane = floor(at), edge = 0.0;
    for (int i = 0; i < 2; i++) {
      int two = int(lane) + i;
      float broad = 0.006 + 0.014 * told(two, own + 5u), off = (at - float(two)) * 0.215 + 0.012 * (told(two, own + 3u) - 0.5) + 0.004 * hills(q.x * 1.7 + 3.1 * float(two), own + 4u);
      edge = max(edge, (1.0 - smoothstep(broad, broad + 0.008 + 0.5 * dot_.y, abs(off))) * clamp(0.2 + 1.1 * hills(q.x * 0.9 + 5.7 * float(two), own + 6u), 0.0, 1.0) * told(two, own + 7u));
    }
    float more = clamp(0.35 + 0.9 * hills(q.x * 0.8 + 7.3 * lane, own + 1u), 0.0, 1.0) * (0.3 + 0.7 * told(int(lane), own + 2u)) - 0.35;
    float shows = clamp(0.55 + 0.9 * hills(q.y * 0.42, own + 8u), 0.0, 1.0) * smoothstep(0.0, 0.4, half_.y - abs(q.y)) * (1.0 - smoothstep(0.6, 1.0, abs(q.x) / half_.x));
    shine = dark * shows * (0.35 + 0.65 * smoothstep(0.1, 0.6, 1.0 - min(1.0, dot_.y / dot_.x))) * (0.8 * more + 1.6 * edge);
  } else {
    // No two lengths stand quite alike before the wall, so one takes the light a little otherwise than the next; and the joint between them opened by a hair as the wood dried.
    soft = 2.5 * (told(0, own) < 0.5 ? -1.0 : 1.0) * (q.x < 0.0 ? -1.0 : 1.0) * exp(-abs(q.x) / 0.12) * (1.0 - smoothstep(0.2, 0.3, abs(q.x)));
    gap = 0.55 * line(q.x - 0.0004 * hills(q.y * 60.0, own + 1u), 0.0006, dot_.x);
  }
  // Whatever paint a room has, what is rubbed on is the same grey, and what newer paint mirrors more is as much: on white next to nothing, on dark paint what one sees first. And it is cooler than the old.
  vec3 much = 0.01 * (full * soft * vec3(0.95, 1.0, 1.12) + (0.25 + 0.15 * dark) * shine / light);
  much += full * grey * (vec3(0.21, 0.2, 0.185) / max(uPaint, vec3(0.02)) - 1.0) + chalk * (vec3(0.62, 0.61, 0.58) / max(uPaint, vec3(0.02)) - 1.0);
  if (hidden()) discard;
  outColor = vec4((1.0 + uWorn * much) * (1.0 - uWorn * min(full * gap, 0.8)), 1.0);
}`;
