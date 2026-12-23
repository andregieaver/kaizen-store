// The camera (D1080): how light is added up, let into the picture and turned into a screen's colours, and the glow round what is very bright.
// Whole pictures at a time; `photo.ts` runs them one after the other.

/**
 * Light is added up pressed together, and let out again as the picture is shown: an edge between a lamp and a dark frame, halfway in light,
 * would otherwise be as good as white, and show its steps.
 */
export const PRESSED = /* glsl */ `
vec3 pressed(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 released(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.01); }
// One of many samples that differ by chance alone, round a value known beforehand (about): pressed by as much as that is, so that in the end
// they add up as light does. Pressed one by one, the bright ones would count for less, and a dull mirror's picture come out too dark.
vec3 pressedAbout(vec3 about, vec3 c) {
  float m = max(about.r, max(about.g, about.b)), held = 1.0 + m;
  return (about * (held + m - max(c.r, max(c.g, c.b))) + (c - about) * held) / (held * held);
}`;

/**
 * The camera: its white, how far it is open, and its curve, both ways. Each colour goes along the curve by itself, as in a camera, so what is
 * too bright for it turns to white by way of yellow or pale blue; a little of each is mixed into the others first, or a lamp of one pure
 * colour would never burn out. And a work in its own colours: lighter and darker with the light on it, as all beside it, but never of another hue.
 */
export const CURVE = /* glsl */ `
uniform mat3 uBalance, uUnbalance;
uniform float uOpen;
// From DARK to FULL it rises evenly, STEEP; under that a little faster, and over it ever more slowly, LONG in letting go: sunlit plaster keeps some of its shape.
const float DARK = 0.2, STEEP = 1.16, FULL = 0.56, LONG = 1.5, KNEE = DARK + (FULL - DARK) / STEEP;
vec3 curve(vec3 v) {
  vec3 low = DARK * pow(max(v, 0.0) / DARK, vec3(STEEP)), middle = DARK + STEEP * (v - DARK), high = 1.0 - (1.0 - FULL) * pow(1.0 + STEEP * max(v - KNEE, 0.0) / (LONG * (1.0 - FULL)), vec3(-LONG));
  return mix(mix(low, middle, step(DARK, v)), high, step(KNEE, v));
}
vec3 uncurve(vec3 y) {
  vec3 low = DARK * pow(max(y, 0.0) / DARK, vec3(1.0 / STEEP)), middle = DARK + (y - DARK) / STEEP, high = KNEE + LONG * (1.0 - FULL) / STEEP * (pow(clamp((1.0 - y) / (1.0 - FULL), 0.004, 1.0), vec3(-1.0 / LONG)) - 1.0);
  return mix(mix(low, middle, step(DARK, y)), high, step(FULL, y));
}
const float MIXED = 0.12, KEPT = 0.08;
vec3 shown(vec3 x) {
  vec3 v = uBalance * x * exp2(uOpen);
  vec3 y = curve(mix(v, vec3(dot(v, vec3(1.0 / 3.0))), MIXED));
  return clamp((y - KEPT * dot(y, vec3(1.0 / 3.0))) / (1.0 - KEPT), 0.0, 1.0);
}
vec3 toScreen(vec3 v) { return mix(12.92 * v, 1.055 * pow(max(v, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, v)); }
vec3 ownColour(vec3 own, vec3 L) {
  float light = max(dot(uBalance * L, vec3(0.2126, 0.7152, 0.0722)) * exp2(uOpen), 0.0);
  vec3 y = own * 0.93 * pow(light, 0.85);
  y = mix(y, 0.7 + 0.29 * (1.0 - exp(-(y - 0.7) / 0.29)), step(0.7, y));
  vec3 v = uncurve(mix(y, vec3(dot(y, vec3(1.0 / 3.0))), KEPT));
  return uUnbalance * ((v - MIXED * dot(v, vec3(1.0 / 3.0))) / (1.0 - MIXED)) * exp2(-uOpen);
}`;

/** What two files of light say at a sample, put together (`services/light/pack.py`): the large one holds the brightness, and over it the colour at half the size. */
const LIGHT_OF = /* glsl */ `
float unfolded(float c) { float y = c * 2.0 - 1.0; return y / max(1.0 - abs(y), 0.004); }
vec3 lightOf(sampler2D small, sampler2D large, vec2 at) {
  float side = float(textureSize(large, 0).x);
  float grey = texture(small, at).r * 14.0 - 8.0 + unfolded(texture(large, vec2(at.x, at.y / 1.5)).r);
  vec2 q = clamp(at * 0.5, 0.5 / side, 0.5 - 0.5 / side);
  q.y = (1.0 + q.y) / 1.5;
  float red = unfolded(texture(large, q).r), blue = unfolded(texture(large, q + vec2(0.5, 0.0)).r), green = grey - (red + blue) / 3.0;
  return max(exp2(vec3(green + red, green, green + blue)) - exp2(-8.0), 0.0);
}`;

export const FLAT_VERTEX = /* glsl */ `
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Every kind of lamp's light, each with its dimmer and its colour, added up. */
export const MIX_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uLow, uFull;
uniform vec3 uWeight;
${LIGHT_OF}
void main() { outColor = vec4(lightOf(uLow, uFull, vUv) * uWeight, 1.0); }`;

