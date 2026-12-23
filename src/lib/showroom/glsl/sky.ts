// The sky (D1080), twice. `SKY`: as the room's floors and mirrors have it, smooth and still, for what a ray meets of it is one of many that
// add up. `SKY_LIVE`: as it is seen through the glass of the roof, drawn anew as it moves (`photo-sky.ts`), and the glass itself.

import { GLAZING } from "../options";
import { f } from "./words";

/** How far from straight up the picture of the sky goes. */
const SKY_WIDE = (75 * Math.PI) / 180;

/** How the panes of the roof lean, for what they mirror at night. */
export const ASKEW = /* glsl */ `
// No pane lies quite level, and the air shut in between two bends both, the one in and the other out: what they mirror bows towards their edges.
vec3 askew(vec3 p, vec3 n, bool outer) {
  int i = all(lessThan(abs(p.xz - uRoof[1].xy), uRoof[1].zw)) ? 1 : 0;
  vec2 at = p.xz - uRoof[i].xy, half_ = vec2(0.5 * uRoof[i].z, 0.5 * (i == 0 ? uPanes.x : uPanes.y)), many = floor((at + uRoof[i].zw) / (2.0 * half_));
  vec2 q = (at + uRoof[i].zw) / half_ - 2.0 * many - 1.0;
  float any = float(i * 2) + (outer ? 1.0 : 0.0);
  vec2 lean = 0.006 * (vec2(speck(vec3(many, 20.0 + any)), speck(vec3(many, 30.0 + any))) - 0.5);
  lean += (outer ? 0.0045 : -0.003) * q * (1.0 - q * q) / max(half_, 0.2) * 0.6;
  return normalize(n + vec3(lean.x, 0.0, lean.y));
}
`;

const LATE = /* glsl */ `
// After sunset: deepest straight up, a little lighter lower down all round, and what is left of the day where the sun went.
vec3 lateSky(vec3 d) {
  float low = 1.0 - clamp(d.y, 0.0, 1.0), to = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(uSunWay.xz));
  return uSkyLit * (1.0 + 1.1 * low) + uAfter * (0.12 + low) * (0.2 + 0.8 * to * to);
}
`;

