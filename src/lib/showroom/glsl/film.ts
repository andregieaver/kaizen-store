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
 * The camera: its white, how far it is open, and its curve, both ways. The strongest and the weakest of a colour's three go along the curve by
 * themselves and the one between them keeps its place, as whoever develops a photograph has it: dark green in the sun stays green, and does not
 * turn to turquoise. A little of each is mixed into the others first, and more where it is bright, or a lamp of one pure colour would never burn
 * out. And a work in its own colours: lighter and darker with the light on it, as all beside it, but never of another hue,
 * whatever colour the owner gives a lamp; only of the lamps' own warmth it has a breath (cameraFor).
 */
export const CURVE = /* glsl */ `
uniform mat3 uBalance, uUnbalance;
uniform float uOpen, uDeep;
uniform vec3 uCast;
// How dark a room is felt to be: raised to more than 1 it deepens what lies in the shade, and leaves what is lit as bright as it was. Of no other colour, or a cream wall's shade would be yellow.
const float LIT = 0.9;
vec3 deepened(vec3 v, float much) { return v * pow(max(dot(v, vec3(1.0 / 3.0)), 1e-5) / LIT, much - 1.0); }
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
// The middle one of a colour's three, put where it was between the other two, by steps as the eye takes them: about the root of the light.
vec3 sameHue(vec3 was, vec3 now) {
  vec3 a = sqrt(max(was, 0.0)), b = sqrt(max(now, 0.0));
  float low = min(a.r, min(a.g, a.b)), high = max(a.r, max(a.g, a.b)), least = min(b.r, min(b.g, b.b)), most = max(b.r, max(b.g, b.b));
  if (high - low < 1e-4) return now;
  a = least + (most - least) * (a - low) / (high - low);
  return a * a;
}
const float KEPT = 0.08;
// How much of each is mixed into the others. It goes by all three together, which mixing leaves as they are, so that a work's own colours can be reckoned back.
float mixed(vec3 v) { return 0.12 + 0.3 * smoothstep(0.5, 2.2, dot(v, vec3(1.0 / 3.0))); }
// Light astray in lens and sensor: no black in a photograph is quite black.
const float FOOT = 0.0018;
vec3 shown(vec3 x) {
  vec3 v = uBalance * x * exp2(uOpen);
  v = mix(v, vec3(dot(v, vec3(1.0 / 3.0))), mixed(v));
  vec3 y = sameHue(v, curve(deepened(v, uDeep)));
  return FOOT + (1.0 - FOOT) * clamp((y - KEPT * dot(y, vec3(1.0 / 3.0))) / (1.0 - KEPT), 0.0, 1.0);
}
vec3 toScreen(vec3 v) { return mix(12.92 * v, 1.055 * pow(max(v, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, v)); }
vec3 ownColour(vec3 own, vec3 L) {
  float light = max(dot(uBalance * L, vec3(0.2126, 0.7152, 0.0722)) * exp2(uOpen), 0.0);
  vec3 y = own * uCast * 0.93 * pow(light, 0.85);
  y = mix(y, 0.7 + 0.27 * (1.0 - exp(-(y - 0.7) / 0.27)), step(0.7, y));
  y = mix(y, vec3(dot(y, vec3(1.0 / 3.0))), KEPT);
  vec3 v = deepened(sameHue(y, uncurve(y)), 1.0 / uDeep);
  float much = mixed(v);
  return uUnbalance * ((v - much * dot(v, vec3(1.0 / 3.0))) / (1.0 - much)) * exp2(-uOpen);
}`;

