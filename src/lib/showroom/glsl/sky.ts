// The sky (D1080), twice. `SKY`: as the room's floors and mirrors have it, smooth and still, for what a ray meets of it is one of many that
// add up. `SKY_LIVE`: as it is seen through the glass of the roof, drawn anew as it moves (`photo-sky.ts`), and the glass itself.

import { f } from "./words";

/** How far from straight up the picture of the sky goes, and how many dots it has each way. It lies in a corner of the picture that also has the sun's patch (`patch.ts`). */
const SKY_WIDE = (75 * Math.PI) / 180;
export const SKY_SIDE = 64;
/** That picture's dots, across and up. */
export const SHARED = [96, 256] as const;

/** How the panes of the roof lean, for what they mirror at night. */
export const ASKEW = /* glsl */ `
// The panes slope from the bar down the middle to both sides, or no rain would leave them, and none of them lies quite as the next one does: so the room they mirror breaks at every bar.
// And the air shut in between two bends both, the one in and the other out: what they mirror bows towards their edges.
vec3 askew(vec3 p, vec3 n, bool outer) {
  int i = abs(p.z - uRoof[1].y) < uRoof[1].w ? 1 : 0;
  vec2 size = vec2(2.0 * uRoof[i].z / uGlazed.z, uPanes[i]), q = (p.xz - uRoof[i].xy + uRoof[i].zw) / size, many = floor(q);
  q = 2.0 * (q - many) - 1.0;
  q = (outer ? 0.008 : -0.006) * q * (1.0 - q * q) / size + 0.022 * specks(many, 20 + i) - vec2(many.x > 0.5 ? 0.041 : -0.019, outer ? 0.008 : 0.011);
  return normalize(n + vec3(q.x, 0.0, q.y));
}
`;

/** By day the sun gives far more than this; less means that the sky is one even white (`photoLook`). */
const NO_SUN = "0.001";

const LATE = /* glsl */ `
vec3 whiteSky(vec3 d) { return uSkyLit * (0.88 + 0.16 * max(d.y, 0.0)); }
// After sunset: deepest straight up, twice as light at the slant a visitor sees most of it, violet lower down all round, and what is left of the day where the sun went. toGlow: how near to that a look goes, from 0 to 1. The sun
// went on to the left since the day's pictures, so a room seen from its near end has the roof's one side darker than the other.
float toGlow(vec3 d) { float to = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), vec2(-0.94, -0.34)); return to * to; }
vec3 lateSky(vec3 d) {
  float low = 1.0 - d.y, to = toGlow(d);
  return uSkyLit * (0.55 + 2.0 * low * low + 0.6 * low) * (0.3 + 0.7 * to) + uAfter * (0.02 + 1.7 * low * low) * (0.08 + 0.92 * to);
}
`;

export const SKY = /* glsl */ `${LATE}
// The sky's light by the way it comes from, without its clouds' edges: by day a disc round the point straight up, in stops.
vec3 skyAt(vec3 d) {
  if (uSunLit.g <= 0.0) return lateSky(d);
  if (uSunLit.g < ${NO_SUN}) return whiteSky(d);
  vec2 at = normalize(d.xz + 1e-5) * min(acos(clamp(d.y, 0.0, 1.0)) * ${f((SKY_SIDE / 2 - 0.5) / SKY_WIDE)}, ${f(SKY_SIDE / 2 - 0.5)});
  return exp2(textureLod(uSkyLow, (at + vec2(${f(SKY_SIDE / 2)}, ${f(SHARED[1] - SKY_SIDE / 2)})) / vec2(${f(SHARED[0])}, ${f(SHARED[1])}), 0.0).rgb) * uSkyLit;
}
`;

/** How far a tile of cloud goes before it comes again, for each metre the clouds are high, and how round they lie over the eye: nearer the horizon they are met less far off than on a flat layer. */
export const CLOUD_TILE = 2.6;
const ROUND = 0.35;
/** The high layer's tile is so much larger than the low one's. */
export const HIGH_TILE = 1.3;

/** Each of their pictures has so many dots of what comes after its edge round it, which kept the packing from leaving a line where it meets itself. */
export const CLOUD_RIM = 16;