/** Which way a painted wall leans, dot for dot: bumps a few millimetres wide, as a roller leaves them, over broader ones. It goes on where it ends. */
export const PLASTER_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 outColor;
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float speck(ivec2 p, int every, uint seed) { p = ((p % every) + every) % every; return float(pcg(uint(p.x) + pcg(uint(p.y) + pcg(seed)))) / 4294967296.0; }
float hill(vec2 at, int every, uint seed) {
  vec2 p = at * float(every), i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  ivec2 c = ivec2(i);
  return mix(mix(speck(c, every, seed), speck(c + ivec2(1, 0), every, seed), f.x), mix(speck(c + ivec2(0, 1), every, seed), speck(c + ivec2(1, 1), every, seed), f.x), f.y);
}
// Each layer is turned its own way, by whole steps so that it still goes on where it ends: none of them shows its rows and columns.
float height(vec2 at) {
  float bumps = 0.6 * hill(mat2(2, 1, -1, 2) * at, 85, 1u) + 0.4 * hill(mat2(1, 3, -3, 1) * at + 0.37, 104, 2u);
  return 1.15 * smoothstep(0.25, 0.85, bumps) + 1.1 * hill(mat2(1, 1, -1, 1) * at, 43, 3u) + 2.2 * hill(mat2(1, 2, -2, 1) * at, 8, 4u) + 3.0 * hill(mat2(1, 1, -1, 1) * at + 0.21, 5, 5u);
}
void main() {
  float e = 1.0 / 1024.0, h = height(vUv);
  outColor = vec4(0.5 + 1.1 * vec2(height(vUv + vec2(e, 0.0)) - h, height(vUv + vec2(0.0, e)) - h), 0.5, 1.0);
}`;

/** One more picture into the one at rest. */
export const AVERAGE_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uNow, uBefore;
uniform float uShare;
void main() { outColor = vec4(mix(texture(uBefore, vUv).rgb, clamp(texture(uNow, vUv).rgb, -1.0, 1.0), uShare), 1.0); }`;

/** A picture half as large, for the glow round what is very bright. */
export const HALF_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uFrom;
uniform vec2 uStep;
uniform float uShare;
uniform bool uPressed;
${PRESSED}
void main() {
  vec3 s = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 c = texture(uFrom, vUv + vec2(x, y) * uStep).rgb; s += (uPressed ? released(c) : c) * float((2 - abs(x)) * (2 - abs(y))); }
  outColor = vec4(s / 16.0 * uShare, 1.0);
}`;

/** The camera: white balance, exposure, the glow, slightly darker corners and the curve of its film. */
export const FILM_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
${CURVE}
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uStill, uMoving, uGlowA, uGlowB, uGlowC;
uniform float uMoves, uGlow, uCorners, uAspect;
uniform vec2 uWalked;                // the dots the moving picture has: fewer than the page's own where a walk would be slow with those
${PRESSED}
// The moving picture made as large as the page's, its edges kept (Catmull-Rom, sixteen dots in five reads).
vec3 moving() {
  vec2 at = vUv * uWalked;
  if (abs(uWalked.x * dFdx(vUv.x)) > 0.99) return texture(uMoving, vUv).rgb;
  vec2 q = floor(at - 0.5) + 0.5, f = at - q;
  vec2 a = f * (-0.5 + f * (1.0 - 0.5 * f)), b = 1.0 + f * f * (-2.5 + 1.5 * f), c = f * (0.5 + f * (2.0 - 1.5 * f)), d = f * f * (-0.5 + 0.5 * f), bc = b + c;
  vec2 low = (q - 1.0) / uWalked, mid = (q + c / bc) / uWalked, high = (q + 2.0) / uWalked;
  vec4 sum = vec4(texture(uMoving, mid).rgb, 1.0) * bc.x * bc.y + vec4(texture(uMoving, vec2(low.x, mid.y)).rgb, 1.0) * a.x * bc.y + vec4(texture(uMoving, vec2(high.x, mid.y)).rgb, 1.0) * d.x * bc.y
    + vec4(texture(uMoving, vec2(mid.x, low.y)).rgb, 1.0) * bc.x * a.y + vec4(texture(uMoving, vec2(mid.x, high.y)).rgb, 1.0) * bc.x * d.y;
  return clamp(sum.rgb / sum.a, 0.0, 1.0);
}
void main() {
  vec3 x = uMoves >= 1.0 ? moving() : texture(uStill, vUv).rgb;
  if (uMoves > 0.0 && uMoves < 1.0) x = mix(x, moving(), uMoves);
  x = released(x);
  x = mix(x, texture(uGlowA, vUv).rgb * 0.45 + texture(uGlowB, vUv).rgb * 0.33 + texture(uGlowC, vUv).rgb * 0.22, uGlow);
  vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
  x *= 1.0 - uCorners * dot(q, q);
  vec3 o = toScreen(shown(x));
  float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  outColor = vec4(o + d / 255.0, 1.0);
}`;