/** What two files of light say at a sample, put together (`services/light/pack.py`): the large one holds the brightness, and over it the colour at half the size. */
const LIGHT_OF = /* glsl */ `
float unfolded(float c) { float y = c * 2.0 - 1.0; return y / max(1.0 - abs(y), 0.004); }
// The small file's own steps are a twentieth of a stop: the light lies between them, so it is put between them here. A card that filters a picture of eight bits may answer in eight bits,
// and then the light would lie on the walls like stairs.
float between(sampler2D map, vec2 at) {
  ivec2 most = textureSize(map, 0) - 1;
  vec2 q = at * vec2(most + 1) - 0.5, w = fract(q);
  ivec2 a = clamp(ivec2(floor(q)), ivec2(0), most), b = clamp(ivec2(floor(q)) + 1, ivec2(0), most);
  vec2 low = vec2(texelFetch(map, a, 0).r, texelFetch(map, ivec2(a.x, b.y), 0).r), high = vec2(texelFetch(map, ivec2(b.x, a.y), 0).r, texelFetch(map, b, 0).r);
  low = mix(low, high, w.x);
  return mix(low.x, low.y, w.y);
}
vec3 lightOf(sampler2D small, sampler2D large, vec2 at) {
  float side = float(textureSize(large, 0).x);
  float grey = between(small, at) * 14.0 - 8.0 + unfolded(texture(large, vec2(at.x, at.y / 1.5)).r);
  vec2 q = clamp(at * 0.5, 0.5 / side, 0.5 - 0.5 / side);
  q.y = (1.0 + q.y) / 1.5;
  float red = unfolded(texture(large, q).r), blue = unfolded(texture(large, q + vec2(0.5, 0.0)).r), green = grey - (red + blue) / 3.0;
  return max(exp2(vec3(green + red, green, green + blue)) - exp2(-8.0), 0.0);
}`;