/** The clouds as they are fetched, three grey pictures under one another, put into one: how deep in a heaped cloud a dot lies, that cloud's light in stops, and how much high cloud there is. */
export const CLOUDS_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uFrom;
float third(int k) { vec2 size = vec2(textureSize(uFrom, 0)); return textureLod(uFrom, (vUv * (size.x - ${2 * CLOUD_RIM}.0) + ${CLOUD_RIM}.0 + vec2(0.0, size.x * float(k))) / size, 0.0).r; }
void main() { outColor = vec4(third(0), third(1), third(2), 1.0); }`;

const CLOUDY = /* glsl */ `
// The open sky, as the CIE has a clear one: darkest a quarter of a turn from the sun, and paler as it is brighter.
vec3 openSky(float up, float toSun) {
  float off = acos(clamp(toSun, -1.0, 1.0));
  float y = 0.37 * (1.0 - exp(-0.32 / max(up, 0.06))) * (1.0 + 7.0 * (exp(-3.0 * off) - 0.009) + 0.45 * toSun * toSun);
  return y * mix(vec3(0.60, 0.99, 2.1), vec3(0.93, 1.0, 1.16), clamp(0.4 * uHaze + 0.86 * smoothstep(0.12, 0.62, y), 0.0, 1.0));
}
// The clouds, wherever the light on them comes from. How much high cloud there is: here in combed ice, there in small flocks, and in places none.
float highAt(vec2 at) {
  return cloudsAt(at / ${f(CLOUD_TILE * HIGH_TILE)} - uDrift.zw, 0.0).b * smoothstep(0.2, 0.75, noise(vec3((at - uDrift.zw * ${f(CLOUD_TILE * HIGH_TILE)}) * 0.75, uAge * 0.3)));
}
// And the heaps: the same tile twice, a third of it apart. Where the wave is high the one stands, where it is low the other. What they lie in turns slowly.
// Told of both: how much of the look each takes, its own light in stops, and how deep inside it that is. clearing: how far something wears them away here. soft: how blurred they are, in halvings.
void heapsAt(vec2 at, float clearing, float soft, out vec2 much, out vec2 light, out vec2 deep) {
  vec2 own = at - uDrift.xy * ${f(CLOUD_TILE)};
  own += 0.07 * (vec2(noise(vec3(own * 2.1, uAge * 0.8)), noise(vec3(own * 2.1 + 31.0, uAge * 0.8))) - 0.5);
  vec2 q = own / ${f(CLOUD_TILE)};
  float wave = 0.7 * noise(vec3(own * 1.2, uAge)) + 0.3 * noise(vec3(own * 2.9 + 7.0, uAge * 1.7));
  float rags = cloudsAt(q * 2.3 + vec2(0.13, 0.4) * uAge * 0.06, 1.4 * soft).b + 0.6 * cloudsAt(q.yx * 5.3 - vec2(0.3, 0.1) * uAge * 0.09, 1.7 * soft).b - 0.53;
  vec2 wear = vec2(smoothstep(0.54, 0.28, wave), smoothstep(0.46, 0.72, wave)) + clearing;
  vec2 one = cloudsAt(q, soft).rg, two = cloudsAt(q.yx * vec2(-1.0, 1.0) + vec2(0.37, 0.61), soft).rg;
  deep = vec2(one.r, two.r);
  deep += (0.06 + 0.75 * wear) * rags * smoothstep(0.02, 0.3, deep);
  much = clamp((deep - 0.03 - 1.05 * wear) / (0.70 + 0.3 * wear), 0.0, 1.0);
  light = (vec2(one.g, two.g) - 0.5) * 3.2;
}
// How much of the light the roof's two panes give back, by how straight they are looked through: each of their four faces a little, and aslant far more than any one face would.
float givesBack(float c) { float a = 1.0 - clamp(c, 0.0, 1.0); return 0.15 + 0.85 * a * a * a; }

