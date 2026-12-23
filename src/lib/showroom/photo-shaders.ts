// The shaders of the photoreal look (D1080). A place in the room is lit by what the tracer wrote down for it (`light-map.ts`), and a shiny
// one also by what a ray from it meets: the ray goes through the same room (`rays.ts`), so every mirror shows what is really there. At rest
// the rays spread as the surface's roughness has them and the pictures add up; on the move there is one straight ray.

import { SLAT, STUFFS } from "./solid";
import type { Stuff } from "./solid";
import { BOX_DOTS, PIECE_DOTS, RAY_WIDTH } from "./rays";

const id = (stuff: Stuff) => `${STUFFS.indexOf(stuff)}`;
const across = Math.floor(RAY_WIDTH / PIECE_DOTS);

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

/**
 * Light is added up pressed together, and let out again as the picture is shown: an edge between a lamp and a dark frame, halfway in light,
 * would otherwise be as good as white, and show its steps.
 */
const PRESSED = /* glsl */ `
vec3 pressed(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 released(vec3 c) { return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.01); }`;

export const PHOTO_COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
precision highp sampler2DArray;
uniform sampler2D uBoxes, uPieces, uLight, uFloor, uOak, uSky;
uniform sampler2DArray uSmall;       // the works, small, for what mirrors them
uniform vec4 uTone[${STUFFS.length}];  // each stuff's colour, and how rough it is
uniform vec2 uFine[${STUFFS.length}];  // how much of light it mirrors seen straight on, and its grain
uniform vec3 uStripLit, uLensLit, uSkyLit, uSkyTint;
uniform float uFrame, uRest, uDot;
uniform vec3 uEye;
const float PI = 3.14159265;
const float FAR = 1e6;

uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
vec2 chance(uvec2 p) { uint a = pcg(p.x + pcg(p.y)); uint b = pcg(a); return vec2(a, b) / 4294967296.0; }
float speck(vec3 p) { uvec3 q = uvec3(ivec3(floor(p)) + 20000); return float(pcg(q.x + pcg(q.y + pcg(q.z)))) / 4294967296.0; }
float noise(vec3 p) {
  vec3 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(speck(i), speck(i + vec3(1, 0, 0)), f.x), mix(speck(i + vec3(0, 1, 0)), speck(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(speck(i + vec3(0, 0, 1)), speck(i + vec3(1, 0, 1)), f.x), mix(speck(i + vec3(0, 1, 1)), speck(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float remap(float v, float a, float b, float c, float d) { return mix(c, d, clamp((v - a) / (b - a), 0.0, 1.0)); }

vec4 boxDot(int i) { return texelFetch(uBoxes, ivec2(i % ${RAY_WIDTH}, i / ${RAY_WIDTH}), 0); }
vec4 pieceDot(int piece, int dot) { return texelFetch(uPieces, ivec2((piece % ${across}) * ${PIECE_DOTS} + dot, piece / ${across}), 0); }

struct Met { float far; int piece; float info; vec2 st; vec3 n; };

// How near a box is along a ray, or FAR where the ray goes past it.
float boxAt(int box, vec3 o, vec3 inv, float most, out vec4 low, out vec4 high) {
  low = boxDot(box * ${BOX_DOTS});
  high = boxDot(box * ${BOX_DOTS} + 1);
  vec3 a = (low.xyz - o) * inv, b = (high.xyz - o) * inv;
  vec3 p = min(a, b), q = max(a, b);
  float near = max(max(p.x, p.y), max(p.z, 0.0)), far = min(min(q.x, q.y), min(q.z, most));
  return near <= far + 1e-5 ? near : FAR;
}

// The first piece a ray meets, looked for in the nearer of two boxes first.
bool meets(vec3 o, vec3 d, float most, out Met met) {
  d += vec3(equal(d, vec3(0.0))) * 1e-7;
  vec3 inv = 1.0 / d;
  int stack[24];
  float nears[24];
  int height = 0;
  met.far = most;
  met.piece = -1;
  vec4 low, high;
  int box = 0;
  float near = boxAt(0, o, inv, most, low, high);
  if (near >= FAR) return false;
  for (int step = 0; step < 220; step++) {
    if (high.w > 0.5) {
      int first = int(low.w + 0.5), count = int(high.w + 0.5);
      for (int k = first; k < first + count; k++) {
        vec4 corner = pieceDot(k, 0), u = pieceDot(k, 1), v = pieceDot(k, 2);
        vec3 n = cross(u.xyz, v.xyz);
        float away = dot(corner.xyz - o, n) / dot(n, d);
        if (!(away > 1e-5) || away >= met.far) continue;
        vec3 q = o + d * away - corner.xyz;
        vec2 st = vec2(dot(q, u.xyz), dot(q, v.xyz));
        // A piece reaches a hair beyond its edges, or a ray slips through where two of them meet.
        vec2 hair = 0.0004 * vec2(length(u.xyz), length(v.xyz));
        if (st.x < -hair.x || st.x > 1.0 + hair.x || st.y < -hair.y || st.y > 1.0 + hair.y) continue;
        st = clamp(st, 0.0, 1.0);
        if (u.w >= 0.0) { float r = length(st * 2.0 - 1.0); if (r > 1.0 || r < u.w) continue; }
        met = Met(away, k, corner.w, st, n);
      }
    } else {
      int a = int(low.w + 0.5);
      vec4 lowA, highA, lowB, highB;
      float nearA = boxAt(a, o, inv, met.far, lowA, highA), nearB = boxAt(a + 1, o, inv, met.far, lowB, highB);
      if (nearA < FAR || nearB < FAR) {
        bool left = nearA <= nearB;
        if (max(nearA, nearB) < FAR && height < 24) { stack[height] = left ? a + 1 : a; nears[height] = max(nearA, nearB); height++; }
        low = left ? lowA : lowB;
        high = left ? highA : highB;
        continue;
      }
    }
    bool found = false;
    while (height > 0 && !found) {
      height--;
      if (nears[height] < met.far) { boxAt(stack[height], o, inv, met.far, low, high); found = true; }
    }
    if (!found) break;
  }
  return met.piece >= 0;
}

struct Face { vec3 tone; float rough; float f0; vec3 n; };

float joint(float v, float every, float off, float wide) {
  float t = mod(v + 100.0 * every + off, every);
  t = min(t, every - t);
  return 1.0 - smoothstep(0.0018 - wide * 0.5, 0.0018 + wide * 0.5, t);
}

// What a surface is made of, at a place on it. at: the place in its own pattern. wide: how much of it one look covers, in metres. near: it is
// looked at, not met by a ray, so its pictures are read by how they lie on the screen.
Face surface(int stuff, vec3 p, vec3 n, vec2 at, float wide, bool near) {
  Face s = Face(uTone[stuff].rgb, uTone[stuff].a, uFine[stuff].x, n);
  if (stuff == ${id("floor")}) {
    // Ground and polished concrete: a scan laid twice at sizes that never line up, so no tile shows, and sawn joints.
    vec2 q = vec2(p.x, -p.z);
    float l1 = max(log2(max(wide / 2.5 * 2048.0, 1e-4)), 0.0), l2 = max(log2(max(wide / 4.7 * 2048.0, 1e-4)), 0.0);
    vec3 a = near ? texture(uFloor, q / 2.5).rgb : textureLod(uFloor, q / 2.5, l1).rgb, b = near ? texture(uFloor, q / 4.7).rgb : textureLod(uFloor, q / 4.7, l2).rgb;
    float cloud = remap(a.r * a.r + b.r * b.r, 0.10, 0.42, 0.72, 1.22);
    float seam = max(joint(p.x, 3.25, 0.35, max(wide, 0.0006)), joint(-p.z, 3.4, 1.2, max(wide, 0.0006)));
    if (!near || wide > 0.004) seam *= min(1.0, 0.0036 / max(wide, 0.0036));
    s.tone = mix(s.tone * mix(1.0, cloud, uFine[stuff].y), vec3(0.03), seam);
    s.rough = max(remap(a.g, 0.25, 0.85, 0.45, 1.5) * s.rough, seam);
    if (near) {
      // No slab is quite flat: what it mirrors bends a little.
      float e = 0.12;
      vec3 c = p * 1.3;
      float h = noise(c);
      s.n = normalize(n - 0.0022 * vec3(noise(c + vec3(e, 0, 0)) - h, 0.0, noise(c + vec3(0, 0, e)) - h) / e);
    }
  } else if (stuff == ${id("seat")} || stuff == ${id("slat")}) {
    vec3 a = near ? texture(uOak, at.yx / 1.4).rgb : textureLod(uOak, at.yx / 1.4, max(log2(max(wide / 1.4 * 1024.0, 1e-4)), 0.0)).rgb;
    s.tone *= a;
    s.rough *= mix(0.8, 1.25, 1.0 - a.r);
  } else if (stuff == ${id("lacquer")}) {
    if (near) {
      // Sprayed lacquer has the faintest wave.
      float e = 0.1;
      vec3 c = p * 3.0;
      float h = noise(c);
      vec3 g = vec3(noise(c + vec3(e, 0, 0)) - h, noise(c + vec3(0, e, 0)) - h, noise(c + vec3(0, 0, e)) - h) / e;
      s.n = normalize(n - 0.0011 * (g - n * dot(g, n)));
    }
  }
  return s;
}

vec3 skyAt(vec3 d) {
  float c = asin(clamp(d.y, 0.0, 1.0)), a = atan(-d.z, d.x) + 3.324;
  vec2 at = vec2(fract(atan(sin(a), -cos(a)) / (2.0 * PI) + 0.5), c / (0.5 * PI));
  // The file holds how bright the sky is finely, and its colour in steps that show in the blue: the colour is taken from round about.
  vec3 t = textureLod(uSky, at, 0.0).rgb, about = textureLod(uSky, at, 3.0).rgb, grey = vec3(0.25, 0.6, 0.15);
  t = about * dot(t, grey) / max(dot(about, grey), 0.001);
  return min(t * t * 6.0 * uSkyLit, 40.0) * uSkyTint;
}

vec3 fresnel(float f0, float c) { return vec3(f0 + (1.0 - f0) * pow(clamp(1.0 - c, 0.0, 1.0), 5.0)); }

// The little mirror a ray meets on a rough surface: chosen as often as it is seen (GGX, visible normals).
vec3 facet(vec3 v, vec3 n, float rough, vec2 r, out float weight) {
  weight = 1.0;
  if (rough < 0.002) return n;
  float a = rough * rough;
  vec3 t = normalize(abs(n.y) < 0.9 ? cross(vec3(0, 1, 0), n) : cross(vec3(1, 0, 0), n)), b = cross(n, t);
  vec3 w = vec3(dot(v, t), dot(v, b), max(dot(v, n), 1e-4)), h = normalize(vec3(a * w.xy, w.z));
  float l2 = dot(h.xy, h.xy);
  vec3 T1 = l2 > 0.0 ? vec3(-h.y, h.x, 0.0) / sqrt(l2) : vec3(1, 0, 0), T2 = cross(h, T1);
  float q = sqrt(r.x), f = 2.0 * PI * r.y, t1 = q * cos(f), t2 = q * sin(f), s = 0.5 * (1.0 + h.z);
  t2 = (1.0 - s) * sqrt(1.0 - t1 * t1) + s * t2;
  vec3 nh = t1 * T1 + t2 * T2 + sqrt(max(0.0, 1.0 - t1 * t1 - t2 * t2)) * h;
  nh = normalize(vec3(a * nh.xy, max(0.0, nh.z)));
  vec3 L = reflect(-w, nh);
  float c = max(L.z, 0.0), a2 = a * a;
  weight = c <= 0.0 ? 0.0 : 2.0 * c / (c + sqrt(a2 + (1.0 - a2) * c * c));
  return normalize(nh.x * t + nh.y * b + nh.z * n);
}

// A lamp's own face, as it is seen from a direction d (towards it).
vec3 lampSeen(int stuff, vec3 d, vec3 n) {
  if (stuff == ${id("strip")}) return uStripLit;
  // A spot's lens blinds from inside its beam; from beside it the baffle only glows.
  float straight = clamp(-dot(d, n), 0.0, 1.0);
  return uLensLit * (0.02 + smoothstep(0.80, 0.98, straight));
}
bool shines(int stuff) { return stuff == ${id("strip")} || stuff == ${id("lens")}; }
${PRESSED}`;

export const PHOTO_VERTEX = /* glsl */ `
in vec3 position;
in vec3 normal;
in vec2 at;
in vec2 light;
in vec3 disc;
in float info;
uniform mat4 projectionMatrix, viewMatrix;
centroid out vec3 vPlace;
out vec3 vNormal;
centroid out vec2 vAt;
centroid out vec2 vLight;
out vec2 vDisc;
flat out float vHole;
flat out int vStuff;
invariant gl_Position;
void main() {
  vPlace = position;
  vNormal = normal;
  vAt = at;
  vLight = light;
  vDisc = disc.xy;
  vHole = disc.z;
  vStuff = int(mod(info, 64.0) + 0.5);
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

/** How near everything is, before any of it is painted. */
export const NEAR_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vDisc;
flat in float vHole;
out vec4 outColor;
void main() {
  if (vHole >= 0.0) { float r = length(vDisc); if (r > 1.0 || r < vHole) discard; }
  outColor = vec4(1.0);
}`;

/** The camera's curve, both ways, and a work shown in its own colours whatever the lamps and the curve do. */
const CURVE = /* glsl */ `
uniform sampler3D uCurve;
uniform sampler2D uBack;
uniform mat3 uBalance, uUnbalance;
uniform float uOpen;
vec3 curve(vec3 x) {
  vec3 l = clamp((log2(max(x, 1e-6) / 0.18) + 10.0) / 16.5, 0.0, 1.0);
  return texture(uCurve, l * (31.0 / 32.0) + 0.5 / 32.0).rgb;
}
vec3 uncurve(vec3 y) {
  vec3 q = clamp(y, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0;
  return vec3(texture(uBack, vec2(q.r, 0.5)).r, texture(uBack, vec2(q.g, 0.5)).r, texture(uBack, vec2(q.b, 0.5)).r);
}
vec3 toScreen(vec3 v) { return mix(12.92 * v, 1.055 * pow(max(v, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, v)); }
// What light sends a work's own colours to the screen, only lighter or darker with the light that falls on it.
vec3 ownColour(vec3 own, vec3 L) {
  float e = dot(uBalance * L, vec3(0.2126, 0.7152, 0.0722)) * exp2(uOpen);
  vec3 want = min(toScreen(min(own, 1.0) * (1.0 - exp(-1.5 * e))), 0.965), y = want, x = uncurve(y);
  for (int i = 0; i < 3; i++) { y = clamp(y + (want - curve(x)), 0.0, 1.0); x = uncurve(y); }
  return max(uUnbalance * x, 0.0) * exp2(-uOpen);
}`;

export const PHOTO_FRAGMENT = /* glsl */ `
${PHOTO_COMMON}
${CURVE}
centroid in vec3 vPlace;
in vec3 vNormal;
centroid in vec2 vAt;
centroid in vec2 vLight;
in vec2 vDisc;
flat in float vHole;
flat in int vStuff;
out vec4 outColor;
#ifdef WORK
uniform sampler2D uPicture, uCard;   // the work, and the sheet all the plaques are on
uniform vec4 uCell;                  // where this work's plaque is on it
uniform vec2 uHalf;                  // half the work's size on the wall, its frame included
uniform vec3 uFacing;                // the way it faces
uniform float uBar, uGlassy, uWood;
uniform vec4 uSides;                 // a canvas's sides: their colour, and whether they have one
#else
uniform sampler2D uSlats;            // where the light of the passage's slats lies (rays.ts, farSlats)
uniform vec4 uLining;                // the first slat's middle, half the passage's width, its height, and how many slats there are
const float SLAT_WIDE = ${SLAT.wide.toFixed(4)}, SLAT_GAP = ${SLAT.gap.toFixed(4)}, SLAT_DEEP = ${SLAT.deep.toFixed(4)}, SLAT_NEXT = SLAT_WIDE + SLAT_GAP;
// The passage's slats where several of them meet in one dot: what they come to together, or rings would run over them as the visitor walks.
// How much of that is seen is returned; way: how the lining they make faces. L: the light on it.
float together(vec3 p, vec3 V, float wide, out vec3 sum, out vec3 L, out vec3 way) {
  bool over = p.y > uLining.z - 0.0005;
  way = over ? vec3(0.0, -1.0, 0.0) : vec3(p.x > 0.0 ? -1.0 : 1.0, 0.0, 0.0);
  float slant = abs(V.z) / max(dot(V, way), 0.02), slats = wide * sqrt(1.0 + slant * slant) / SLAT_NEXT;
  float much = uRest > 0.5 ? smoothstep(0.6, 1.0, slats) : smoothstep(0.34, 0.52, slats);
  if (much <= 0.0) return 0.0;
  int k = clamp(int(floor((p.z - uLining.x) / SLAT_NEXT + 0.5)), 0, int(uLining.w) - 1), side = over ? 6 : p.x > 0.0 ? 3 : 0;
  float along = over ? 0.5 + 0.5 * p.x / uLining.y : p.y / uLining.z;
  vec4 front = texelFetch(uSlats, ivec2(k, side), 0), flank = texelFetch(uSlats, ivec2(k, side + (V.z > 0.0 ? 2 : 1)), 0);
  L = textureLod(uLight, front.xy + front.zw * along, 0.0).rgb;
  // The further round it is seen, the more of the slats' flanks and the less of the cloth between them.
  vec3 beside = textureLod(uLight, flank.xy + flank.zw * along, 0.0).rgb;
  sum = uTone[${id("slat")}].rgb * textureLod(uOak, vec2(0.5), 12.0).rgb * (SLAT_WIDE * L + min(SLAT_DEEP * slant, SLAT_GAP) * beside) / SLAT_NEXT;
  return much;
}
#endif

void main() {
  if (vHole >= 0.0) { float r = length(vDisc); if (r > 1.0 || r < vHole) discard; }
  vec3 V = normalize(uEye - vPlace), N = normalize(vNormal);
  float far = distance(uEye, vPlace), wide = far * uDot;
  if (vStuff == ${id("pane")}) { outColor = vec4(pressed(skyAt(-V)), 1.0); return; }
  if (shines(vStuff)) { outColor = vec4(pressed(lampSeen(vStuff, -V, N)), 1.0); return; }
  Face s = surface(vStuff, vPlace, N, vAt, wide, true);
  vec3 L = textureLod(uLight, vLight, 0.0).rgb;
  vec3 sum;
  float gloss = 1.0;  // how much of what it mirrors is seen
  bool afar = false;
#ifdef WORK
  if (vStuff == ${id("work")} || vStuff == ${id("side")}) {
    vec3 own = vStuff == ${id("side")} && uSides.a > 0.5 ? uSides.rgb : texture(uPicture, clamp(vAt, 0.0, 1.0)).rgb;
    sum = ownColour(own, L);
    s.rough = uGlassy > 0.5 ? 0.0 : 0.55;
    s.f0 = uGlassy > 0.5 ? 0.0222 : 0.03;
  } else {
    if (vStuff == ${id("card")}) s.tone = texture(uCard, uCell.xy + vAt * uCell.zw).rgb;
    if (vStuff == ${id("frame")}) {
      // The grain runs along each bar, and where two bars meet on the mitre there is a hairline.
      vec2 in_ = uHalf - abs(vAt);
      bool lying = in_.y < in_.x;
      if (uWood > 0.5) {
        s.tone *= texture(uOak, (lying ? vAt.yx : vAt.xy) / 1.1 + vec2(uCell.x + (lying ? 0.37 : 0.0), 0.0)).rgb;
      }
      float mitre = abs(in_.x - in_.y) * 0.7071;
      if (dot(N, uFacing) > 0.9 && max(in_.x, in_.y) < uBar) s.tone *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, max(0.0006, wide), mitre)) * min(1.0, 0.0006 / max(wide, 0.0006));
    }
    sum = s.tone * L;
  }
#else
  sum = s.tone * L;
  bool cloth = vStuff == ${id("felt")};
  if (cloth || vStuff == ${id("slat")}) {
    vec3 whole, light, way;
    float much = together(vPlace, V, wide, whole, light, way);
    if (much > 0.0) {
      sum = mix(sum, whole, much);
      // The cloth takes its part in what the slats mirror too, or each dot of it would show.
      gloss = (cloth ? much : 1.0) * mix(1.0, SLAT_WIDE / SLAT_NEXT, cloth ? 1.0 : much);
      if (cloth || much > 0.5) { s.n = way; s.rough = uTone[${id("slat")}].a; s.f0 = uFine[${id("slat")}].x; L = light; }
      afar = true;
    }
  }
#endif
  bool plaster = vStuff == ${id("wall")} || vStuff == ${id("ceiling")};
  if (plaster) {
    // A roller's orange peel, seen close by, and the slow unevenness of a wall skimmed by hand.
    if (wide < 0.004) { vec3 c = vPlace * 420.0; sum *= 1.0 + 0.06 * uFine[vStuff].y * (noise(c) - noise(c + 0.55 * vec3(0.0, 1.0, 0.0))) * (1.0 - smoothstep(0.0012, 0.004, wide)); }
    sum *= 0.985 + 0.03 * noise(vPlace * 2.2);
  }
  // Matt paint mirrors so little, and so blurred, that it waits until the visitor stands still.
  bool shiny = afar || vStuff != ${id("gap")} && vStuff != ${id("felt")} && vStuff != ${id("card")} && vStuff != ${id("back")} && vStuff != ${id("mount")} && (!plaster || uRest > 0.5 || s.rough < 0.35);
  if (shiny && dot(V, s.n) > 0.0) {
    vec3 p = vPlace, v = V, n = s.n, through = vec3(gloss);
    float rough = s.rough, f0 = s.f0, soft = s.rough, reach = 0.0;
    vec2 shift = chance(uvec2(gl_FragCoord.xy));
    for (int k = 0; k < 3; k++) {
      vec2 r = fract(shift + mod(uFrame + 1.0, 4096.0) * vec2(0.6287067210, 0.5385972572) + float(k) * vec2(0.31, 0.67));
      float w = 1.0;
      vec3 h = uRest > 0.5 ? facet(v, n, rough, r, w) : n, d = reflect(-v, h);
      if (dot(d, n) <= 0.0) break;
      through *= fresnel(f0, max(dot(v, h), 0.0)) * w;
      if (uRest < 0.5) through *= mix(1.0, 0.75, rough);
      if (max(through.x, max(through.y, through.z)) < 0.002) break;
      Met met;
      vec3 from = p + n * 0.0006;
      if (!meets(from, d, 60.0, met)) break;
      vec3 q = from + d * met.far;
      int stuff = int(mod(met.info, 64.0) + 0.5), work = int(floor(met.info / 64.0)) - 1;
      reach += met.far;
      vec3 rad;
      // What is very bright in a dull mirror is a haze: each ray that finds it is held back, or it would stay as sparkle. So is a lamp seen in a mirror seen in a mirror.
      float most = mix(k == 0 ? 14.0 : 3.0, 1.2, smoothstep(0.05, 0.3, soft));
      // On the move there is one straight ray: a dull surface's mirror picture is let go the further away what it shows is, towards the light around.
      float lost = uRest < 0.5 && soft > 0.05 ? 1.0 - exp(-reach * soft * 7.0) : 0.0;
      vec3 around = 0.62 * min(L, vec3(0.8));
      if (stuff == ${id("pane")}) { sum += through * mix(min(skyAt(d), vec3(most)), around, lost); break; }
      vec3 fn = normalize(met.n);
      if (dot(fn, d) > 0.0) fn = -fn;
      if (shines(stuff)) { sum += through * mix(min(lampSeen(stuff, d, fn), vec3(most)), around, lost); break; }
      vec4 at = pieceDot(met.piece, 3), lit = pieceDot(met.piece, 4);
      float cone = wide + (uRest > 0.5 ? 0.0 : met.far * rough * rough * 1.6);
      Face o = surface(stuff, q, fn, at.xy + at.zw * met.st, cone, false);
      if (stuff == ${id("work")}) {
        o.tone = textureLod(uSmall, vec3(at.xy + at.zw * met.st, float(work)), max(log2(max(cone / 0.9 * float(textureSize(uSmall, 0).x), 1e-4)), 0.0)).rgb;
      }
      rad = o.tone * textureLod(uLight, lit.xy + lit.zw * met.st, 0.0).rgb;
      sum += through * mix(min(rad, vec3(most)), around, lost);
      through *= 1.0 - lost;  // the light around stands for all that would follow, too
      if (o.f0 < 0.001 || stuff == ${id("wall")} || stuff == ${id("ceiling")} || stuff == ${id("seat")} || stuff == ${id("slat")}) break;
      p = q; v = -d; n = fn; rough = o.rough; soft = max(soft, rough); f0 = o.f0;
    }
  }
  outColor = vec4(pressed(min(sum, vec3(60.0))), 1.0);
}`;

/** Stickers and lettering: flat on a wall, in the light that wall has behind them. */
export const LETTERS_VERTEX = /* glsl */ `
in vec3 position;
in vec2 uv;
#ifdef MANY
in mat4 instanceMatrix;
#endif
uniform mat4 projectionMatrix, viewMatrix, modelMatrix;
centroid out vec3 vPlace;
out vec2 vUv;
flat out vec3 vWay;
void main() {
  mat4 m = modelMatrix;
#ifdef MANY
  m = m * instanceMatrix;
#endif
  vec4 p = m * vec4(position, 1.0);
  vPlace = p.xyz;
  vUv = uv;
  vWay = normalize(mat3(m) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
export const LETTERS_FRAGMENT = /* glsl */ `
${PHOTO_COMMON}
centroid in vec3 vPlace;
in vec2 vUv;
flat in vec3 vWay;
out vec4 outColor;
uniform sampler2D uMap;
uniform vec3 uTint;
void main() {
  vec4 own = texture(uMap, vUv);
  if (own.a < 0.004) discard;
  Met met;
  vec3 L = vec3(0.4);
  if (meets(vPlace + vWay * 0.004, -vWay, 0.06, met)) {
    vec4 lit = pieceDot(met.piece, 4);
    L = textureLod(uLight, lit.xy + lit.zw * met.st, 0.0).rgb;
  }
  outColor = vec4(pressed(own.rgb * uTint * L), own.a);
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

/** One more picture into the one at rest. */
export const AVERAGE_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uNow, uBefore;
uniform float uShare;
void main() { outColor = vec4(mix(texture(uBefore, vUv).rgb, max(texture(uNow, vUv).rgb, 0.0), uShare), 1.0); }`;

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
${CURVE.replace("uniform sampler3D", "uniform highp sampler3D")}
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uStill, uMoving, uGlowA, uGlowB, uGlowC;
uniform float uMoves, uGlow, uCorners, uAspect;
${PRESSED}
void main() {
  vec3 x = uMoves >= 1.0 ? texture(uMoving, vUv).rgb : texture(uStill, vUv).rgb;
  if (uMoves > 0.0 && uMoves < 1.0) x = mix(x, texture(uMoving, vUv).rgb, uMoves);
  x = released(x);
  x = mix(x, texture(uGlowA, vUv).rgb * 0.45 + texture(uGlowB, vUv).rgb * 0.33 + texture(uGlowC, vUv).rgb * 0.22, uGlow);
  vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
  x *= 1.0 - uCorners * dot(q, q);
  vec3 o = curve(max(uBalance * x, 0.0) * exp2(uOpen));
  float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  outColor = vec4(o + d / 255.0, 1.0);
}`;
