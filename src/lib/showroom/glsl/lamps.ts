// The lamps as they are seen, and as dull surfaces mirror them (D1080). Part of `photo-shaders.ts`.

import { FRAME_AT } from "../glass-pieces";
import { HEAD_RADIUS, RAIL_WIDE } from "../options";
import { HEAD, HEADS, TRACK } from "../solid";
import { RINGS } from "../straight";
import { BEAM, LENS } from "./straight";
import { f, id } from "./words";

/** The track and the lamps' heads as things. Before `surface()`, which asks for them. */
export const HEADS_FACE = /* glsl */ `
// No more than so much of a light, in the colour it has: cut off each colour by itself, a warm lamp would come out blue.
vec3 held(vec3 c, float most) { return c * min(1.0, most / max(max(c.r, max(c.g, c.b)), 1e-4)); }
// Which lamp's head a piece of metal is part of, none being -1; and where on it: z along the way it points (aim) from its middle, and r out from that line, so far. metalFace tells it for good:
// inTube asks right after it, of the same place, and looking it up twice would make every program longer.
int lamp = -1;
vec3 aim, r;
float z, off_;
void headAt(vec3 p, vec2 at) {
  lamp = int(floor((at.x - ${f(HEADS.from - 0.5)}) / ${f(HEADS.each)}));
  if (lamp < 0 || lamp >= uMany.x) { lamp = -1; return; }
  aim = texelFetch(uPieces, ivec2(lamp, ${9 + RINGS.all}), 0).xyz;
  r = p - texelFetch(uPieces, ivec2(lamp, 0), 0).xyz + ${f(HEAD.light)} * aim;
  z = dot(r, aim);
  r -= z * aim;
  off_ = length(r);
  r /= max(off_, 1e-5);
  if (off_ > 0.05 || abs(z) > 0.09) lamp = -1;
}
// Lacquered metal, told from other metal by its pattern (solid.ts, buildRails and buildSpot). wide: how much of it one look covers.
void metalFace(inout Face s, vec3 p, vec3 n, vec2 at, float wide) {
  // What hangs under the ceiling is black or white (whiteMetal in options.ts), and satin: all that is lit in the room lies along it as a sheen. The bars up in the roof are dull.
#ifdef GARDEN
  // The frame of a window is black whatever hangs there: aluminium in a coat of powder, which is duller.
  if (at.x < ${f(FRAME_AT / 2)}) { s = Face(vec3(0.052, 0.053, 0.055), 0.4, 0.05, n); return; }
#endif
  vec4 paint = uRails;
  vec3 black = 1.5 * s.tone;
  s.tone *= paint.rgb;
  s.f0 *= 1.3;
  s.rough = 0.31;
  float across = at.x < ${f(TRACK)} || at.x > ${f(TRACK + RAIL_WIDE)} ? at.y - ${f(TRACK)} : at.x - ${f(TRACK)};
  if (n.y < -0.9 && across >= 0.0 && across <= ${f(RAIL_WIDE)}) {
    // The track from below: a lip on either side, and between them the slot the lamps hang in, out of which hardly any light comes back.
    // From across the room a dot takes in several times as much of it one way as the other. Drawn as if it were looked at straight on, its lips broke into dashes, and those ran along it on a walk.
#ifndef STILL
    vec3 way = p - uEye;
    wide *= length(vec2(1.0, (at.x < ${f(TRACK)} ? way.z : way.x) / way.y));
#endif
    float open = smoothstep(-0.5, 0.5, (min(across, ${f(RAIL_WIDE)} - across) - 0.0075) / max(wide, 0.0004));
    s.tone *= mix(paint.a, 0.2, open);
    s.f0 *= 1.0 - 0.9 * open;
    return;
  }
  headAt(p, at);
  if (lamp < 0) return;
  // They were bought in several years: on some white ones the ring in front, which holds the lens, is black, on the others it is as white as the rest; before it stands the edge of the pane. And white paint yellows by a lamp's warmth, on the oldest most.
  float own = fract(float(lamp) * 0.618034);
  s.tone *= 1.0 - own * vec3(0.05, 0.1, 0.2);
  if (z > 0.0475 && own < 0.55) s.tone = mix(black, s.tone, smoothstep(0.062 - wide, 0.062 + wide, z));
  if (abs(dot(n, aim)) > 0.7) {
    // Its two ends: whatever is turned has its edge taken off.
    float bevel = max(0.0016, wide);
    s.n = normalize(n + r * smoothstep(${f(HEAD_RADIUS)} - bevel, ${f(HEAD_RADIUS)}, off_) * min(1.0, 0.002 / bevel));
    return;
  }
  // Round, whatever the sixteen sides are that it is built of.
  s.n = dot(r, n) < 0.0 ? -r : r;
  // Inside it is black whatever the lamp is painted, or its lit wall would be seen from across the room.
  if (dot(r, n) < 0.0) { s.tone = vec3(0.018); return; }
  // On the back it has ribs, to let its warmth go.
  float soft = wide / 0.0062, rib = (z + 0.0585) / 0.0062, in_ = fract(rib);
  float cut = rib < 0.0 || rib > 5.0 ? 0.0 : mix(smoothstep(0.58 - 0.5 * soft, 0.58 + 0.5 * soft, in_) * (1.0 - smoothstep(1.0 - soft, 1.0, in_)), 0.4, smoothstep(0.35, 0.8, soft));
  s.tone *= 1.0 - 0.75 * cut;
  s.f0 *= 1.0 - 0.85 * cut;
}
// What a lamp's own lens throws on its head. From beside the lamp the inside of the tube is all one sees of its light, burnt out by the lens and softer towards the front. A pane lies
// in the mouth, and its edge stands out before the ring by a few millimetres: light runs along inside the glass and comes out there. So from behind and from across the room, too, one sees by a thin bright line
// that the lamp is lit. It is soon as bright as a camera can show, and goes down with a dimmer that is turned far down.
vec3 inTube(vec3 n, float wide) {
  if (lamp < 0 || texelFetch(uPieces, ivec2(lamp, 0), 0).w <= 0.0) return vec3(0.0);
  float line = max(0.003, wide), much = dot(n, aim) > 0.7 ? 2.0 * exp((${f(HEAD.bore)} - off_) / 0.002) : dot(r, n) < -0.7 ? 600.0 * exp((${f(HEAD.lens)} - z) / 0.006) + 50.0 : 0.3 / line * exp((z - ${f(HEAD.front)}) / line);
  return held(uLensLit, dot(r, n) > 0.7 ? 0.1 : 1.5) * much;
}
`;

