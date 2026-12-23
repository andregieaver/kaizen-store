// The sky (D1080), twice. `SKY`: as the room's floors and mirrors have it, smooth and still, for what a ray meets of it is one of many that
// add up. `SKY_LIVE`: as it is seen through the glass of the roof, drawn anew as it moves (`photo-sky.ts`).

import { f } from "./words";

/** How far from straight up the picture of the sky goes. */
const SKY_WIDE = (75 * Math.PI) / 180;

export const SKY = /* glsl */ `
// The sky's light by the way it comes from, without its clouds' edges: a disc round the point straight up, in stops.
vec3 skyAt(vec3 d) {
  vec2 at = 0.5 + 0.5 * d.xz / max(length(d.xz), 1e-5) * min(acos(clamp(d.y, 0.0, 1.0)) / ${f(SKY_WIDE)}, 1.0);
  vec3 t = exp2(textureLod(uSkyLow, at, 0.0).rgb);
  return mix(t, vec3(0.98, 1.0, 1.02) * dot(t, vec3(0.2126, 0.7152, 0.0722)), uHaze) * uSkyLit;
}
`;

/** How far a tile of cloud goes before it comes again, for each metre the clouds are high, and how round they lie over the eye: nearer the horizon they are met less far off than on a flat layer. */
export const CLOUD_TILE = 2.6;
const ROUND = 0.35;

/** The clouds as they are fetched, three grey pictures under one another, put into one: how deep in a heaped cloud a dot lies, that cloud's light in stops, and how much high cloud there is. */
export const CLOUDS_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uFrom;
float third(float k) { ivec2 size = textureSize(uFrom, 0); int side = size.x; ivec2 at = ivec2(vUv * float(side)); return texelFetch(uFrom, ivec2(at.x, side * int(k) + at.y), 0).r; }
void main() { outColor = vec4(third(0.0), third(1.0), third(2.0), 1.0); }`;

/**
 * The live sky. Two layers of photographed cloud drift over one another, each at its own pace: high ice and small flocks, slow, and under them
 * heaped clouds. A heap never just goes by: a slow, broad wave wears it away from its edges here, while another stands up beside it, and its
 * edge is always changing a little.
 */
export const SKY_LIVE = /* glsl */ `
uniform sampler2D uClouds;
uniform vec3 uSkyLit, uSunWay;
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
// The open sky, as the CIE has a clear one: darkest a quarter of a turn from the sun, and paler as it is brighter.
vec3 openSky(float up, float toSun) {
  float off = acos(clamp(toSun, -1.0, 1.0));
  float y = (1.0 - exp(-0.32 / max(up, 0.06))) * (1.0 + 7.0 * (exp(-3.0 * off) - 0.009) + 0.45 * toSun * toSun);
  y *= 0.72;
  vec3 deep = vec3(0.52, 0.93, 2.05), pale = vec3(0.90, 0.99, 1.24);
  return y * mix(deep, pale, clamp(uHaze + 0.55 * smoothstep(0.2, 1.3, y), 0.0, 1.0));
}
vec3 liveSky(vec3 d) {
  float up = max(d.y, 0.0), toSun = dot(d, uSunWay), near = exp(-5.0 * (1.0 - toSun));
  vec2 at = d.xz * ${f(1 + ROUND)} / (up + ${f(ROUND)});
  vec3 c = openSky(up, toSun);

  // The high layer.
  vec2 h = at / ${f(CLOUD_TILE * 1.25)} - uDrift.zw;
  float field = noise(vec3(at * 0.8 - uDrift.zw * 2.0, uAge * 0.35)), veil = texture(uClouds, h).b * smoothstep(0.25, 0.75, field);
  c = mix(c, vec3(0.97, 0.99, 1.04) * (0.62 + 1.1 * near), 0.55 * veil);

  // The heaps: the same tile twice, a third of it apart. Where the wave is high the one stands, where it is low the other.
  vec2 q = at / ${f(CLOUD_TILE)} - uDrift.xy, own = q * ${f(CLOUD_TILE)};
  float wave = 0.65 * noise(vec3(own * 1.1, uAge)) + 0.35 * noise(vec3(own * 2.6 + 7.0, uAge * 1.9));
  float rags = texture(uClouds, q * 2.3 + vec2(0.13, 0.4) * uAge * 0.05).b - 0.33;
  float clearing = 0.55 * smoothstep(0.93, 0.995, toSun);
  vec2 wear = vec2(smoothstep(0.62, 0.36, wave), smoothstep(0.38, 0.64, wave)) + clearing;
  vec2 one = texture(uClouds, q).rg, two = texture(uClouds, q + vec2(0.37, 0.61)).rg;
  vec2 deep = vec2(one.r, two.r);
  deep += (0.10 + 0.35 * wear) * rags * smoothstep(0.02, 0.3, deep);
  vec2 much = smoothstep(wear, wear + 0.34 + 0.2 * wear, deep);
  vec2 light = (vec2(one.g, two.g) - 0.5) * 3.2;
  for (int k = 0; k < 2; k++) {
    float a = k == 0 ? much.x : much.y, l = k == 0 ? light.x : light.y;
    if (a < 0.003) continue;
    // Its thin edge lets the sun through, most where the sun stands behind it; its heart is grey underneath.
    float stops = 1.15 * l + near * (0.8 + 0.8 * (1.0 - a));
    vec3 lit = mix(vec3(0.90, 0.95, 1.04), vec3(1.03, 1.0, 0.955), smoothstep(-0.7, 0.5, stops)) * 0.8 * exp2(stops);
    c = mix(c, lit, a);
  }
  // The sun itself, and the haze it lights.
  float bare = (1.0 - much.x) * (1.0 - much.y);
  c += vec3(1.0, 0.96, 0.88) * (2.5 * exp(-(1.0 - toSun) * 260.0) + 1500.0 * smoothstep(0.999985, 0.99999, toSun)) * (0.15 + 0.85 * bare);
  return c * uSkyLit;
}
`;

/** The roof's panes, as far as the sky behind them goes: where they are looked through at is all there is to know of them. */
export const PANE_VERTEX = /* glsl */ `
in vec3 position;
uniform mat4 projectionMatrix, viewMatrix;
out vec3 vPlace;
void main() { vPlace = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

export const PANE_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
in vec3 vPlace;
out vec4 outColor;
uniform vec3 uEye;
${SKY_LIVE}
void main() {
  vec3 d = normalize(vPlace - uEye);
  outColor = vec4(min(liveSky(d), vec3(200.0)), 1.0);
}`;
