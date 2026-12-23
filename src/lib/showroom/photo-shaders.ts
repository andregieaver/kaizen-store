// The shaders of the photoreal look (D1080). A place in the room is lit by what the tracer wrote down for it (`light-map.ts`), by what comes
// to it straight from the sun and the spots, reckoned here so that their shadows are as sharp as in a room, and a shiny one also by what a
// ray from it meets: the ray goes through the same room (`rays.ts`), so every mirror shows what is really there. At rest the rays spread as
// the surface's roughness has them and the pictures add up; on the move there is one straight ray.

import { PLAQUE } from "./options";
import { CARD, ENDS, SLAT, SPILL, STUFFS } from "./solid";
import type { Stuff } from "./solid";
import { BOX_DOTS, PIECE_DOTS, RAY_WIDTH } from "./rays";
import { LEAST, LIVE } from "./straight";

const id = (stuff: Stuff) => `${STUFFS.indexOf(stuff)}`;
const across = Math.floor(RAY_WIDTH / PIECE_DOTS);
const f = (value: number) => value.toFixed(5);

/** How large a spot's lens is, and the sun as it is seen: a half of each (`SPOT_SIZE` and the sun's angle in `trace.py`). */
const LENS = 0.028;
const SUN_DISC = 0.004625;
/** How far from straight up the picture of the sky goes. */
const SKY_WIDE = (75 * Math.PI) / 180;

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
precision highp sampler2DArray;
uniform sampler2D uBoxes, uPieces, uHung, uLight, uFloor, uOak, uSky, uSkyLow, uPlaster;
uniform sampler2DArray uSmall;       // the works, small, for what mirrors them
uniform vec4 uTone[${STUFFS.length}];  // each stuff's colour, and how rough it is
uniform vec2 uFine[${STUFFS.length}];  // how much of light it mirrors seen straight on, and its grain
uniform vec3 uStripLit, uLensLit, uSkyLit;
uniform vec3 uSunLit, uSunWay;       // the sun's light on what faces it, and the way to it
uniform vec4 uRoof[2];               // the opening in each room's ceiling: its middle, and half its size
uniform vec2 uPanes;                 // how long a pane of each is
uniform vec4 uRim;                   // how much of each side of an opening the sun does not come past: left, right, far, near
uniform vec4 uBars;                  // what the bar down its middle keeps from it, from and to, and what each bar across does
uniform vec2 uHigh;                  // how high the roof's glass lies, and the ceiling
uniform float uFrame, uRest, uDot, uHaze, uUsual;  // uUsual: the light the works hang in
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