export const FLAT_VERTEX = /* glsl */ `
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** The same for the sheet of light. Some of what is in a room is drawn on it once more by itself, and then `place` is where in the room each corner of a piece's samples lies (`squaresOf` in `straight.ts`). */
export const MIX_VERTEX = /* glsl */ `
in vec3 position, place;
out vec2 vUv;
out vec3 vPlace;
void main() { vUv = position.xy * 0.5 + 0.5; vPlace = place; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/**
 * Every kind of lamp's light, each with its dimmer and its colour, added up.
 *
 * What lies in the passage has its own strips' light (`uOwn`) in place of the others' (`within` in `straight.ts`): `uRun` says where along the passage they lie, how far they reach from there and how far
 * they are from its middle. And of the sun the second room has less than it was traced with (`shaded`): `uNext` says where the first room ends and it begins, and how much is gone from there on.
 * How much of the sun's comes to a place (`uSuns` is 1 for it) is told once more by the fourth number: with the sun out it throws about more than the sheet has of it (`thrownMore` in `photo-look.ts`).
 *
 * The sides of a lamp's tube share their light (`roundOf`, with `uRound`): `vPlace` then says how far off on the sheet the light comes from, and how much of it.
 *
 * The tracer's strips shine as evenly as a line is drawn, and that is what gives them away. A real one's rows run together but not quite, one length of it is a little brighter than the next,
 * its ends are dark, and right under the lining's edge its light is softer than a hand further out. Further off all that runs together. What comes into the passage from the strips on the ledges
 * is a faint, even light: only what is more than that is its own.
 *
 * The strips over slats are never seen, and share the sheet of the lamps behind the frames: in the passage all of its light is theirs, and before its mouths what lies on the floor, the less the further off. Of each
 * strip, too, one length is a little weaker than the next, and the one on the right weaker than that on the left: right under it that is a soft step, and further down it runs together (`washed`).
 */
export const MIX_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
in vec3 vPlace;
out vec4 outColor;
uniform sampler2D uLow, uFull;
uniform vec3 uWeight, uOwn, uRun, uNext;
uniform float uSuns;
uniform bool uRound;
${LIGHT_OF}
float uneven(vec2 p) {
  float off = max(uRun.z - abs(p.x), 0.0), rest = uRun.y - abs(p.y - uRun.x), joint = p.y - uRun.x - 0.23 * uRun.y * sign(p.x);
  float rows = 0.15 * sin(13.0 * p.y + 1.7 * p.x + 2.0 * sin(5.0 * p.y)) * exp(-8.0 * off * off), lengths = 0.05 * smoothstep(-0.02 - off, 0.02 + off, joint);
  float ends = 0.5 * (1.0 - smoothstep(0.0, 0.25, rest)) * smoothstep(-0.15, 0.0, rest);
  return (1.0 + rows - lengths) * (1.0 - ends) * mix(0.25, 1.0, smoothstep(0.0, 0.1, off));
}
float washed(vec3 p) {
  float off = 0.2 + max(2.6 - p.y, 0.0), along = p.z - uRun.x, side = clamp(p.x, -1.0, 1.0);
  return 1.0 - 0.05 * side + (0.09 * (smoothstep(-off, off, along * sign(side) - 0.31) - 0.5) * abs(side) + 0.06 * sin(9.0 * along + 2.0 * side + 2.0 * sin(3.7 * along))) * exp(-0.9 * off);
}
void main() {
  vec3 light = lightOf(uLow, uFull, uRound ? vUv + vPlace.xy : vUv), much = uWeight;
  if (uRun.z > 0.0) much = (uOwn * uneven(vPlace.xz) - uWeight) * max(1.0 - 0.5 / max(light.g, 1e-4), 0.0);
  else if (uRun.y > 0.0) much = (uOwn * washed(vPlace) - uWeight) * smoothstep(3.0, 0.0, abs(vPlace.z - uRun.x) - uRun.y);
  float share = uRound ? vPlace.z : uNext.z > 0.0 ? uNext.z * (smoothstep(uNext.y, uNext.x, vPlace.z) - 1.0) : 1.0;
  outColor = vec4(light * much, light.g * uSuns) * share;
}`;

/**
 * What is seen through the glass of the roof and the windows moves while the room stands still, so it is drawn by itself (`Outside` in
 * `photo.ts`) and laid under the room's picture only here. That picture's fourth number says how much of a dot looks out: all of it in a pane,
 * and as much as there is beside a bar. In a pane its colour is what the glass mirrors, and that is added in light, not in pressed light.
 *
 * By day the sky is shown held back, as a second picture, taken darker, has it, and what the glass mirrors before it with it. What it threw about in the lens is of the first, and so
 * is what the garden threw about, which runs out of the film: the fourth number of the layer says how many times as bright they were, and `lens` is 1 where that much is asked for.
 */
export const OUTSIDE = /* glsl */ `
uniform sampler2D uOuter;
uniform bool uOuts;
float lens = 0.0;
vec3 whole(vec4 x, vec2 at) {
  if (!uOuts || x.a < 0.002) return released(x.rgb);
  vec3 mirrored = released(x.rgb) * pow(min(x.a, 1.0), 8.0);
  vec4 outer = texture(uOuter, at);
  float times = max(outer.a, 1.0);
  return released(x.rgb + x.a * (pressed((outer.rgb + mirrored / times) * mix(1.0, times, lens)) - pressed(mirrored)));
}`;

/** One more picture into the one at rest. */
export const AVERAGE_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uNow, uBefore;
uniform float uShare;
void main() { outColor = mix(texelFetch(uBefore, ivec2(gl_FragCoord.xy), 0), clamp(texture(uNow, vUv), -1.0, 1.0), uShare); }`;

/**
 * By day a photograph opened for the room has a sky in its roof, or in a window, at ten to forty times what paper gives back. The picture shows it as white and no more,
 * but of that much light a lens throws some about: what stands against it is eaten into, a bar's edge turns soft and grey, and a faint veil lies over the well's rim. So
 * what is far brighter than paper glows more than its share, `uBeyond` times: all from the sky, next to nothing from a floor in the sun, and from a lamp no more than from the sky.
 */
export const DAZZLES = /* glsl */ `
uniform float uOpen, uBeyond;
vec3 dazzling(vec3 x) {
  float b = max(x.r, max(x.g, x.b)) * exp2(uOpen);
  return x * (1.0 + uBeyond * smoothstep(2.0, 8.0, b) * min(1.0, 25.0 / max(b, 1.0)));
}`;

/**
 * A picture half as large, for the glow round what is very bright: one after the other, down to a few dots across. The lit strips go along by
 * themselves, as the fourth number: how much of a dot one fills. Its light is far more than a picture that is added up pressed can tell.
 */
export const HALF_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uFrom, uMoving;
uniform vec2 uStep;
uniform vec4 uShare;
uniform bool uPressed;               // it is the picture itself
uniform float uMoves;                // and so much of the moving one is shown over it
${PRESSED}${OUTSIDE}${DAZZLES}
void main() {
  lens = 1.0;
  vec4 s = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 at = vUv + vec2(x, y) * uStep;
    vec4 c = texture(uFrom, at);
    if (uPressed && uMoves > 0.0 && uMoves < 1.0) c = mix(c, texture(uMoving, at), uMoves);
    s += (uPressed ? vec4(dazzling(whole(c, at)), max(-c.a, 0.0)) : c) * float((2 - abs(x)) * (2 - abs(y)));
  }
  outColor = s / 16.0 * uShare;
}`;
/**
 * And back up: each of them, spread softly over the next larger one, is added to what that has itself. So the light a lens scatters lies round
 * what is bright and thins out evenly, with no ring where it ends (`widths` in `photo.ts`).
 */
export const WIDER_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uFrom;
uniform vec2 uStep;
void main() {
  vec4 s = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(uFrom, vUv + vec2(x, y) * uStep) * float((2 - abs(x)) * (2 - abs(y)));
  outColor = s / 16.0;
}`;

