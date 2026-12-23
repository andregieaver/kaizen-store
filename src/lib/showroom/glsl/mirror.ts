// A mirror floor and a mirror ceiling (D1080): plates of silvered glass laid edge to edge. Part of `photo-shaders.ts`: a ray that meets one goes
// on from there, a little weaker, and what is told here is all that sets a real one apart from none at all: no plate lies quite true or is quite
// flat, there is a hairline between two of them, and some dust on every one.

import { f, id } from "./words";

/** How large the plates are, in metres: on the floor as they are sold, and smaller ones overhead, where somebody has to hold them up. */
export const PLATES = { floor: [1.25, 2.5], ceiling: [1.25, 1.25] } as const;
/** How far out of true a plate lies at most, as a slope (0.0006 is three hundredths of a degree), and how much it waves. */
const LEAN = { floor: 0.0007, ceiling: 0.0011 };
const WAVE = 0.00032;
/** Half the joint between two plates, in metres. */
const JOINT = 0.0011;
/** How often a ray goes on in a room without a mirror, and in one with a mirror: between two of them it would never end. */
export const BOUNCES = { plain: 3, mirror: 7 };

export const MIRROR = /* glsl */ `
uniform vec4 uMirror[2];             // the mirror floor and the mirror ceiling: what each leaves of the light, and whether it is there
uniform int uBounces;                // how often a ray may go on

// Which mirror a piece is: 0 the floor, 1 the ceiling itself (not the wells in it, nor the ledge under it), or -1.
int mirrorOf(int stuff, vec3 p, vec3 n) {
  if (stuff == ${id("floor")}) return uMirror[0].a > 0.5 ? 0 : -1;
  return stuff == ${id("ceiling")} && uMirror[1].a > 0.5 && n.y < -0.5 && p.y > uHigh.y - 0.002 ? 1 : -1;
}
struct Plate { vec3 n; vec3 leaves; float dust; };
// How much of a dot that covers so much of a line's surroundings the line itself takes: to is how far off it is.
vec2 onLine(vec2 to, float half_, vec2 foot) { return clamp((min(to + 0.5 * foot, vec2(half_)) - max(to - 0.5 * foot, vec2(-half_))) / foot, 0.0, 1.0); }
// What lies on a mirror, as a share of the light that falls on it: dust that is a little thicker here than there, and the arcs left by the
// cloth it was wiped with. Nothing of it is seen but where a lamp or the sun shines on it.
float dustOn(vec2 q, float wide) {
  float much = 0.0012 + 0.0032 * noise(vec3(q * 0.8, 2.0)) * noise(vec3(q * 3.7, 4.0));
  for (int i = 0; i < 2; i++) {
    vec2 at = q / 1.7 + 0.5 * float(i), one = floor(at), c = at - one - 0.5 + 0.16 * (vec2(speck(vec3(one, 11.0 + float(i))), speck(vec3(one, 13.0 + float(i)))) - 0.5);
    float r = 1.7 * length(c), turned = atan(c.y, c.x), from = 6.2831853 * speck(vec3(one, 17.0 + float(i)));
    float arm = smoothstep(0.30, 0.36, r) * (1.0 - smoothstep(0.56, 0.66, r)) * smoothstep(0.1, 0.8, cos(turned - from));
    if (arm > 0.0) much += 0.0045 * arm * smoothstep(0.35, 0.95, noise(vec3(r * 62.0, 2.3 * cos(turned - from), 5.0 + one.x * 3.0 + one.y)));
  }
  float grains = 1.0 - smoothstep(0.0012, 0.0035, wide);
  if (grains > 0.0) much += grains * 0.05 * step(0.9965, speck(vec3(q * 420.0, 1.0)));
  return much;
}
// A place on a mirror. c: how straight it is looked at. foot: how much of it a dot covers each way. near: it is looked at, not met by a ray.
Plate plateOf(int mirror, vec3 p, vec3 n, float c, vec2 foot, bool near) {
  vec2 plate = mirror == 0 ? vec2(${PLATES.floor.map(f).join(", ")}) : vec2(${PLATES.ceiling.map(f).join(", ")}), q = p.xz + (mirror == 0 ? vec2(0.0, 0.55) : vec2(0.625));
  vec2 one = floor(q / plate), on = q - one * plate, to = min(on, plate - on);
  float seed = 23.0 + 10.0 * float(mirror);
  vec2 lean = (vec2(speck(vec3(one, seed)), speck(vec3(one, seed + 1.0))) - 0.5) * (mirror == 0 ? ${f(2 * LEAN.floor)} : ${f(2 * LEAN.ceiling)});
  if (near) {
    // Rolled and polished, it waves by less than a hair; along its edges it falls away a little.
    float e = 0.05;
    vec3 w = vec3(p.xz * 2.3, 3.0 + one.x * 5.0 + one.y * 17.0);
    float h = noise(w);
    lean += ${WAVE.toFixed(6)} * vec2(noise(w + vec3(e, 0.0, 0.0)) - h, noise(w + vec3(0.0, e, 0.0)) - h) / e;
    lean += 0.0016 * sign(on - 0.5 * plate) * exp(-to / 0.011);
  }
  vec2 line = onLine(to, ${f(JOINT)}, max(foot, vec2(1e-5)));
  float joint = max(line.x, line.y);
  // Seen along it, silver leaves nearly all.
  vec3 leaves = mix(uMirror[mirror].rgb, vec3(1.0), 0.7 * pow(1.0 - clamp(c, 0.0, 1.0), 5.0)) * (1.0 - 0.96 * joint);
  float dust = near ? dustOn(p.xz, max(foot.x, foot.y)) : 0.002;
  return Plate(normalize(n + vec3(lean.x, 0.0, lean.y)), leaves * (1.0 - dust), dust + 0.02 * joint);
}
// The sun by way of a mirror floor: it comes up from there as from a sun as far under the floor as the real one is over it. What is asked is
// whether the place on the floor it comes from has the sun, and whether anything stands between. Where the plates wave the light gathers and
// thins, and their joints throw lines of shadow.
float sunBack(vec3 p, vec3 n, float wide, vec2 r) {
  vec3 d = vec3(uSunWay.x, -uSunWay.y, uSunWay.z);
  float facing = dot(n, d);
  if (uMirror[0].a < 0.5 || uSunLit.g <= 0.0 || facing <= 0.0 || p.y < 0.002) return 0.0;
  float far = p.y / uSunWay.y;
  vec3 q = vec3(p.x + d.x * far, 0.0, p.z + d.z * far);
  float blur = wide + ${f(2 * 0.004625)} * far, seen = sunAt(q, vec3(0.0, 1.0, 0.0), blur, r) / uSunWay.y;
  if (seen < 0.002) return 0.0;
  Met met;
  if (meets(p + n * 0.0008, d, far - 0.004, true, met)) return 0.0;
  vec2 plate = vec2(${PLATES.floor.map(f).join(", ")}), on = mod(q.xz + vec2(0.0, 0.55), plate);
  vec2 line = onLine(min(on, plate - on), ${f(1.6 * JOINT)}, vec2(1.4 * blur));
  float waves = noise(vec3(q.xz * 3.1, 8.0)) + 0.6 * noise(vec3(q.xz * 7.7, 9.0)) - 0.8;
  return facing * seen * (1.0 - 0.9 * max(line.x, line.y)) * (1.0 + 0.32 * min(far / 3.0, 1.0) * waves);
}
`;
