// The garden's glass in the photoreal look (D1080): the sun that comes in through it, past its bars and its blinds, and the garden as
// what mirrors it shows it. Part of `photo-shaders.ts`; `glass-light.ts` makes its numbers.

import { NEAR_GLASS, SUNNY } from "../glass-light";
import { SILL_DEEP, SLAT_STEP } from "../glass-pieces";
import { BLIND, WINDOW } from "../options";
import { f } from "./words";

/**
 * The garden as a camera has it that is set for the room (`gardenLit` in `photo-garden.ts`): the ordinary look's is drawn for a screen, greener
 * than one photographed through a window. By day it is far too bright for that camera: it lets the colours go, and the light it is flooded with
 * lies over the dark places too (`w`).
 */
export const OUTDOORS = /* glsl */ `
vec3 outdoors(vec3 c, vec4 lit) {
  bool day = lit.w > 0.0;
  // Leaves and grass with the sun on them are yellower than a screen's green.
  if (day) c *= mix(vec3(1.0), vec3(1.1, 1.0, 0.72), clamp(3.0 * (c.g - max(c.r, c.b)) / max(c.g, 1e-4), 0.0, 1.0));
  return mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, day ? 0.62 : 0.7) * lit.rgb + lit.w;
}`;

/**
 * By day a camera set for the works shows all that is outside as one white. Who photographs rooms takes a second picture for the windows, a stop darker (`stop`), and lets what
 * is still too bright in it run out softly, the more the brighter it is: from `knee` on, which is counted as the finished picture has it. So one sees that a garden is there, pale
 * and in far too much light. The roof's sky is held back in the same way (`daySeen` in `sky.ts`).
 */
export const HELD = { stop: 0.5, knee: 2 };
export const HELD_BACK = /* glsl */ `
// shows: how bright light of one comes out in the picture. times: how many times as bright it was before it ran out: a lens still has that (film.ts).
vec3 heldBack(vec3 c, float shows, out float times) {
  float over = shows * c.g / ${f(HELD.knee)};
  times = pow(1.0 + over * over, 0.3);
  return c * ${f(HELD.stop)} / times;
}`;

export const WINDOWS = /* glsl */ `
#ifdef GARDEN
uniform vec4 uGlassAt[${SUNNY}], uGlassWay[${SUNNY}], uGlassBars[${SUNNY}], uGlassRow[${SUNNY}];  // the stretches the sun stands before (glass-light.ts)
bool slatted = false;                // the place the sun is looked for from lies on a slat of the blinds

// How much of the sun is kept back by what goes from a to b: softly at both ends, so that things side by side add up to all of it.
float kept(float v, float a, float b, float soft) { return smoothstep(-soft, soft, v - a) - smoothstep(-soft, soft, v - b); }

// How much of the sun a place gets through the windows, as far as their own measures tell. disc: half the sun as it is seen. Far from the glass its bars and slats are told by
// their measures, softer the further off they are. Close to it a ray tells. up: how far it has to look for all else that may stand in the way.
// The one stretch the light comes by is looked for first, and all that hangs on it is reckoned after that loop, and the ray is followed by whoever asks: with a ray inside of it Direct3D's
// compiler took a quarter of an hour over a room with a garden.
float windowSun(vec3 p, float disc, float wide, out float up) {
  int by = -1;
  float inside = 0.0, straight = 1.0;
  vec2 lean = vec2(0.0), q = vec2(0.0);
  for (int i = 0; i < ${SUNNY}; i++) {
    vec4 one = uGlassAt[i], w = uGlassWay[i];
    if (by >= 0 || one.w <= 0.0) break;
    vec2 from = p.xz - one.xy;
    inside = -dot(from, w.zw);
    straight = dot(uSunWay.xz, w.zw);
    // So far along the glass, and up, the light has come for each metre out.
    lean = vec2(dot(uSunWay.xz, w.xy), uSunWay.y) / straight;
    q = vec2(dot(from, w.xy), p.y) + lean * inside;
    if (inside >= 0.002 && q.x >= -0.02 && q.x <= one.z + 0.02 && q.y >= 0.0 && q.y <= one.w) by = i;
  }
  up = 0.0;
  if (by < 0) return 0.0;
  vec4 g = uGlassAt[by], bar = uGlassBars[by], row = uGlassRow[by];
  float far = inside / straight, reach = row.z > 0.5 ? ${f(NEAR_GLASS.hung)} : ${f(NEAR_GLASS.bare)};
  // On the move one ray a dot would only now and then meet a slat it sees from the edge, and leave specks at their feet: there the sum serves from the blinds on. A slat itself has its
  // ray on the move, too: the sum, which takes the slats for lines in the middle of the blinds, would lay the half of each that hangs into the room in its own shadow.
  bool near = inside < (row.z > 0.5 && uRest < 0.5 && !slatted ? ${f(BLIND.inside)} : reach);
  vec2 slant = sqrt(1.0 + lean * lean), soft = (disc * far + 0.5 * wide) * slant;
  // A bar is deep and the sun comes aslant: it hides more than its width.
  vec2 deep = ${f(WINDOW.deep / 2)} * lean.x * vec2(near ? 0.0 : -1.0, 1.0);
  float k = clamp(floor((q.x + 0.5 * (deep.x + deep.y)) / bar.x + 0.5), 0.0, floor(g.z / bar.x + 0.5)), half_ = k < 0.5 ? bar.z : k * bar.x > g.z - 0.01 ? bar.w : bar.y;
  float seen = kept(q.x, 0.0, g.z, soft.x);
  if (half_ > 0.0) seen *= 1.0 - kept(q.x - k * bar.x, -half_ - max(deep.x, deep.y), half_ - min(deep.x, deep.y), soft.x);
  seen *= kept(q.y, ${f(WINDOW.sill)} + (near ? 0.0 : ${f(SILL_DEEP / 2)}) * lean.y, g.w - ${f(WINDOW.head)} - ${f(WINDOW.deep / 2)} * lean.y, soft.y);
#ifdef BLINDS
  if (row.z > 0.5 && !near) {
    float s = q.x - lean.x * ${f(BLIND.inside)}, blur = (disc * (far - ${f(BLIND.inside)} / straight) + 0.5 * wide) * slant.x, middle = floor((s - row.x) / row.y + 0.5), shade = 0.0;
    for (int j = -1; j < 2; j++) {
      float one = middle + float(j);
      // Each hangs a little beside the angle they share.
      float turn = row.w + ${f(BLIND.twist)} * (dot(specks(vec2(one, float(by)), 3), vec2(1.0)) - 1.0) * (0.25 + 0.75 * cos(row.w) * cos(row.w));
      float hides = ${f(BLIND.wide / 2)} * abs(sin(turn) - cos(turn) * lean.x), at = row.x + one * row.y;
      if (one >= 0.0 && one <= row.z - 0.5) shade += kept(s, at - hides, at + hides, blur);
    }
    seen *= max(0.0, 1.0 - shade);
  }
#endif
  // To just short of the frame and the blinds, whose shadow is reckoned above; from close by, to the pane.
  up = near ? far - 0.004 : max(0.0, inside - reach) / straight;
  return seen;
}

${OUTDOORS}
uniform samplerCube uGarden;         // the garden, taken six ways from just outside the glass
uniform vec4 uGardenAt;              // where, and how fine it is: 1 for 512 dots a side
uniform vec4 uGardenLit;             // its light in this look's measure, as the glass lets it through, and the light that floods the camera; none while it is not here
// The garden along a ray that leaves the room at p. blur: how far the mirror spreads it, for each metre.
vec3 gardenAt(vec3 p, vec3 d, float blur) {
  vec3 there = p + d * (d.y < -0.0005 ? min(p.y / -d.y, 45.0) : 45.0);
  return outdoors(textureLod(uGarden, there - uGardenAt.xyz, log2(max(blur, 0.0031 / uGardenAt.w) * 326.0 * uGardenAt.w)).rgb, uGardenLit);
}
#else
float windowSun(vec3 p, float disc, float wide, out float up) { up = 0.0; return 0.0; }
#endif
`;