/** The camera: white balance, exposure, the glow, slightly darker corners and the curve of its film. */
export const FILM_FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;                 // the noise is drawn by whole numbers of 32 bits, and a phone's own are of 16
precision highp sampler2D;
${CURVE}
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uStill, uMoving, uAround;  // uAround: what each place gets of the light its lens scatters
uniform float uMoves, uGlow, uCorners, uAspect;
uniform vec3 uLines;                 // and what a lit strip that fills a dot gives to it
uniform vec2 uWalked;                // the dots the moving picture has: fewer than the page's own where a walk would be slow with those
${PRESSED}${OUTSIDE}
// The moving picture made as large as the page's, its edges kept (Catmull-Rom, sixteen dots in five reads).
vec4 moving() {
  vec2 at = vUv * uWalked;
  if (abs(uWalked.x * dFdx(vUv.x)) > 0.99) return texture(uMoving, vUv);
  vec2 q = floor(at - 0.5) + 0.5, f = at - q;
  vec2 a = f * (-0.5 + f * (1.0 - 0.5 * f)), b = 1.0 + f * f * (-2.5 + 1.5 * f), c = f * (0.5 + f * (2.0 - 1.5 * f)), d = f * f * (-0.5 + 0.5 * f), bc = b + c;
  vec2 low = (q - 1.0) / uWalked, mid = (q + c / bc) / uWalked, high = (q + 2.0) / uWalked;
  vec4 sum = texture(uMoving, mid) * bc.x * bc.y + texture(uMoving, vec2(low.x, mid.y)) * a.x * bc.y + texture(uMoving, vec2(high.x, mid.y)) * d.x * bc.y
    + texture(uMoving, vec2(mid.x, low.y)) * bc.x * a.y + texture(uMoving, vec2(mid.x, high.y)) * bc.x * d.y;
  return clamp(sum / (bc.x * bc.y + (a.x + d.x) * bc.y + bc.x * (a.y + d.y)), 0.0, 1.0);
}
// The noise of the camera's sensor, a dot and a half wide: x of its brightness, y and z of its colours. It stands still. It is a third of the
// least step an eye can tell, and no grain: a wall in a photograph is not of one number from end to end, that is all. It is also what hides the
// steps between one of the screen's 255 and the next: a pattern laid on for that is a cloth's weave on every wall as soon as a picture is made larger.
vec3 noise() {
  vec3 sum = vec3(0.0);
  for (int k = 0; k < 4; k++) {
    uvec3 h = uvec3(ivec3(ivec2(gl_FragCoord.xy) + ivec2(k & 1, k >> 1), 7)) * 1664525u + 1013904223u;
    h.x += h.y * h.z; h.y += h.z * h.x; h.z += h.x * h.y;
    h ^= h >> 16u;
    h.x += h.y * h.z; h.y += h.z * h.x; h.z += h.x * h.y;
    sum += (k == 0 ? 1.0 : k == 3 ? 0.36 : 0.6) * (vec3(h) / 4294967296.0 - 0.5);
  }
  return sum * 2.547;  // so that it strays by 1
}
void main() {
  vec4 now = uMoves >= 1.0 ? moving() : texture(uStill, vUv);
  if (uMoves > 0.0 && uMoves < 1.0) now = mix(now, moving(), uMoves);
  vec3 x = whole(now, vUv);
  vec4 around = texture(uAround, vUv);
  x = mix(x, around.rgb, uGlow) + around.a * uLines;
  vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
  x *= 1.0 - uCorners * dot(q, q);
  vec3 o = toScreen(shown(x));
  vec3 stray = noise();
  o += (stray.x + 0.35 * vec3(stray.y, -0.5 * (stray.y + stray.z), stray.z)) * mix(0.9, 0.4, smoothstep(0.1, 0.95, dot(o, vec3(0.2126, 0.7152, 0.0722)))) / 255.0;
  outColor = vec4(o, 1.0);
}`;