// The first piece a ray meets, looked for in the nearer of two boxes first. any: whichever it meets will do.
bool meets(vec3 o, vec3 d, float most, bool any, out Met met) {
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
        if (any) return true;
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

float edge(float v, float soft) { return smoothstep(-soft, soft, v); }
float between(float v, vec2 at, float soft) { return edge(v - at.x, soft) * (1.0 - edge(v - at.y, soft)); }

// How much of the sun a place gets that faces n: past the well, the glazing and its bars by their measures (straight.ts, roofNumbers), and past
// all else in the room by a ray. Up in the well itself it is the ray alone that tells.
float sunAt(vec3 p, vec3 n, float wide, vec2 r) {
  float facing = dot(n, uSunWay);
  if (facing <= 0.0 || uSunLit.g <= 0.0) return 0.0;
  bool high = p.y > uHigh.y - 0.0005;
  float far = (uHigh.x - p.y) / uSunWay.y, seen = 0.0;
  vec2 q = p.xz + uSunWay.xz * far, slant = sqrt(1.0 + uSunWay.xz * uSunWay.xz / (uSunWay.y * uSunWay.y)), soft = (${f(SUN_DISC)} * far + 0.5 * wide) * slant;
  for (int i = 0; i < 2; i++) {
    vec4 roof = uRoof[i];
    vec2 at = q - roof.xy;
    if (abs(at.x) > roof.z + 0.1 || abs(at.y) > roof.w + 0.1) continue;
    if (high) { seen = 1.0; break; }
    seen = between(at.x, vec2(uRim.x - roof.z, roof.z - uRim.y), soft.x) * between(at.y, vec2(uRim.z - roof.w, roof.w - uRim.w), soft.y) * (1.0 - between(at.x, uBars.xy, soft.x));
    // The bar across that is nearest.
    float bar = floor((at.y + roof.w - 0.5 * (uBars.z + uBars.w)) / uPanes[i] + 0.5);
    if (bar > 0.5 && bar < 2.0 * roof.w / uPanes[i] - 0.5) seen *= 1.0 - between(at.y + roof.w - bar * uPanes[i], uBars.zw, soft.y);
    break;
  }
  if (seen < 0.002) return 0.0;
  // To just short of the ceiling: where that ends is reckoned above, softly, and a ray would cut it off short.
  float up = high ? far - 0.008 : (uHigh.y - p.y) / uSunWay.y - 0.02;
  if (up > 0.002) {
    vec3 d = uSunWay;
    if (uRest > 0.5) {
      vec3 a = normalize(cross(d, vec3(0.0, 1.0, 0.0))), b = cross(a, d);
      float round_ = 6.2831853 * r.y;
      d = normalize(d + ${f(SUN_DISC)} * sqrt(r.x) * (cos(round_) * a + sin(round_) * b));
    }
    Met met;
    if (meets(p + n * 0.0008, d, up, true, met)) return 0.0;
  }
  return facing * seen;
}

// How deep in a rectangle round 0 a place lies.
float within(vec2 p, vec2 size) { vec2 g = size - abs(p); return min(g.x, g.y); }

// How much of a lamp at a is seen from p past a work: past its frame and its plaque, or, from inside its frame (own), past the edge of that.
float past(vec3 p, vec3 a, int work, bool own, float wide) {
  vec4 at = texelFetch(uHung, ivec2(3, work), 0), x = texelFetch(uHung, ivec2(4, work), 0), z = texelFetch(uHung, ivec2(5, work), 0);
  vec3 X = vec3(x.x, 0.0, x.y), Z = vec3(-x.y, 0.0, x.x);
  p -= at.xyz;
  a -= at.xyz;
  p = vec3(dot(p, X), p.y, dot(p, Z));
  a = vec3(dot(a, X), a.y, dot(a, Z));
  // For each metre out from the wall the light comes so far aside, and the lamp is so wide.
  float off = max(a.z - p.z, 0.05), lamp = ${f(LENS)} / off, least = 0.5 * wide + 0.0002;
  vec2 way = (a.xy - p.xy) / off;
  if (own) {
    float up = z.y - p.z;
    if (up <= 0.0 || z.z <= 0.0 || within(p.xy, z.zw) < -0.0002) return 1.0;
    return edge(within(p.xy + way * up, z.zw), lamp * up + least);
  }
  float seen = 1.0;
  if (p.z < z.y) {
    // Where it comes past the frame's back, its face, and in between the middle of it: the deepest of those tells.
    vec2 from = vec2(max(z.x - p.z, 0.0), z.y - p.z), size = vec2(at.w, x.z), mid = clamp(-p.xy / (way + step(abs(way), vec2(1e-4)) * 2e-4), from.x, from.y);
    float deep = max(max(within(p.xy + way * from.x, size), within(p.xy + way * from.y, size)), max(within(p.xy + way * mid.x, size), within(p.xy + way * mid.y, size)));
    seen = 1.0 - edge(deep, lamp * from.y + least);
  }
  float up = ${f(CARD.thick)} - p.z;
  if (up > 0.0001) {
    vec2 card = texelFetch(uHung, ivec2(6, work), 0).xy, size = vec2(${f(PLAQUE.wide / 2)}, ${f(CARD.high / 2)});
    seen *= 1.0 - edge(max(within(p.xy - card, size), within(p.xy + way * up - card, size)), lamp * up + least);
  }
  return seen;
}

// What the spots send straight to a place that faces n. near: which of them reach the piece it is on, and which works stand close by, three to a number (straight.ts, drawnPieces).
vec3 spotsAt(vec3 p, vec3 n, vec4 near, int own, float wide) {
  ivec4 list = ivec4(near + 0.5);
  float sum = 0.0;
  for (int k = 0; k < 9; k++) {
    int i = ((list[k / 3] >> (8 * (k % 3))) & 255) - 1;
    if (i < 0) break;
    vec4 at = texelFetch(uHung, ivec2(0, i), 0);
    vec3 d = at.xyz - p;
    float far2 = dot(d, d), far = sqrt(far2), facing = dot(n, d);
    if (facing <= 0.0) continue;
    d /= far;
    vec4 aim = texelFetch(uHung, ivec2(1, i), 0), side = texelFetch(uHung, ivec2(2, i), 0);
    float z = -dot(d, aim.xyz);
    if (z < 0.1) continue;
    vec2 q = vec2(dot(d, side.xyz) / aim.w, dot(d, cross(side.xyz, aim.xyz)) / side.w) / z;
    // The beam (solid.ts, beam).
    float much = at.w * (exp2(-pow(dot(q, q), 1.25)) + ${f(SPILL)} * z * z * z * z) * facing / (far * far2);
    much -= ${f(LEAST)};
    if (much <= 0.0) continue;
    for (int j = 0; j < 3; j++) {
      int work = ((list.w >> (8 * j)) & 255) - 1;
      if (work < 0) break;
      much *= past(p, at.xyz, work, work == own, wide);
    }
    sum += much;
  }
  return sum * uLensLit;
}
bool live(int stuff) { return ${LIVE.map((stuff) => `stuff == ${STUFFS.indexOf(stuff)}`).join(" || ")}; }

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
    // Ground and polished concrete: a scan laid twice at sizes that never line up, so no tile shows, over that the sweeps of the trowel, broad
    // patches where it dried sooner or later, and sawn joints.
    vec2 q = vec2(p.x, -p.z), turned = mat2(0.829, 0.559, -0.559, 0.829) * q;
    float dots = log2(max(wide * 2048.0, 1e-4));
    vec3 a = near ? texture(uFloor, q / 2.5).rgb : textureLod(uFloor, q / 2.5, max(dots - 1.32, 0.0)).rgb, b = near ? texture(uFloor, q / 4.7).rgb : textureLod(uFloor, q / 4.7, max(dots - 2.23, 0.0)).rgb;
    float sweep = (near ? texture(uFloor, turned / 6.3, 1.0).b : textureLod(uFloor, turned / 6.3, max(dots - 1.66, 1.0)).b) - 0.5;
    float patch_ = noise(vec3(turned * 0.55, 3.0)) + 0.5 * noise(vec3(turned * 1.7, 9.0)) + 0.3 * noise(vec3(q * 4.3, 5.0)) - 0.9;
    float cloud = remap(a.r * a.r + b.r * b.r, 0.10, 0.42, 0.72, 1.22) * (1.0 + 0.13 * sweep + 0.26 * patch_);
    float seam = max(joint(p.x, 3.25, 0.35, max(wide, 0.0006)), joint(-p.z, 3.4, 1.2, max(wide, 0.0006)));
    if (!near || wide > 0.004) seam *= min(1.0, 0.0036 / max(wide, 0.0036));
    s.tone = mix(s.tone * mix(1.0, cloud, uFine[stuff].y), vec3(0.03), seam);
    s.rough = max(remap(a.g, 0.25, 0.85, 0.45, 1.5) * s.rough * (1.0 - 0.3 * sweep - 0.4 * patch_), seam);
    if (near) {
      // No slab is quite flat: what it mirrors bends a little.
      float e = 0.12;
      vec3 c = p * 1.3;
      float h = noise(c);
      s.n = normalize(n - 0.0022 * vec3(noise(c + vec3(e, 0, 0)) - h, 0.0, noise(c + vec3(0, 0, e)) - h) / e);
    }
  } else if (stuff == ${id("wall")} || stuff == ${id("ceiling")}) {
    // Paint put on with a roller, seen close by, and a wall skimmed by hand, which is nowhere quite flat: only light that comes along it shows that.
    if (near) {
      vec2 q = abs(n.y) > 0.5 ? p.xz : vec2(dot(p, vec3(n.z, 0.0, -n.x)), p.y);
      vec2 close = texture(uPlaster, q / 0.61).rg - 0.5, broad = texture(uPlaster, q.yx / 5.3).rg - 0.5;
      vec2 lean = uFine[stuff].y * (0.125 * close + (abs(n.y) > 0.5 ? 0.012 : 0.035) * broad);
      vec3 a = abs(n.y) > 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(n.z, 0.0, -n.x), b = abs(n.y) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
      s.n = normalize(n - lean.x * a - lean.y * b);
      s.tone *= 1.0 - 0.06 * uFine[stuff].y * close.y;
    }
    s.tone *= 0.982 + 0.036 * noise(p * 1.7);
  } else if (stuff == ${id("frame")}) {
    // Oak bars seen in a mirror; those looked at are told where each bar's grain runs (main).
    if (!near && uTone[stuff].r > 0.99) s.tone *= textureLod(uOak, at.xy / 1.1, max(log2(max(wide / 1.1 * 1024.0, 1e-4)), 2.0)).rgb;
  } else if (stuff == ${id("plate")}) {
    float kind = floor(at.x / 10.0 + 0.5);
    vec2 q = at - vec2(10.0 * kind, 0.0);
    float blur = max(0.0007, wide);
    if (kind == 1.0) {
      // Two sockets, each a round well with its two holes.
      q.x = abs(q.x) - 0.0355;
      float well = length(q);
      s.tone *= 1.0 - 0.35 * between(well, vec2(0.0195, 0.0215), blur) - (0.10 + 0.22 * smoothstep(-0.02, 0.02, q.y)) * (1.0 - edge(well - 0.0195, blur));
      s.tone *= 1.0 - 0.9 * (1.0 - edge(length(vec2(abs(q.x) - 0.0095, q.y)) - 0.0026, blur));
      s.tone *= 1.0 - 0.3 * (1.0 - edge(abs(at.x - 10.0) - 0.0004, blur));
    } else if (kind == 2.0) {
      // A switch: its rocker stands in a frame.
      float rocker = within(q, vec2(0.0275));
      s.tone *= 1.0 - 0.45 * between(rocker, vec2(-0.0009, 0.0), blur);
      if (rocker > 0.0) s.n = normalize(n + vec3(0.0, 0.05, 0.0));
    } else if (kind == 3.0) {
      // A small window with dark figures.
      float glass = within(q - vec2(0.0, 0.018), vec2(0.022, 0.013));
      s.tone *= mix(1.0, 0.55, edge(glass, blur));
      s.tone *= 1.0 - 0.6 * edge(glass - 0.004, blur) * step(0.5, fract(q.x * 210.0)) * step(abs(q.y - 0.018), 0.005);
    }
  } else if (stuff == ${id("slat")}) {
    vec3 a = near ? texture(uOak, at.yx / 1.4).rgb : textureLod(uOak, at.yx / 1.4, max(log2(max(wide / 1.4 * 1024.0, 1e-4)), 0.0)).rgb;
    s.tone *= a;
    s.rough *= mix(0.8, 1.25, 1.0 - a.r);
  } else if (stuff == ${id("seat")}) {
    // A board glued up of staves, each from a place of its own in the scan and a little lighter or darker than the next.
    bool end = at.x > ${f(ENDS / 2)};
    float over = end ? at.x - ${f(ENDS)} : at.y, stave = floor(over / 0.07), one = speck(vec3(stave, 3.0, 7.0)), two = speck(vec3(stave, 5.0, 1.0));
    float seam = min(over - stave * 0.07, (stave + 1.0) * 0.07 - over);
    vec3 a;
    if (end) {
      // Cut across: the years' rings, round a middle well under the board or over it, and nothing of the grain.
      vec2 c = vec2(over - (stave + 0.2 + 0.6 * one) * 0.07, at.y + (two > 0.5 ? 0.07 : -0.25) + 0.05 * one);
      float ring = length(c) * (330.0 + 120.0 * two) + 0.6 * noise(vec3(at * 60.0, stave)), sharp = 1.0 - smoothstep(0.0006, 0.002, wide);
      a = vec3(0.30, 0.195, 0.108) * (1.0 + sharp * (0.35 * (fract(ring) - 0.5) + 0.25 * (noise(vec3(at * 1500.0, 2.0)) - 0.5)));
    } else {
      vec2 q = vec2(at.y + 0.31 * floor(one * 7.0), at.x + 1.3 * two) / 1.4;
      a = near ? textureGrad(uOak, q, dFdx(at.yx) / 1.4, dFdy(at.yx) / 1.4).rgb : textureLod(uOak, q, max(log2(max(wide / 1.4 * 1024.0, 1e-4)), 0.0)).rgb;
    }
    s.tone *= a * (0.9 + 0.2 * one) * (1.0 - 0.45 * (1.0 - smoothstep(0.0, max(0.0005, wide), seam)) * min(1.0, 0.0005 / max(wide, 0.0005)));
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

// The sky as a photograph has it, seen from below: a disc round the point straight up. A small picture holds it smoothly, in stops, and a large one what every dot is off from that, so a clear blue has no steps.
vec3 skyAt(vec3 d) {
  vec2 at = 0.5 + 0.5 * d.xz / max(length(d.xz), 1e-5) * min(acos(clamp(d.y, 0.0, 1.0)) / ${f(SKY_WIDE)}, 1.0);
  vec3 off = textureLod(uSky, vec2(at.x, 1.0 - at.y), 0.0).rgb * 2.0 - 1.0;
  vec3 t = exp2(textureLod(uSkyLow, at, 0.0).rgb + off / max(1.0 - abs(off), 0.004));
  return mix(t, vec3(0.98, 1.0, 1.02) * dot(t, vec3(0.2126, 0.7152, 0.0722)), uHaze) * uSkyLit;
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
  if (stuff == ${id("strip")}) return min(uStripLit, vec3(60.0));
  // A spot's lens: as bright from inside its beam as nothing else in the room, and from beside it still far brighter than any wall.
  float straight = clamp(-dot(d, n), 0.0, 1.0);
  return min(uLensLit * (90.0 * straight * straight * straight + 4000.0 * smoothstep(0.90, 0.99, straight)), vec3(120.0));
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
in vec4 near;
in vec2 size;
uniform mat4 projectionMatrix, viewMatrix;
centroid out vec3 vPlace;
out vec3 vNormal;
centroid out vec2 vAt;
centroid out vec2 vLight;
out vec2 vDisc;
flat out float vHole;
flat out int vStuff;
flat out vec4 vNear;
flat out vec2 vSize;
invariant gl_Position;
void main() {
  vPlace = position;
  vNormal = normal;
  vAt = at;
  vLight = light;
  vDisc = disc.xy;
  vHole = disc.z;
  vStuff = int(mod(info, 64.0) + 0.5);
  vNear = near;
  vSize = size;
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

/**
 * The camera: its white, how far it is open, and its curve, both ways. Each colour goes along the curve by itself, as in a camera, so what is
 * too bright for it turns to white by way of yellow or pale blue; a little of each is mixed into the others first, or a lamp of one pure
 * colour would never burn out. And a work in its own colours: lighter and darker with the light on it, as all beside it, but never of another hue.
 */
const CURVE = /* glsl */ `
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
flat in vec4 vNear;
flat in vec2 vSize;
out vec4 outColor;
#ifdef WORK
uniform int uWork;                   // its place in the plan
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
  if (shines(vStuff)) { outColor = vec4(pressed(lampSeen(vStuff, -V, N)), 1.0); return; }
  bool pane = vStuff == ${id("pane")};
  Face s = surface(vStuff, vPlace, N, vAt, wide, true);
  vec2 shift = chance(uvec2(gl_FragCoord.xy)), turn = fract(shift.yx + mod(uFrame + 1.0, 4096.0) * vec2(0.7548776662, 0.5698402910));
  vec3 L = pane ? vec3(0.0) : textureLod(uLight, vLight, 0.0).rgb;
  vec3 sum;
  float gloss = 1.0;  // how much of what it mirrors is seen
  bool afar = false;
  int own = -1;
#ifdef WORK
  bool picture = vStuff == ${id("work")} || vStuff == ${id("side")};
  if (picture || vStuff == ${id("frame")} || vStuff == ${id("mount")}) own = uWork;
  if (vStuff == ${id("frame")}) {
    // The edges of a bar are taken off a little: there it turns from the way its face looks to the way its side does.
    vec2 in_ = uHalf - abs(vAt);
    float out_ = min(in_.x, in_.y), edge_ = min(out_, uBar - out_), reach = max(0.0009, wide);
    if (dot(N, uFacing) > 0.9 && out_ < uBar) {
      vec3 X = vec3(uFacing.z, 0.0, -uFacing.x), aside = in_.x < in_.y ? X * sign(vAt.x) : vec3(0.0, sign(vAt.y), 0.0);
      if (out_ > 0.5 * uBar) aside = -aside;
      s.n = normalize(s.n + aside * 1.1 * (1.0 - smoothstep(0.0, reach, edge_)) * min(1.0, 0.0011 / reach));
    }
  }
  if (vStuff == ${id("work")} && uGlassy < 0.5) {
    // A canvas: cloth on a stretcher is never quite flat, and seen close by it shows its threads, over one and under the next.
    vec3 X = vec3(uFacing.z, 0.0, -uFacing.x);
    vec2 q = (vAt - 0.5) * 2.0 * uHalf, lean = 0.05 * (texture(uPlaster, q / 2.3 + 0.17 * float(uWork)).rg - 0.5);
    vec2 thread = q / 0.00085, over = fract(thread) - 0.5;
    float near = 1.0 - smoothstep(0.00028, 0.0006, wide);
    if (near > 0.0) lean += near * (mod(floor(thread.x) + floor(thread.y), 2.0) < 0.5 ? vec2(0.55, 0.2) : vec2(0.2, 0.55)) * over;
    s.n = normalize(s.n + X * lean.x + vec3(0.0, lean.y, 0.0));
  }
#else
  if (vStuff == ${id("seat")} || vStuff == ${id("steel")} || vStuff == ${id("plate")} && vHole < 0.0) {
    // So are those of a bench and of what is screwed to a wall.
    vec2 in_ = (1.0 - abs(vDisc)) * 0.5 * vSize;
    float round_ = vStuff == ${id("seat")} ? 0.0028 : 0.0014, reach = max(round_, wide);
    vec3 U = normalize(cross(abs(N.y) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), N)), W = cross(N, U);
    // Which of the two the piece's first edge runs along is told by how its place changes over the screen.
    vec3 along = normalize(dFdx(vPlace) * dFdx(vDisc.x) + dFdy(vPlace) * dFdy(vDisc.x) + 1e-9 * U);
    bool first = abs(dot(along, U)) > abs(dot(along, W));
    vec3 a = first ? U * sign(dot(along, U)) : W * sign(dot(along, W)), b = cross(N, a);
    b *= sign(dot(b, dFdx(vPlace) * dFdx(vDisc.y) + dFdy(vPlace) * dFdy(vDisc.y)) + 1e-12);
    vec2 off = (1.0 - smoothstep(vec2(0.0), vec2(reach), in_)) * step(vec2(0.02), vSize) * min(1.0, 1.2 * round_ / reach);
    s.n = normalize(s.n + a * sign(vDisc.x) * off.x + b * sign(vDisc.y) * off.y);
  }
#endif
  if (!pane) {
    L += uSunLit * sunAt(vPlace, s.n, wide, turn);
    if (live(vStuff)) L += spotsAt(vPlace, s.n, vNear, own, wide);
  }
#ifdef WORK
  if (picture) {
    vec3 mine = vStuff == ${id("side")} && uSides.a > 0.5 ? uSides.rgb : texture(uPicture, clamp(vAt, 0.0, 1.0)).rgb;
    sum = ownColour(mine, L);
    s.rough = uGlassy > 0.5 ? 0.0 : 0.55;
    s.f0 = uGlassy > 0.5 ? 0.011 : 0.03;
  } else {
    if (vStuff == ${id("card")}) s.tone = 0.9 * texture(uCard, uCell.xy + vAt * uCell.zw).rgb;
    if (vStuff == ${id("frame")}) {
      // The grain runs along each bar, and where two bars meet on the mitre there is a hairline.
      vec2 in_ = uHalf - abs(vAt);
      bool lying = in_.y < in_.x;
      if (uWood > 0.5) {
        s.tone *= texture(uOak, (lying ? vAt.yx : vAt.xy) / 1.1 + vec2(uCell.x + (lying ? 0.37 : 0.0), 0.0)).rgb;
      }
      float mitre = abs(in_.x - in_.y) * 0.7071;
      if (dot(N, uFacing) > 0.9 && max(in_.x, in_.y) < uBar) s.tone *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, max(0.0005, wide), mitre)) * min(1.0, 0.0006 / max(wide, 0.0006));
    }
    sum = s.tone * L;
  }
#else
  sum = pane ? skyAt(-V) : s.tone * L;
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
  if (pane) {
    // Seen from a lit room at night, the glass in the roof is a mirror: two panes of it, each with two sides.
    s.f0 = 0.13;
    s.rough = 0.0;
    s.n = N;
  }
#endif
  bool plaster = vStuff == ${id("wall")} || vStuff == ${id("ceiling")};
  // Matt paint mirrors so little, and so blurred, that it waits until the visitor stands still.
  bool shiny = afar || vStuff != ${id("gap")} && vStuff != ${id("felt")} && vStuff != ${id("card")} && vStuff != ${id("back")} && vStuff != ${id("mount")} && vStuff != ${id("slot")} && (!plaster || uRest > 0.5 || s.rough < 0.35) && (!pane || uSkyLit.g < 0.2 * uUsual);
  if (shiny && dot(V, s.n) > 0.0) {
    vec3 p = vPlace, v = V, n = s.n, through = vec3(gloss);
    float rough = s.rough, f0 = s.f0, soft = s.rough, reach = 0.0;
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
      if (!meets(from, d, 60.0, false, met)) break;
      vec3 q = from + d * met.far;
      int stuff = int(mod(met.info, 64.0) + 0.5), work = int(floor(met.info / 64.0)) - 1;
      reach += met.far;
      vec3 rad;
      // What is very bright in a dull mirror is a haze: each ray that finds it is held back, or it would stay as sparkle. So is a lamp seen in a mirror seen in a mirror.
      float most = uUsual * mix(k == 0 ? 60.0 : 6.0, 2.0, smoothstep(0.02, 0.3, soft));
      // On the move there is one straight ray: a dull surface's mirror picture is let go the further away what it shows is, towards the light around.
      float lost = uRest < 0.5 && soft > 0.05 ? 1.0 - exp(-reach * soft * 7.0) : 0.0;
      vec3 around = 0.62 * min(L, vec3(uUsual));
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
      vec3 light = textureLod(uLight, lit.xy + lit.zw * met.st, 0.0).rgb + uSunLit * sunAt(q, fn, cone, fract(turn + 0.37));
      if (live(stuff)) light += spotsAt(q, fn, pieceDot(met.piece, 5), stuff == ${id("card")} || stuff == ${id("plate")} ? -1 : work, cone);
      rad = o.tone * light;
      sum += through * mix(min(rad, vec3(most)), around, lost);
      through *= 1.0 - lost;  // the light around stands for all that would follow, too
      if (o.f0 < 0.001 || stuff == ${id("wall")} || stuff == ${id("ceiling")} || stuff == ${id("seat")} || stuff == ${id("slat")} || stuff == ${id("plate")}) break;
      p = q; v = -d; n = fn; rough = o.rough; soft = max(soft, rough); f0 = o.f0;
    }
  }
  outColor = vec4(pressed(min(sum, vec3(200.0))), 1.0);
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
  vec3 L = vec3(0.6 * uUsual);
  float wide = distance(uEye, vPlace) * uDot;
  if (meets(vPlace + vWay * 0.004, -vWay, 0.06, false, met)) {
    vec4 lit = pieceDot(met.piece, 4);
    L = textureLod(uLight, lit.xy + lit.zw * met.st, 0.0).rgb + spotsAt(vPlace, vWay, pieceDot(met.piece, 5), -1, wide);
  }
  L += uSunLit * sunAt(vPlace, vWay, wide, vec2(0.0));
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
${PRESSED}
void main() {
  vec3 x = uMoves >= 1.0 ? texture(uMoving, vUv).rgb : texture(uStill, vUv).rgb;
  if (uMoves > 0.0 && uMoves < 1.0) x = mix(x, texture(uMoving, vUv).rgb, uMoves);
  x = released(x);
  x = mix(x, texture(uGlowA, vUv).rgb * 0.45 + texture(uGlowB, vUv).rgb * 0.33 + texture(uGlowC, vUv).rgb * 0.22, uGlow);
  vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
  x *= 1.0 - uCorners * dot(q, q);
  vec3 o = toScreen(shown(x));
  float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  outColor = vec4(o + d / 255.0, 1.0);
}`;