/** The cloth of a slat: how it hangs, the hem sewn across its foot, and its weave, which only whoever looks straight at it sees (`photo-shaders.ts`). */
export const CLOTH = /* glsl */ `
#ifdef BLINDS
void clothFace(inout Face s, vec3 n, vec2 at) {
  float slat = floor(at.x / ${f(SLAT_STEP)}), across_ = at.x - (slat + 0.5) * ${f(SLAT_STEP)};
  // Cloth hangs a little hollow across its width, and no two slats took the dye quite alike. The hem is two layers of it over the weight.
  s.n = normalize(s.n + normalize(cross(vec3(0.0, 1.0, 0.0), n)) * across_ * ${f((8 * BLIND.bow) / BLIND.wide ** 2)});
  s.tone *= (1.0 + 0.035 * (speck(vec3(slat, 7.0, 1.0)) - 0.5)) * (at.y < ${f(BLIND.hem)} ? 0.93 : 1.0);
}
void clothNear(inout Face s, vec3 n, vec2 at, float wide) {
  float slat = floor(at.x / ${f(SLAT_STEP)}), across_ = at.x - (slat + 0.5) * ${f(SLAT_STEP)}, seen = 1.0 - smoothstep(0.0006, 0.0022, wide);
  // Thicker threads run through it here and there, across it and down it; the fine ones are only seen close by.
  float slub = field(vec2(across_ * 60.0 + slat * 37.0, at.y * 420.0), 1.0) - 0.5, rib = field(vec2(across_ * 700.0, at.y * 22.0 + slat * 11.0), 4.0) - 0.5;
  s.tone *= 1.0 + (1.0 - smoothstep(0.002, 0.008, wide)) * (0.10 * slub + 0.07 * rib);
  if (seen > 0.0) {
    vec2 thread = vec2(across_, at.y) / vec2(0.00062, 0.00074), over = fract(thread) - 0.5;
    float up = mod(floor(thread.x) + floor(thread.y), 2.0) < 0.5 ? 1.0 : -1.0;
    s.tone *= 1.0 - seen * 0.22 * smoothstep(0.18, 0.5, max(abs(over.x), abs(over.y)));
    s.n = normalize(s.n + seen * 0.35 * (normalize(cross(vec3(0.0, 1.0, 0.0), n)) * over.x + vec3(0.0, over.y * up, 0.0)));
  }
  // The seam along the top of its hem.
  s.tone *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, max(0.0011, wide), abs(at.y - ${f(BLIND.hem)}))) * min(1.0, 0.0011 / max(wide, 0.0011));
}
#endif
`;
