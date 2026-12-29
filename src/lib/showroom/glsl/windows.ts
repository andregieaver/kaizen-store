// The garden's glass in the photoreal look (D1080): the sun that comes in through it, past its bars and its blinds, and the garden as
// what mirrors it shows it. Part of `photo-shaders.ts`; `glass-light.ts` makes its numbers.

import { NEAR_GLASS, SUNNY } from "../glass-light";
import { PROFILE, SLAT_STEP } from "../glass-pieces";
import { BLIND } from "../options";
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
 * By day a camera set for the works has all that is outside burnt out: a room gets a few hundredths of the light out there, so lawn and leaves are some three stops brighter than its walls, and the sky five
 * and more. The garden's own numbers are a screen's, and nearer to the room's: it is `stop` times as bright as they say, runs out softly from `knee` on, which is counted as the finished picture has it,
 * and of leaves, which are lighter than bark, no more than `leaves` of that is needed for white. What is left to see is what stands dark before them, and all under `dark` is told apart by half as much again as
 * it is: the trunks, their branches, and where the lawn ends. Held back until one could look at it, as who photographs houses does with a second picture, a drawn garden is known for one at once.
 * Nothing out there is as dark as it was drawn: `haze` lies over it, light of the sky, or the shade in a crown would be a lace of hard dark patches. And what is far too bright has little hue left, on the
 * film and in the lens (`fade`), or black posts would stand green before the lawn. Of the light it throws about in the lens (film.ts) so much is reckoned with, `lens`, and no more than `most`.
 */
export const BURNT = { stop: 8, leaves: 0.7, haze: 0.12, fade: 0.7, knee: 2, dark: 4, lens: 0.2, most: 14 };
export const BURNT_OUT = /* glsl */ `
// shows: how bright light of one comes out in the picture; leaf: how much of it is leaves. times: how many times as bright as it is shown the lens has it.
vec3 burntOut(vec3 c, float shows, float leaf, out float times) {
  c += ${f(BURNT.haze)} / shows;
  float b = max(shows * c.g, 1e-4), over = b / ${f(BURNT.knee)}, seen = ${f(BURNT.stop)} * mix(sqrt(min(b / ${f(BURNT.dark)}, 1.0)), ${f(BURNT.leaves)}, leaf) * pow(1.0 + over * over, -0.3);
  times = max(min(${f(BURNT.stop * BURNT.lens)} * b, ${f(BURNT.most)}) / (b * seen), 1.0);
  return mix(c, vec3(c.g), ${f(BURNT.fade)} * min(b, 1.0)) * seen;
}`;

