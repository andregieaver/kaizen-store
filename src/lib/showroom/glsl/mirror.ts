// A mirror floor and a mirror ceiling (D1080): plates of silvered glass laid edge to edge. Part of `photo-shaders.ts`: a ray that meets one goes
// on from there, a little weaker, and what is told here is all that sets a real one apart from none at all: no plate lies quite true or is quite
// flat, there is a hairline between two of them, and some dust on every one.

import { SKY_IN_MIRROR } from "./sky";
import { SUN_DISC } from "./straight";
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

/** What a room without a mirror has of this is told at its end: nothing, so its programs are no longer than they were. */
export const MIRROR = /* glsl */ `
struct Plate { vec3 n; vec3 leaves; float dust; };
#ifdef MIRRORS
uniform vec4 uMirror[2];             // the mirror floor and the mirror ceiling: what each leaves of the light, and whether it is there
const int GOES = ${BOUNCES.mirror};  // how often a ray may go on

${SKY_IN_MIRROR}
// The sky by way of a mirror: with its clouds, and past the two panes of the roof (sky.ts, PANE_FRAGMENT).
vec3 skySeen(vec3 d) {
  if (uSunLit.g <= 0.0) return eveSky(d);
  float past = pow(1.0 - 0.96 * pow(1.0 - min(abs(d.y), 1.0), 5.0), 4.0);
  return daySky(d) * uBare * past + 0.7 * (1.0 - past) * uUsual;
}

#ifdef GARDEN
#if defined(WORK) || defined(DULL)
vec3 gardenSeen(vec3 p, vec3 d, int by) { return gardenAt(p, d, uDot); }
#else
uniform sampler2D uGardenIn;         // the garden as an eye behind the mirror sees it, for the floor and for the ceiling (photo-garden.ts)
uniform mat4 uGardenSees[2];         // where in it a place is
uniform vec2 uGardenEnd;             // and how much of it is drawn: nothing on a phone, on the move
// The garden along a ray that a mirror sent out of the room at p. by: the mirror, if it was one alone.
vec3 gardenSeen(vec3 p, vec3 d, int by) {
  if (by > 1 || uGardenEnd.x <= 0.0) return gardenAt(p, d, uDot);
  // What stands far off is seen where its direction is: so the plates' lean and waves show in it.
  vec4 at = uGardenSees[by] * vec4(p + 40.0 * d, 1.0);
  return outdoors(textureLod(uGardenIn, clamp(at.xy / at.w, vec2(0.0), uGardenEnd), 0.0).rgb, uGardenLit);
}
#endif
#endif
// Which mirror a piece is: 0 the floor, 1 the ceiling itself (not the wells in it, nor the ledge under it), or -1.
int mirrorOf(int stuff, vec3 p, vec3 n) {
  if (stuff == ${id("floor")}) return uMirror[0].a > 0.5 ? 0 : -1;
  return stuff == ${id("ceiling")} && uMirror[1].a > 0.5 && n.y < -0.5 && p.y > uHigh.y - 0.002 ? 1 : -1;
}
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
    if (arm <= 0.0) continue;
    // Many fine streaks, no two alike, that run into one another further off.
    float streaks = smoothstep(0.35, 0.95, 0.6 * noise(vec3(r * 62.0, 2.3 * cos(turned - from), 5.0 + one.x * 3.0 + one.y)) + 0.4 * noise(vec3(r * 171.0, 3.1 * cos(turned - from), 9.0 + one.y * 3.0 + one.x)));
    much += 0.0045 * arm * mix(streaks, 0.2, smoothstep(0.003, 0.011, wide));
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
// On the move a dot has one ray, and what a mirror shows has no other smoothing of its edges. So a ray that meets a piece less than a dot from
// where that piece ends lets the rest of the dot go by. Told here: how far inside the piece it lies, in dots and 1 at most, and in past a place
// half a dot beyond the edge. one: how wide a dot is there.
float insideOf(Met met, vec3 q, vec3 d, float one, out vec3 past) {
  vec4 u = pieceDot(met.piece, 1), v = pieceDot(met.piece, 2);
  past = q;
  if (u.w >= 0.0) return 1.0;
  float a = length(u.xyz), b = length(v.xyz);
  vec3 U = u.xyz / a, W = v.xyz / b, x = cross(d, W), y = cross(d, U);
  // Both edges as far off as they are seen, for whoever looks along the piece.
  vec2 in_ = min(met.st, 1.0 - met.st) / vec2(a, b), slant = max(abs(vec2(dot(U, x), dot(W, y))) / max(vec2(length(x), length(y)), vec2(1e-4)), vec2(0.1)), off = in_ * slant / one;
  if (off.x < off.y) past += U * (met.st.x < 0.5 ? -1.0 : 1.0) * (in_.x + 0.5 * one / slant.x);
  else past += W * (met.st.y < 0.5 ? -1.0 : 1.0) * (in_.y + 0.5 * one / slant.y);
  // What is hardly wider than a dot would all but vanish: there it is reckoned as further in.
  off /= min(0.35 * slant / (vec2(a, b) * one), vec2(1.0));
  return min(min(off.x, off.y), 1.0);
}
// How much of the sun the roof lets in to a place, whatever else stands in the room (as sunAt has it), and how far up a ray has to be clear.
float roofLets(vec3 p, float wide, out float up) {
  bool high = p.y > uHigh.y - 0.0005;
  float far = (uHigh.x - p.y) / uSunWay.y;
  up = high ? far - 0.008 : (uHigh.y - p.y) / uSunWay.y - 0.02;
  vec2 q = p.xz + uSunWay.xz * far, slant = sqrt(1.0 + uSunWay.xz * uSunWay.xz / (uSunWay.y * uSunWay.y)), soft = (${f(SUN_DISC)} * far + 0.5 * wide) * slant;
  for (int i = 0; i < 2; i++) {
    vec4 roof = uRoof[i];
    vec2 at = q - roof.xy;
    if (abs(at.x) > roof.z + 0.1 || abs(at.y) > roof.w + 0.1) continue;
    if (high) return 1.0;
    float seen = between(at.x, vec2(uRim.x - roof.z, roof.z - uRim.y), soft.x) * between(at.y, vec2(uRim.z - roof.w, roof.w - uRim.w), soft.y) * (1.0 - between(at.x, uBars.xy, soft.x));
    float bar = floor((at.y + roof.w - 0.5 * (uBars.z + uBars.w)) / uPanes[i] + 0.5);
    if (bar > 0.5 && bar < 2.0 * roof.w / uPanes[i] - 0.5) seen *= 1.0 - between(at.y + roof.w - bar * uPanes[i], uBars.zw, soft.y);
    return seen;
  }
  return 0.0;
}
// The sun where a room has a mirror: what comes straight, and what comes up from a mirror floor, as from a sun as far under the floor as the
// real one is over it. For that a place on the floor has to have the sun, and nothing may stand between. Where the plates wave the light
// gathers and thins, and their joints throw lines of shadow.
vec3 sunHere(vec3 p, vec3 n, float wide, vec2 r, out float straight) {
  straight = 0.0;
  if (uSunLit.g <= 0.0) return vec3(0.0);
  vec3 s = uSunWay;
  if (uRest > 0.5) {
    vec3 a = normalize(cross(s, vec3(0.0, 1.0, 0.0))), b = cross(a, s);
    float round_ = 6.2831853 * r.y;
    s = normalize(s + ${f(SUN_DISC)} * sqrt(r.x) * (cos(round_) * a + sin(round_) * b));
  }
  vec3 down = vec3(s.x, -s.y, s.z);
  float up = 0.0, on = 0.0, back = 0.0, facing = dot(n, uSunWay), under = p.y > 0.002 && uMirror[0].a > 0.5 ? dot(n, down) : 0.0, far = p.y / s.y, blur = wide + ${f(2 * SUN_DISC)} * far, waves = 1.0;
  vec3 q = vec3(p.x + down.x * far, 0.0, p.z + down.z * far);
  if (facing > 0.0) straight = facing * roofLets(p, wide, up);
  if (under > 0.0) {
    back = under * roofLets(q, blur, on);
    vec2 plate = vec2(${PLATES.floor.map(f).join(", ")}), at = mod(q.xz + vec2(0.0, 0.55), plate), line = onLine(min(at, plate - at), ${f(1.6 * JOINT)}, vec2(1.4 * blur));
    waves = (1.0 - 0.9 * max(line.x, line.y)) * (1.0 + 0.32 * min(far / 3.0, 1.0) * (noise(vec3(q.xz * 3.1, 8.0)) + 0.6 * noise(vec3(q.xz * 7.7, 9.0)) - 0.8));
  }
  bool side = false;
#ifdef GARDEN
  // What does not come by the roof may come by a window (windows.ts), which looks for itself whether its way is clear.
  if (straight < 0.002 && facing > 0.0) { straight = facing * windowSun(p, n, ${f(SUN_DISC)}, wide, r); up = 0.0; }
  if (back < 0.002 && under > 0.0) { back = under * windowSun(q, vec3(0.0, 1.0, 0.0), ${f(SUN_DISC)}, blur, r); side = true; }
#endif
  back *= waves;
  // Up to the roof from here; down to the floor; and from there up to the roof.
  for (int i = 0; i < 3; i++) {
    if ((i == 0 ? straight : back) < 0.002 || i == 2 && side) continue;
    float most = i == 0 ? up : i == 1 ? far - 0.004 : on;
    Met met;
    if (most > 0.002 && meets(i == 2 ? q + vec3(0.0, 0.0008, 0.0) : p + n * 0.0008, i == 1 ? down : s, most, true, met)) { if (i == 0) straight = 0.0; else back = 0.0; }
  }
  return vec3(straight) + uMirror[0].rgb * back;
}
#else
const int GOES = ${BOUNCES.plain};
int mirrorOf(int stuff, vec3 p, vec3 n) { return -1; }
vec3 skySeen(vec3 d) { return skyAt(d); }
#ifdef GARDEN
vec3 gardenSeen(vec3 p, vec3 d, int by) { return gardenAt(p, d, uDot); }
#endif
float insideOf(Met met, vec3 q, vec3 d, float one, out vec3 past) { past = q; return 1.0; }
Plate plateOf(int mirror, vec3 p, vec3 n, float c, vec2 foot, bool near) { return Plate(n, vec3(0.0), 0.0); }
vec3 sunHere(vec3 p, vec3 n, float wide, vec2 r, out float straight) { straight = sunAt(p, n, wide, r); return vec3(straight); }
#endif
`;