export const SKY = /* glsl */ `${LATE}
// The sky's light by the way it comes from, without its clouds' edges: by day a disc round the point straight up, in stops.
vec3 skyAt(vec3 d) {
  if (uSunLit.g <= 0.0) return lateSky(d);
  vec2 at = 0.5 + 0.5 * d.xz / max(length(d.xz), 1e-5) * min(acos(clamp(d.y, 0.0, 1.0)) / ${f(SKY_WIDE)}, 1.0);
  vec3 t = exp2(textureLod(uSkyLow, at, 0.0).rgb);
  return mix(t, vec3(0.98, 1.0, 1.02) * dot(t, vec3(0.2126, 0.7152, 0.0722)), uHaze) * uSkyLit;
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

const DAY = /* glsl */ `
// The open sky, as the CIE has a clear one: darkest a quarter of a turn from the sun, and paler as it is brighter.
vec3 openSky(float up, float toSun) {
  float off = acos(clamp(toSun, -1.0, 1.0));
  float y = 0.37 * (1.0 - exp(-0.32 / max(up, 0.06))) * (1.0 + 7.0 * (exp(-3.0 * off) - 0.009) + 0.45 * toSun * toSun);
  return y * mix(vec3(0.60, 0.99, 2.1), vec3(0.93, 1.0, 1.16), clamp(0.4 * uHaze + 0.86 * smoothstep(0.12, 0.62, y), 0.0, 1.0));
}
vec3 daySky(vec3 d) {
  float up = max(d.y, 0.0), toSun = dot(d, uSunWay), near = exp(-7.0 * (1.0 - toSun));
  vec2 at = d.xz * ${f(1 + ROUND)} / (up + ${f(ROUND)});
  vec3 c = openSky(up, toSun);

  // The high layer: here in combed ice, there in small flocks, and in places none.
  float veil = texture(uClouds, at / ${f(CLOUD_TILE * HIGH_TILE)} - uDrift.zw).b;
  veil *= smoothstep(0.2, 0.75, noise(vec3((at - uDrift.zw * ${f(CLOUD_TILE * HIGH_TILE)}) * 0.75, uAge * 0.3)));
  c = mix(c, vec3(0.97, 0.99, 1.04) * (0.40 + 0.8 * near), 0.62 * veil);

  // The heaps: the same tile twice, a third of it apart. Where the wave is high the one stands, where it is low the other. What they lie in turns slowly.
  vec2 own = at - uDrift.xy * ${f(CLOUD_TILE)};
  own += 0.07 * (vec2(noise(vec3(own * 2.1, uAge * 0.8)), noise(vec3(own * 2.1 + 31.0, uAge * 0.8))) - 0.5);
  vec2 q = own / ${f(CLOUD_TILE)};
  float wave = 0.7 * noise(vec3(own * 1.2, uAge)) + 0.3 * noise(vec3(own * 2.9 + 7.0, uAge * 1.7));
  float rags = texture(uClouds, q * 2.3 + vec2(0.13, 0.4) * uAge * 0.06).b + 0.6 * texture(uClouds, q.yx * 5.3 - vec2(0.3, 0.1) * uAge * 0.09).b - 0.53;
  float clearing = 0.6 * smoothstep(0.92, 0.995, toSun);
  vec2 wear = vec2(smoothstep(0.54, 0.28, wave), smoothstep(0.46, 0.72, wave)) + clearing;
  vec2 one = texture(uClouds, q).rg, two = texture(uClouds, q.yx * vec2(-1.0, 1.0) + vec2(0.37, 0.61)).rg;
  vec2 deep = vec2(one.r, two.r);
  deep += (0.06 + 0.75 * wear) * rags * smoothstep(0.02, 0.3, deep);
  vec2 much = clamp((deep - 0.03 - 1.05 * wear) / (0.70 + 0.3 * wear), 0.0, 1.0);
  much *= 2.0 - much;
  vec2 light = (vec2(one.g, two.g) - 0.5) * 3.2;
  for (int k = 0; k < 2; k++) {
    float a = k == 0 ? much.x : much.y, l = k == 0 ? light.x : light.y, h = k == 0 ? deep.x : deep.y;
    if (a < 0.003) continue;
    // Its thin edge lets the sun through, most where the sun stands behind it; its heart is grey underneath.
    float stops = 2.1 * l - 0.7 * smoothstep(0.6, 1.0, h) + near * (0.7 + 0.9 * (1.0 - a)) + 0.25 * (1.0 - a);
    vec3 cloud = mix(vec3(0.92, 0.95, 1.07), vec3(1.02, 1.0, 0.97), smoothstep(-0.8, 0.5, stops)) * (0.40 * exp2(stops) + 0.13);
    // Against the light a thin edge is brighter than the sky beside it, never a dark line.
    c = mix(c, max(cloud, c * (0.7 + 0.5 * near) * (1.0 - a * a)), a);
  }
  // The sun itself, and the haze it lights.
  float bare = (1.0 - much.x) * (1.0 - much.y);
  c += vec3(1.0, 0.96, 0.88) * (2.0 * exp(-(1.0 - toSun) * 260.0) + 1500.0 * smoothstep(0.999985, 0.99999, toSun)) * (0.15 + 0.85 * bare);
  return c * uSkyLit;
}
`;

const EVE = /* glsl */ `
// After sunset the clouds lie as broad soft bands: they take from the blue, and give back a little of the glow that lights them from below.
vec3 eveSky(vec3 d) {
  vec2 at = d.xz * ${f(1 + ROUND)} / (max(d.y, 0.0) + ${f(ROUND)});
  at += 0.5 * vec2(noise(vec3(at * 1.7, 21.0)), noise(vec3(at * 1.7, 22.0)));
  float bands = 0.6 * noise(vec3(at * vec2(1.3, 3.1), 23.0)) + 0.27 * noise(vec3(at * vec2(3.4, 7.3), 24.0)) + 0.13 * noise(vec3(at * vec2(8.0, 15.0), 25.0));
  return lateSky(d) * (1.0 - 0.45 * smoothstep(0.38, 0.72, bands)) + uAfter * 0.13 * smoothstep(0.42, 0.8, bands);
}
`;

/** The live sky's own numbers and clouds, for a shader that has all else of it: a mirror shows the sky as the roof's glass does (`mirror.ts`). */
export const SKY_IN_MIRROR = /* glsl */ `
uniform sampler2D uClouds;
uniform float uAge, uBare;
uniform vec4 uDrift;
// How wide a dot is on the clouds is not known in the middle of a ray's way: they are read at one fineness.
vec4 cloudsAt(vec2 at) { return textureLod(uClouds, at, 0.7); }
${DAY.replaceAll("texture(uClouds, ", "cloudsAt(")}${EVE}`;

/**
 * The live sky. Two layers of photographed cloud drift over one another, each at its own pace: high ice and small flocks, slow, and under them
 * heaped clouds. A heap never just goes by: a slow, broad wave wears it away from its edges here, while another stands up beside it, and its
 * edge is always changing a little.
 */
export const SKY_LIVE = /* glsl */ `
uniform sampler2D uClouds;
uniform vec3 uSkyLit, uAfter, uSunLit, uSunWay;
uniform float uHaze, uAge;   // uAge: the clouds' clock, in lives of a cloud
uniform vec4 uDrift;         // how far the low layer has gone, and the high one, in tiles
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float speck(vec3 p) { uvec3 q = uvec3(ivec3(floor(p)) + 20000); return float(pcg(q.x + pcg(q.y + pcg(q.z)))) / 4294967296.0; }
float noise(vec3 p) {
  vec3 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(speck(i), speck(i + vec3(1, 0, 0)), f.x), mix(speck(i + vec3(0, 1, 0)), speck(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(speck(i + vec3(0, 0, 1)), speck(i + vec3(1, 0, 1)), f.x), mix(speck(i + vec3(0, 1, 1)), speck(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
${LATE}${DAY}${EVE}
vec3 liveSky(vec3 d) { return uSunLit.g > 0.0 ? daySky(d) : eveSky(d); }
`;

/** The roof's panes, as far as the sky behind them goes. aside: where on the opening, in metres from its middle. sized: half its size, and how long a pane is. */
export const PANE_VERTEX = /* glsl */ `
in vec3 position;
in vec2 aside;
in vec3 sized;
uniform mat4 projectionMatrix, viewMatrix;
out vec3 vPlace;
out vec2 vAside;
flat out vec3 vHalf;
void main() { vPlace = position; vAside = aside; vHalf = sized; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

export const PANE_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
in vec3 vPlace;
in vec2 vAside;
flat in vec3 vHalf;
out vec4 outColor;
uniform vec3 uEye;
uniform float uBare, uUsual, uHeld;  // uBare: how many times brighter the sky itself is than what mirrors it shows; uHeld: less the darker the walls are (cameraFor)
${SKY_LIVE}
// How far a place on the opening is from the middle of the bars beside it: along the ridge or the edge, and across.
vec2 toBars(vec2 at) { return vec2(min(abs(at.x), vHalf.x - abs(at.x)), 0.5 * vHalf.z - abs(mod(at.y + vHalf.y, vHalf.z) - 0.5 * vHalf.z)); }
// What rain leaves: dust that gathers along the lower edge, where each pane ends, and the rings of dried drops.
float dirtAt(vec2 at) {
  vec2 p = vec2(vHalf.x - abs(at.x), toBars(at).y);  // it falls to both sides, from the bar down the middle
  float blot = noise(vec3(at * vec2(9.0, 23.0), 3.0)), fine = noise(vec3(at * vec2(31.0, 90.0), 5.0));
  float dust = (0.35 + 0.65 * blot) * (0.5 + 0.5 * fine) * (0.62 * exp(-max(p.x - 0.045, 0.0) / 0.035) + 0.3 * exp(-max(p.y - 0.03, 0.0) / 0.02));
  dust += 0.10 * smoothstep(0.45, 0.95, noise(vec3(at.y * 14.0, at.x * 1.3, 9.0))) * exp(-p.x / 0.5);
  vec2 cell = at * 26.0, i = floor(cell), o = fract(cell) - 0.5;
  float any = speck(vec3(i, 11.0)), wide = 0.05 + 0.13 * speck(vec3(i, 12.0));
  vec2 off = (vec2(speck(vec3(i, 13.0)), speck(vec3(i, 14.0))) - 0.5) * 0.6;
  float r = length(o - off) / wide;
  // More of them here than there, as the last shower left them.
  dust += any > 0.86 + 0.13 * noise(vec3(at * 2.3, 15.0)) ? 0.15 * smoothstep(1.15, 0.9, r) * (0.35 + 0.65 * smoothstep(0.4, 0.95, r)) : 0.0;
  return clamp(dust, 0.0, 0.8);
}
void main() {
  vec3 d = normalize(vPlace - uEye);
  vec3 c = min(liveSky(d), vec3(200.0));
  float room = uUsual * uHeld * uHeld;  // the light of the room that comes up here
  if (uSunLit.g > 0.0) {
    c *= uBare;
    // Two panes, four faces: a look that slants meets more of the room in them and less of the sky.
    float past = pow(1.0 - 0.96 * pow(1.0 - min(abs(d.y), 1.0), 5.0), 4.0), dirt = dirtAt(vAside);
    c = c * past * (1.0 - 0.6 * dirt) + (0.7 * (1.0 - past) + 0.15 * dirt) * room * vec3(1.0, 0.99, 0.96);
  }
  // The two panes are held apart by a strip of dull metal along their edges: a look that slants meets it above the rubber, and just inside it the green of the glass.
  vec2 there = toBars(vAside + d.xz / max(d.y, 0.15) * 0.018);
  float in_ = min(there.x, there.y) - ${f(GLAZING.gasket / 2 + 0.004)}, wide = max(0.7 * fwidth(vAside.x) + 0.7 * fwidth(vAside.y), 0.0004);
  c *= mix(vec3(0.80, 0.95, 0.90), vec3(1.0), smoothstep(0.0, 0.010, in_));
  c = mix((uSunLit.g > 0.0 ? vec3(0.05, 0.05, 0.052) : vec3(0.020, 0.017, 0.013)) * room, c, smoothstep(-wide, wide, in_));
  outColor = vec4(c, 1.0);
}`;