/** The pane that can be opened: how broad the sash round it is, how far its face stands before the glass as a share of that, and how broad the gasket round a pane is. */
export const SASH = { wide: 0.062, deep: 0.8, gasket: 0.007 };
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
  // A post is deep and the sun comes aslant: it hides more than its width.
  vec2 deep = lean.x * vec2(near ? 0.0 : ${f(-PROFILE.post)}, ${f(PROFILE.cap)});
  float k = clamp(floor((q.x + 0.5 * (deep.x + deep.y)) / bar.x + 0.5), 0.0, floor(g.z / bar.x + 0.5)), half_ = k < 0.5 ? bar.z : k * bar.x > g.z - 0.01 ? bar.w : bar.y;
  float seen = kept(q.x, 0.0, g.z, soft.x);
  if (half_ > 0.0) seen *= 1.0 - kept(q.x - k * bar.x, -half_ - max(deep.x, deep.y), half_ - min(deep.x, deep.y), soft.x);
  seen *= kept(q.y, ${f(PROFILE.foot)} + (near ? 0.0 : ${f(PROFILE.post)}) * lean.y, g.w - ${f(PROFILE.over + PROFILE.foot)} - ${f(PROFILE.cap)} * lean.y, soft.y);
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
// Before a photographed garden flat, spotless frames gave the room away. So one pane of the window can be opened: a sash stands before the glass there, with a handle on one side and hinges on the
// other; and round every pane runs its gasket, a black line. They are drawn on the pane, where the look that comes to it goes by them: as pieces they would be another room, with a light of its own.
// q: from the middle of the pane; to: how far the look goes aside for each metre out into the room; free: half of what the frame leaves open; broad: how broad the sash is, none before a pane
// that does not open. How much of the dot they take, and how light they are.
vec2 sashAt(vec2 q, vec2 to, vec2 free, float broad, float wide) {
  vec2 on = q + ${f(SASH.deep)} * broad * to, far = free - abs(on), in_ = free - abs(q),
    metal = abs(on.x > 0.0 ? on - vec2(free.x - 0.031, 1.08 - free.y) : vec2(on.x + free.x, abs(on.y) - free.y + 0.3)) - vec2(0.012, 0.07);
  float face = min(far.x, far.y), glass_ = min(in_.x, in_.y);
  // Its face, with the gap to the frame round it; its side towards the glass, which turns away from the room; along the glass the gasket; and of bare metal the handle and the hinges.
  return vec2(clamp(0.5 - (min(glass_ - ${f(SASH.gasket)}, face) - broad) / wide, 0.0, 1.0),
    (face < broad ? smoothstep(0.0, 0.008 + wide, face) : glass_ < broad ? 0.5 : 0.1) + 50.0 * broad * step(max(metal.x, metal.y), 0.0));
}
uniform vec4 uGardenAt;              // where, and how fine it is: 1 for 512 dots a side
uniform vec4 uGardenLit;             // its light in this look's measure, as the glass lets it through, and the light that floods the camera; none while it is not here
uniform vec3 uGardenBy;              // how far from there it still counts where a ray goes out, along each axis: beyond that a photographed one has a side taken nearer by (photo-garden.ts)
// The garden along a ray that leaves the room at p. blur: how far the mirror spreads it, for each metre.
vec3 gardenAt(vec3 p, vec3 d, float blur) {
  vec3 by = p - uGardenAt.xyz, to = by * step(abs(by), uGardenBy) + d * (d.y < -0.0005 ? min(p.y / -d.y, 45.0) : 45.0);
  return outdoors(textureLod(uGarden, to, log2(max(326.0 * uGardenAt.w * blur, 1.0106))).rgb, uGardenLit);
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

/** A window's frame close by (`PROFILE` in `glass-pieces.ts`): put together with screws, closed to the floor with a seal, and not dusted for a while. */
export const FRAME = /* glsl */ `
#ifdef GARDEN
// at: how high a place is, or on what lies level how far out from the pane. in_: how far in from the two nearest edges of its piece it lies, and long_ is how long that is.
void frameNear(inout Face s, vec3 p, vec3 n, float at, vec2 in_, float long_, float wide) {
  // The powder ran together in the oven, not quite evenly, and is duller where hands and cloths go: by very little, or the sun on it stands there in stars.
  vec4 coat = texture(uPlaster, vec2(p.x + p.z, p.y + 0.4 * (p.x - p.z)) / 0.9) - 0.5;
  s.tone *= 1.0 + 0.3 * coat.b;
  s.rough += 0.06 * coat.a;
  // Dust lies on what faces up, most of it under the bead, where no cloth gets into the corner. And along the floor runs a seal, drawn with a finger: what a mop leaves sticks to it.
  float dust = n.y > 0.5 ? 0.12 + 0.3 * exp(-abs(at + ${f(PROFILE.bead)}) / 0.006) + 0.2 * coat.r : 0.5 * line(p.y, 0.003 + 0.012 * abs(coat.r), wide);
  s.tone = mix(s.tone, vec3(0.21, 0.20, 0.18), dust);
  s.rough += dust;
  // A rail ends against its post with a hairline, and a screw holds it there.
  if (long_ < 0.3) return;
  float blur = max(0.0003, 0.6 * wide), r = abs(n.y) > 0.5 ? 9.0 : length(in_ - vec2(0.055, ${f(PROFILE.foot / 2)})), head = (1.0 - edge(r - 0.0038, blur)) * min(1.0, 5e-5 / (wide * wide));
  s.tone = mix(s.tone, vec3(0.09), head) * (0.2 + 0.8 * edge(min(in_.x - 0.0007, min(abs(r - 0.0042) - 0.0004, r - 0.0016)), blur));
  s.f0 += 0.1 * head;
}
#endif
`;
