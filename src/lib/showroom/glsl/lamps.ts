// The lamps as they are seen, and as dull surfaces mirror them (D1080). Part of `photo-shaders.ts`.

import { BEAM, LENS } from "./straight";
import { f, id } from "./words";

export const LAMPS = /* glsl */ `
// What a dull surface sends on along v of light that comes along l, the slant it falls at counted in (GGX, as facet() has it).
float sheen(vec3 v, vec3 l, vec3 n, float a, float f0) {
  float c = dot(n, l), cv = max(dot(n, v), 1e-3);
  if (c <= 0.0) return 0.0;
  vec3 h = normalize(v + l);
  float a2 = a * a, ch = max(dot(n, h), 0.0), d = ch * ch * (a2 - 1.0) + 1.0;
  float seen = (cv + sqrt(a2 + (1.0 - a2) * cv * cv)) * (c + sqrt(a2 + (1.0 - a2) * c * c));
  return fresnel(f0, max(dot(v, h), 0.0)).x * a2 * c / (PI * d * d * seen);
}
// How much of a lamp mirrored in a dull surface is reckoned (gleam), so far off; what is left of it the rays have to find.
float reckoned(float rough, float far) { return smoothstep(0.06, 0.12, rough) * (1.0 - smoothstep(0.36, 0.46, rough)) * smoothstep(0.08, 0.2, far); }
// How much of lamp or lit strip i a dull surface sends on along v, were nothing in between. It is asked at one place, r: on a lens anywhere
// (spread) or its middle, on a strip most often where the surface mirrors it most. d: from p to that place; lit: how bright it is there.
float asked(int i, vec3 p, vec3 v, vec3 n, vec3 back, float rough, float f0, vec2 r, bool spread, out vec3 d, out vec3 lit) {
  float a = rough * rough, much;
  vec4 at = texelFetch(uHung, ivec2(0, i), 0), one = texelFetch(uHung, ivec2(1, i), 0), two = texelFetch(uHung, ivec2(2, i), 0);
  if (i < uMany.x) {
    vec3 up = cross(two.xyz, one.xyz);
    float turned = 6.2831853 * r.y;
    lit = uLensLit;
    d = at.xyz - p + (spread ? ${f(LENS)} * sqrt(r.x) * (cos(turned) * two.xyz + sin(turned) * up) : vec3(0.0));
    float far2 = dot(d, d), far = sqrt(far2);
    vec3 w = d / far;
    float z = -dot(w, one.xyz);
    if (z <= 0.0 || at.w <= 0.0) return 0.0;
    vec2 q = vec2(dot(w, two.xyz) / one.w, dot(w, up) / two.w) / z;
    much = PI * at.w * ${BEAM} / far2 * reckoned(rough, far);
  } else {
    // Where along it: near the place the ray straight back from the surface passes it, and as far about that as the surface spreads its mirror.
    float reach = length(one.xyz);
    vec3 run = one.xyz / reach, w = p - at.xyz;
    float b = dot(back, run), t = (dot(run, w) - b * dot(back, w)) / max(1.0 - b * b, 1e-3);
    if (t * b < dot(back, w)) t = dot(run, w);
    t = clamp(t, -reach, reach);
    vec3 q = at.xyz + t * run - p;
    float far = length(q), aside = length(q - back * max(dot(q, back), 0.0)), wide = sqrt(aside * aside + 4.0 * a * a * far * far) + 1e-4;
    float from = atan((-reach - t) / wide), to = atan((reach - t) / wide), x = wide * tan(mix(from, to, r.y));
    lit = min(uStripLit, vec3(60.0));
    d = q + x * run;
    float far2 = dot(d, d);
    much = at.w * abs(dot(two.xyz, d)) / (far2 * sqrt(far2)) * (to - from) * (wide * wide + x * x) / wide * reckoned(rough, sqrt(far2));
  }
  return much * sheen(v, normalize(d), n, a, f0) * lit.g;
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
  if (stuff == ${id("strip")}) return min(uStripLit, vec3(60.0));
  // A spot's lens: as bright from inside its beam as nothing else in the room, and from beside it still far brighter than any wall.
  float straight = clamp(-dot(d, n), 0.0, 1.0);
  return min(uLensLit * (90.0 * straight * straight * straight + 4000.0 * smoothstep(0.90, 0.99, straight)), vec3(120.0));
}
bool shines(int stuff) { return stuff == ${id("strip")} || stuff == ${id("lens")}; }
`;