/** From how rough on a surface at rest has the lamps in it reckoned. */
export const POLISHED = 0.045;

export const LAMPS = /* glsl */ `
// What a dull surface sends on along v of light that comes along l, the slant it falls at counted in (GGX, as facet() has it).
float sheen(vec3 v, vec3 l, vec3 n, float a, float f0) {
  float c = dot(n, l), cv = max(dot(n, v), 1e-3);
  if (c <= 0.0) return 0.0;
  vec3 h = normalize(v + l);
  float a2 = a * a, b2 = a2, ch = max(dot(n, h), 0.0), vh = max(dot(v, h), 0.0), d = ch * ch * (a2 - 1.0) + 1.0;
  if (STRAYS) {
    // Along the look a floor strays further than across it (upright): by so much less a lean that way counts.
    float tall2 = upright * upright, lean = vh - cv * ch;
    b2 *= tall2;
    d -= (1.0 - 1.0 / tall2) * lean * lean / max(1.0 - cv * cv, 1e-3);
  }
  float seen = (cv + sqrt(b2 + (1.0 - b2) * cv * cv)) * (c + sqrt(b2 + (1.0 - b2) * c * c));
  return fresnel(f0, vh).x * a2 * c / (PI * d * d * seen * upright);
}
// How much of a lamp mirrored in a dull surface is reckoned (gleam), so far off; what is left of it the rays have to find. At rest a strip is asked across its width, too, and
// so it is right in polished stone as well: there the few rays that found one left dots along it.
// On a walk all of a strip is told at once, and never finer than a dot (inStrip): so there it is right in every dull floor, and close by. One straight ray a dot met it here and missed it there.
float reckoned(float rough, float far, bool strip) {
  strip = strip && uRest < 0.5;
  return (uRest > 0.5 ? smoothstep(${f(POLISHED)}, 0.07, rough) : strip ? smoothstep(0.03, 0.05, rough) : smoothstep(0.06, 0.12, rough)) * (1.0 - smoothstep(0.36, 0.46, rough)) * (strip ? smoothstep(0.02, 0.06, far) : smoothstep(0.08, 0.2, far));
}
// Whether the wall between two rooms leaves the way from p along d open: only the opening in it does. The other room's lamps are most of them.
bool openTo(vec3 p, vec3 d) {
  if (uDoor.x <= 0.0) return true;
  vec2 t = (uDoor.zw - p.z) / d.z, off = max(abs(p.x + t * d.x) - uDoor.x, p.y + t * d.y - uDoor.y);
  return !(t.x > 0.0 && t.x < 1.0 && off.x > 0.03 || t.y > 0.0 && t.y < 1.0 && off.y > 0.03);
}
// Which place of a lit strip the way straight back from a surface passes nearest: so far from the strip's middle along it. w: from there to where the surface is.
float nearest(vec3 run, float reach, vec3 w, vec3 back) {
  float b = dot(back, run), t = (dot(run, w) - b * dot(back, w)) / max(1.0 - b * b, 1e-3);
  return clamp(t * b < dot(back, w) ? dot(run, w) : t, -reach, reach);
}
// How much of lamp or lit strip i a dull surface sends on along v, were nothing in between but the wall to the other room. It is asked at one place, r: on a lens anywhere
// (spread) or its middle, on a strip most often where the surface mirrors it most. d: from p to that place; lit: how bright it is there.
float asked(int i, vec3 p, vec3 v, vec3 n, vec3 back, float rough, float f0, vec2 r, bool spread, out vec3 d, out vec3 lit) {
  float a = rough * rough, much, far;
  vec4 at = texelFetch(uPieces, ivec2(i, 0), 0), one = texelFetch(uPieces, ivec2(i, 1), 0), two = texelFetch(uPieces, ivec2(i, 2), 0);
  if (i < uMany.x) {
    vec3 up = cross(two.xyz, one.xyz);
    float turned = 6.2831853 * r.y;
    lit = uLensLit;
    d = at.xyz - p + (spread ? ${f(LENS)} * sqrt(r.x) * (cos(turned) * two.xyz + sin(turned) * up) : vec3(0.0));
    float far2 = dot(d, d);
    far = sqrt(far2);
    vec3 w = d / far;
    float z = -dot(w, one.xyz);
    if (z <= 0.0 || at.w <= 0.0) return 0.0;
    vec2 q = vec2(dot(w, two.xyz) / one.w, dot(w, up) / two.w) / z;
    much = PI * at.w * ${BEAM} / far2;
  } else {
#ifdef STILL
    // Where along it: near the place the ray straight back from the surface passes it, and as far about that as the surface spreads its mirror.
    float reach = length(one.xyz);
    vec3 run = one.xyz / reach, w = p - at.xyz;
    float t = nearest(run, reach, w, back);
    vec3 q = t * run - w;
    float away = length(q), aside = length(q - back * max(dot(q, back), 0.0)), wide = sqrt(aside * aside + 4.0 * a * a * away * away) + 1e-4;
    float from = atan((-reach - t) / wide), to = atan((reach - t) / wide), x = wide * tan(mix(from, to, r.y));
    lit = held(uStripLit[1], 60.0);
    d = q + x * run + (spread ? (fract(5.3 * r.x + 0.41) - 0.5) * at.w * cross(run, two.xyz) : vec3(0.0));
    far = length(d);
    much = at.w * max(-dot(two.xyz, d), 0.0) / (far * far * far) * (to - from) * (wide * wide + x * x) / wide;
#endif
  }
  return openTo(p, d) ? much * reckoned(rough, far, i >= uMany.x) * sheen(v, normalize(d), n, a, f0) * lit.g : 0.0;
}
// The lamps and the lit strips as a dull surface mirrors them. A ray would find one of them once in a hundred times, and leave sparkle. So all
// of them are reckoned together, and let through by one ray to one of them, each as often as it counts.
vec3 gleam(vec3 p, vec3 v, vec3 n, float rough, float f0, vec2 r) {
  float sum = 0.0, pick = r.x, off = 0.0;
  vec3 tint = vec3(0.0), way = vec3(0.0), back = reflect(-v, n), d, lit;
  for (int i = 0; i < uMany.x + uMany.y; i++) {
    float much = asked(i, p, v, n, back, rough, f0, r, true, d, lit);
    if (!(much > 0.0)) continue;
    sum += much;
    pick = fract(pick * 7.13 + 0.618034 * float(i + 1));
    if (pick * sum < much) { off = length(d); way = d / off; tint = lit / lit.g; }
  }
  if (sum < 0.0004 * uUsual) return vec3(0.0);
  Met met;
  if (meets(p + n * 0.0006, way, off - 0.03, true, met)) return vec3(0.0);
  return sum * tint;
}
// A lamp's own face, as it is seen from a direction d (towards it).
vec3 lampSeen(int stuff, vec3 d, vec3 n) {
  // Of the lit strips those on a ledge shine out into the room, and those in the passage up and down.
  bool strip = stuff == ${id("strip")};
  // A spot's lens: as bright from inside its beam as nothing else in the room, and from beside it still far brighter than any wall.
  float straight = clamp(-dot(d, n), 0.0, 1.0);
  return held(strip ? uStripLit[abs(n.y) > 0.6 ? 1 : 0] : uLensLit * (8.0 * straight + 90.0 * straight * straight * straight + 4000.0 * smoothstep(0.90, 0.99, straight)), strip ? 60.0 : 120.0);
}
// A breath of each lamp's light gets out beside its lens, and lies on the ceiling above it.
vec3 overLamps(vec3 p) {
  float sum = 0.0;
  for (int i = 0; i < uMany.x; i++) {
    vec4 at = texelFetch(uPieces, ivec2(i, 0), 0);
    vec3 d = p - at.xyz;
    float far2 = dot(d, d) + 0.01;
    if (at.w > 0.0) sum += max(d.y, 0.0) / (far2 * sqrt(far2));
  }
  return 0.0035 * sum * uLensLit;
}
// How a lit strip's light lies over its milky cover, by where on it (a half either way of its middle): brightest along the middle and next to nothing at its edges, here a little more and there
// less, with one joint where two lengths of the profile meet, and with an end piece at either end that stays dark. wide: how much of its length one look covers.
float taped(vec2 q, float wide) {
  return (1.0 - 3.7 * q.y * q.y) * (0.92 + 0.08 * sin(29.0 * q.x + 2.0 * sin(11.0 * q.x))) * min(1.0, 0.5 + abs(q.x - 0.1) / (wide + 0.002)) * clamp(0.5 + (0.48 - abs(q.x)) / (wide + 0.003), 0.05, 1.0);
}
bool shines(int stuff) { return stuff == ${id("strip")} || stuff == ${id("lens")}; }
`;