// The sky with its clouds. After sunset they are the same ones in another light, and drawn out into soft banks as the air lies still. What is high still has the sun then, from
// under the horizon: it is paler than the sky, and a little warm. The heaps are below that already, grey against the blue, and paler only where they are thin or turned to where the sun went.
vec3 cloudySky(vec3 d) {
  if (uSunLit.g > 0.0 && uSunLit.g < ${NO_SUN}) return whiteSky(d) * (1.0 - givesBack(d.y)) / 0.85;
  bool late = uSunLit.g <= 0.0;
  // Read as soft at dusk whatever the picture's size is: in the last light nobody sees where a cloud ends.
  float soft = late ? log2(float(textureSize(uClouds, 0).x)) - 6.4 : 0.0;
  float up = max(d.y, 0.0), toSun = dot(d, uSunWay), near = exp(-7.0 * (1.0 - toSun)), to = 0.35 + 0.65 * toGlow(d);
  vec2 at = d.xz * ${f(1 + ROUND)} / (up + ${f(ROUND)}), much, light, deep;
  vec3 c;
  if (late) {
    // No dusk is of one blue: a broad veil lies over it, the high clouds once more, too blurred to be known.
    c = lateSky(d) * (0.86 + 0.4 * smoothstep(0.1, 0.6, textureLod(uClouds, at * 0.13 - 0.5 * uDrift.zw, 5.5).b));
  } else {
    // What veils the sun is thickest before it, lights up round it, and goes on thinly over all of the sky.
    c = mix(openSky(up, toSun), vec3(0.97, 0.99, 1.04) * (0.40 + 0.8 * near), max(0.62 * max(highAt(at), min((3.0 * uHazy - 0.36) * near, 1.4)), 0.9 * uHazy - 0.11));
  }
  heapsAt(at, late ? 0.0 : 0.6 * smoothstep(0.92, 0.995, toSun), soft, much, light, deep);
  // How much was measured by its colour. By day a cloud is twice as bright as the blue behind it, so where it looks half white it hides no more than a third.
  if (!late) much /= 2.0 - much;
  for (int k = 0; k < 2; k++) {
    float a = much[k], l = light[k], h = deep[k];
    if (late) {
      vec3 cloud = to * (dot(uSkyLit, vec3(0.3333)) * vec3(0.86, 0.96, 1.18) * (0.7 + 0.55 * exp2(1.4 * l)) + uAfter * (0.05 + 0.22 * exp2(2.0 * l) * (1.0 - 0.8 * smoothstep(0.35, 0.95, h))));
      c = mix(c, cloud, 0.6 * a);
      continue;
    }
    // Its thin edge lets the sun through, most where the sun stands behind it; its heart is grey underneath.
    float stops = (2.4 - 1.6 * uHazy) * l - 0.7 * smoothstep(0.6, 1.0, h) + near * (0.7 + 0.9 * (1.0 - a)) + 0.25 * (1.0 - a);
    vec3 cloud = mix(vec3(0.92, 0.95, 1.07), vec3(1.02, 1.0, 0.97), smoothstep(-0.8, 0.5, stops)) * (0.40 * exp2(stops) + 0.13);
    // Against the light a thin edge is brighter than the sky beside it, never a dark line.
    c = mix(c, max(cloud, c * (0.7 + 0.5 * near) * (1.0 - a * a)), a);
  }
  if (late) return c * (1.0 - givesBack(d.y)) / 0.85;
  // The sun itself, and the haze it lights.
  float bare = (1.0 - much.x) * (1.0 - much.y);
  c += vec3(1.0, 0.96, 0.88) * (2.0 * exp((toSun - 1.0) * 260.0 / (0.28 + 6.0 * uHazy)) + 110.0 * smoothstep(0.999985, 0.99999, toSun)) * (0.15 + 0.85 * bare);
  return c * uSkyLit;
}
// And by day as a photograph of the room has it, through the glass. c: the sky there.
// Two panes, four faces: a look that slants meets more of the room in them and less of the sky. What it meets is the well, bright with day; a steep one meets the floor.
// A camera open for the room would show all of it as one white. Who photographs rooms lays a second picture into the roof, taken darker: the brighter the sky, the more it is held back. held: to how
// much of what it was.
vec3 daySeen(vec3 c, vec3 d, out float held) {
  float low = max(1.0 - d.y, 0.0), past = pow(1.0 - 0.96 * pow(low, 5.0), 4.0);
  c = c * uBare * past + (0.3 + 1.2 * low) * (1.0 - past) * uUsual;
  held = pow(1.0 + uShows * uShows * c.g * c.g / 0.64, -0.3);
  return c * held * 1.23;
}
`;

/** The live sky's own numbers and clouds, for a shader that has all else of it: a mirror shows the sky as the roof's glass does (`mirror.ts`). */
export const SKY_IN_MIRROR = /* glsl */ `
uniform sampler2D uClouds;
uniform float uAge, uBare, uShows;
uniform vec4 uDrift;
// How wide a dot is on the clouds is not known in the middle of a ray's way: they are read at one fineness.
vec4 cloudsAt(vec2 at, float soft) { return textureLod(uClouds, at, 0.7 + soft); }
${CLOUDY}`;

/** Numbers by chance, the same ones each time, and soft hills made of them. */
export const CHANCE = /* glsl */ `
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float speck(vec3 p) { uvec3 q = uvec3(ivec3(floor(p)) + 20000); return float(pcg(q.x + pcg(q.y + pcg(q.z)))) / 4294967296.0; }
float noise(vec3 p) {
  vec3 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(speck(i), speck(i + vec3(1, 0, 0)), f.x), mix(speck(i + vec3(0, 1, 0)), speck(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(speck(i + vec3(0, 0, 1)), speck(i + vec3(1, 0, 1)), f.x), mix(speck(i + vec3(0, 1, 1)), speck(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

/**
 * The live sky. Two layers of photographed cloud drift over one another, each at its own pace: high ice and small flocks, slow, and under them
 * heaped clouds. A heap never just goes by: a slow, broad wave wears it away from its edges here, while another stands up beside it, and its
 * edge is always changing a little.
 */
export const SKY_LIVE = /* glsl */ `
uniform sampler2D uClouds;
uniform vec3 uSkyLit, uAfter, uSunLit, uSunWay;
uniform float uHaze, uHazy, uAge;  // uHazy: how much of the sun a thin cloud keeps back (patch.ts); uAge: the clouds' clock, in lives of a cloud
uniform vec4 uDrift;               // how far the low layer has gone, and the high one, in tiles
${CHANCE}vec4 cloudsAt(vec2 at, float soft) { return soft > 0.0 ? textureLod(uClouds, at, soft) : texture(uClouds, at); }
${LATE}${CLOUDY}
`;

/** The roof's panes, as far as the sky behind them goes. aside: where on the opening, in metres from its middle. sized: half its size, how long a pane is, and which opening it is. */
export const PANE_VERTEX = /* glsl */ `
in vec3 position;
in vec2 aside;
in vec4 sized;
uniform mat4 projectionMatrix, viewMatrix;
out vec3 vPlace;
out vec2 vAside;
flat out vec4 vHalf;
void main() { vPlace = position; vAside = aside; vHalf = sized; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

/** What lies on the glass. vHalf: half the opening's size, how long a pane is, and which opening it is. */
export const ON_GLASS = /* glsl */ `
uniform vec2 uOwn;  // two whole numbers of this showroom's own (photo-look.ts)
float lot;          // and one of this opening's: what lies on one roof lies on no other
void lots() { lot = uOwn.x + 256.0 * uOwn.y + 131.0 * vHalf.w; }
// How far a place on the opening is from the middle of the bars beside it: along the ridge or the edge, and across. A pane is so large: with no bar down the middle it goes from edge to edge.
vec2 paned() { return vec2(2.0 * vHalf.x / uGlazed.z, vHalf.z); }
vec2 toBars(vec2 at) { return 0.5 * paned() - abs(mod(at + vHalf.xy, paned()) - 0.5 * paned()); }
// And how far from the frame at its lower end. Two panes side by side slope both ways from the bar between them, and one from side to side slopes to the left.
float toLow(float x) { return max(vHalf.x - (uGlazed.z > 1.5 ? abs(x) : -x) - uGlazed.y, 0.0); }
// The few leaves that lie on it, where the wind left them and the wet holds them: a large one in the corner of a pane, a small one not far off along the same edge, and one by itself against
// another pane's. One far out on the glass was taken for a thing that somebody had laid there. xy: where; z: half as long; w: how it is turned.
vec4 leafLies(int k) {
  vec4 any = vec4(speck(vec3(k, lot, 40.0)), speck(vec3(k, lot, 41.0)), speck(vec3(k, lot, 42.0)), speck(vec3(k, lot, 43.0))), its = k == 1 ? vec4(speck(vec3(0.0, lot, 40.0)), speck(vec3(0.0, lot, 41.0)), any.zw) : any;
  float long_ = k == 0 ? 0.044 + 0.014 * any.z : k == 1 ? 0.016 + 0.008 * any.z : 0.027 + 0.010 * any.z;
  // Seen from under it a pane's near end is behind its bar: most lie at the far one, as a visitor comes in.
  float pane = floor(0.8 * its.y * 2.0 * vHalf.y / vHalf.z), along = pane == 0.0 ? uGlazed.y : uGlazed.x;
  along += k == 0 ? 1.05 * long_ : k == 1 ? 0.17 + 0.12 * any.w : (0.25 + 0.5 * any.w) * vHalf.z;
  return vec4((its.x < 0.5 || uGlazed.z < 1.5 ? -1.0 : 1.0) * (vHalf.x - uGlazed.y - (0.9 + 0.3 * any.w) * long_), pane * vHalf.z - vHalf.y + along, long_, 6.283 * any.w);
}
// What weather leaves on a roof, as the share of the light it keeps back: x, a film over all of it, on each pane its own, with the tracks and the rings of dried drops, and y,
// what gathers where water stands. It runs to both sides, from the bar down the middle, and at each pane's lower edge it dries: there lie silt and a little moss, most in the corners.
// wide: how much of the glass a dot covers. What is finer than that is left out: a dot looks at one place of it, and would tell a drop here and none there.
float tracks = 1.0;
vec2 dirtAt(vec2 at, float wide) {
  vec2 bars = toBars(at);
  float low = toLow(at.x), side = max(bars.y - uGlazed.x, 0.0), top = max(bars.x - uGlazed.x, 0.0);
  float blot = noise(vec3(at * 11.0, lot + 3.0)), fine = mix(0.5, 0.6 * noise(vec3(at * 47.0, lot + 5.0)) + 0.4 * noise(vec3(at * 130.0, lot + 6.0)), smoothstep(0.016, 0.004, wide));
  // How far up from the edge it stood, and the line it left there; along the other bars there is only a little, that the wind brought.
  float ended = (0.008 + 0.055 * noise(vec3(at.y * 5.0, at.x * 2.0, lot + 7.0))) * (1.0 + 1.6 * exp(-side / 0.05)), line = max(0.003, wide), rise = (low - ended) / line;
  float silt = (0.1 + 0.95 * blot) * (0.45 + 1.1 * fine) * smoothstep(ended + wide, 0.0, low + 0.025 * (fine - 0.5)) + 0.22 * exp(-rise * rise) * blot * 0.003 / line;
  silt = max(silt, 0.8 * blot * (0.3 + 1.2 * fine) * exp(-min(side, top) / 0.006));
  // Behind a leaf the water stood longest: dry silt lies round each.
  for (int k = 0; k < 3; k++) { vec4 one = leafLies(k); silt += 0.4 * (0.2 + 0.9 * blot) * (0.3 + 1.2 * fine) * exp(-dot(at - one.xy, at - one.xy) / (2.6 * one.z * one.z + 0.0005)); }
  vec2 pane = floor((at + vHalf.xy) / paned());
  float film = (0.03 + 0.07 * speck(vec3(pane, lot + 17.0))) * (0.4 + 1.2 * noise(vec3(at * 2.1, lot + 8.0)));
  film += 0.075 * tracks * smoothstep(0.5, 0.95, noise(vec3(at.y * 27.0, at.x * 1.9, lot + 9.0))) * (0.25 + 0.75 * exp(-low / 0.5));
  if (wide < 0.012) for (int k = 0; k < 2; k++) {
    vec2 cell = at * (k == 0 ? 26.0 : 61.0) + float(k) * 7.3 + uOwn, i = floor(cell), o = fract(cell) - 0.5;
    float any = speck(vec3(i, 11.0 + float(k * 10))), round_ = 0.05 + 0.14 * speck(vec3(i, 12.0 + float(k * 10)));
    float r = length(o - (vec2(speck(vec3(i, 13.0)), speck(vec3(i, 14.0))) - 0.5) * 0.6) / round_;
    // More of them here than there, as the last shower left them.
    film += any > 0.78 + 0.22 * noise(vec3(at * 2.3, lot + 15.0)) ? 0.15 * smoothstep(0.012, 0.004, wide) * smoothstep(1.15, 0.9, r) * (0.3 + 0.7 * smoothstep(0.4, 0.95, r)) : 0.0;
  }
  // However much lies there, some light comes through and round it.
  return clamp(vec2(film, 0.8 - 0.8 * exp(-1.3 * silt)), 0.0, 0.92);
}
// How much of a leaf covers a place, thickest along its rib.
float leafAt(vec2 at, float wide) {
  float sum = 0.0;
  for (int k = 0; k < 3; k++) {
    vec4 one = leafLies(k);
    float broad = 0.30 + 0.24 * speck(vec3(k, lot, 44.0));
    vec2 q = (at - one.xy) / one.z;
    q = vec2(cos(one.w) * q.x + sin(one.w) * q.y, cos(one.w) * q.y - sin(one.w) * q.x);
    q.y += 0.16 * q.x * q.x - 0.08;
    float body = abs(q.x) > 1.0 ? -1.0 : broad * (1.0 - q.x * q.x) * (1.0 - 0.4 * q.x) - abs(q.y), stalk = 0.045 - abs(q.y) - 2.0 * max(abs(q.x + 0.8) - 0.8, 0.0), soft = max(0.7 * wide / one.z, 0.05);
    // From afar its stalk would be a row of dots.
    stalk += 0.05 - soft;
    sum = max(sum, smoothstep(-soft, soft, max(body, stalk)) * (0.78 + 0.22 * smoothstep(0.09, 0.03, abs(q.y))));
  }
  return sum;
}
`;

export const PANE_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
in vec3 vPlace;
in vec2 vAside;
flat in vec4 vHalf;
out vec4 outColor;
uniform vec3 uEye;
uniform float uBare, uUsual, uHeld, uShows;  // uBare: how many times brighter the sky itself is than what mirrors it shows; uHeld: less the darker the walls are (cameraFor); uShows: how bright light of one comes out
uniform vec3 uGlazed;                        // half as wide as the rubber under a bar, how far in the frame's reaches, and how many panes lie side by side
${SKY_LIVE}
${ON_GLASS}void main() {
  lots();
  vec3 d = normalize(vPlace - uEye);
  bool day = uSunLit.g > 0.0;
  float held = 1.0;
  vec3 c = cloudySky(d);
  // No opening is of one white: towards the sun the clouds are thinner and the dust on the glass lights up, and away from it there still is a little sky to be seen.
  // And no pane lets through quite what the next one does: one was cleaned last week, and one is newer than the others.
  if (day) c = daySeen(c, d, held) * exp2(1.3 * dot(vAside / vHalf.xy, normalize(uSunWay.xz))) * mix(vec3(1.0), vec3(0.80, 0.83, 0.855), speck(vec3(floor((vAside + vHalf.xy) / paned()), lot + 23.0)));
  // Nor is any at dusk of one blue: the last light lies on one side of it, and the other is nearly night already.
  else c *= exp2(0.9 * dot(vAside / vHalf.xy, vec2(-0.94, -0.34)) - 0.6);
  float room = uUsual * uHeld * uHeld;  // the light of the room that comes up here
  float wide = max(fwidth(vAside.x) + fwidth(vAside.y), 0.0005), leaf = leafAt(vAside, 0.5 * wide);
  // Lit from below they would be stripes across a dark sky.
  if (!day) tracks = 0.12;
  vec2 dirt = dirtAt(vAside, 0.5 * wide);
  // Against the light dust is a grey veil, silt brown, and a leaf lets a little through. By lamplight they are paler than what is behind them, for they have the light of the room.
  // It is laid on in pressed light, as a film takes it: reckoned in plain light a sky many times as bright as paper would shine through all of it.
  c /= room + max(c.r, max(c.g, c.b));
  c *= (1.0 - 0.8 * dirt.x) * (1.0 - dirt.y * vec3(0.94, 0.97, 1.0));
  c = mix(c, dot(c, vec3(0.3333)) * vec3(0.17, 0.10, 0.035), leaf);
  c *= room / (1.0 - max(c.r, max(c.g, c.b)));
  c += room * (0.09 * dirt.x * vec3(1.0, 0.97, 0.92) + 0.07 * dirt.y * vec3(1.0, 0.9, 0.72) + 0.05 * leaf * vec3(1.0, 0.62, 0.3));
  // The two panes are held apart by a strip of dull metal along their edges: a look that slants meets it above the rubber, and just inside it the green of the glass.
  vec2 there = toBars(vAside + d.xz / max(d.y, 0.15) * 0.018);
  float in_ = min(there.x, there.y) - uGlazed.x - 0.004;
  c *= mix(vec3(0.80, 0.95, 0.90), vec3(1.0), smoothstep(0.0, 0.010, in_));
  c = mix((day ? vec3(0.05, 0.05, 0.052) : vec3(0.020, 0.017, 0.013)) * room, c, smoothstep(-0.7 * wide, 0.7 * wide, in_));
  // The fourth number is for the lens alone: how many times as bright as it is shown the sky is (film.ts).
  outColor = vec4(c, 1.0 / held);
}`;
