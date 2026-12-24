// What matt paint mirrors while the visitor walks (D1080). A dark wall gives back about as much of what stands opposite as of the light that
// falls on it, and in a dark room the two are far apart: most of what stands there is dark as well. At rest rays find that out. A walk has none
// to spare for a wall, so each room is drawn once as it is seen all round from its middle, blurred as far as such paint throws it about, and a
// wall asks there for the place its look would go on to. Part of `photo-shaders.ts`; `photo.ts` draws it, over the sheet of light.
//
// The opening in the roof is the one thing that looks another from a wall than from the middle: from there it is a fifth of all there is, from high
// on a wall a slit. By day it is ten times as light as the rest, and so it laid a haze along the top of every wall. So paint has pictures of its
// own, in which the ceiling goes on over the opening, and the opening is reckoned for each place by itself, as two flat lamps (`skyward`).

import { id } from "./words";

/** How many dots each way such a picture has: all ways there are, laid out flat on a square, and a dot round it to be read between. */
export const ROUND = 32;
/** And each side of the box the room is drawn on first. */
export const ROUND_BOX = 32;
const [HALF, WIDE] = [ROUND / 2, ROUND / 2 - 1].map((v) => v.toFixed(1));
/** Beside the pictures of both rooms lie the same two, hardly blurred: so much further to the side, in halves of such a picture as `uRoundAt` has them. And beside those all four without the opening in the roof. */
const BESIDE = ((2 * ROUND) / (ROUND / 2 - 1)).toFixed(5);
/** Of what lies near to such paint, at least so much is taken from the blurred picture where it is as rough as walls are (`shut`): it is far too rough to show it sharply. */
export const BLURS = 0.5;

/** For the main shader. */
export const ROUND_SEEN = /* glsl */ `
uniform bool uRound;                 // this is that picture
uniform vec3 uMiddle[2], uReach[2];  // each room's middle, and how far off its bare walls are
uniform vec4 uRoundAt[2];            // where on the sheet of light its picture lies: the middle of that, and half its size
// What a matt surface at p mirrors along d. beside: the light around it, for the passage between the rooms has no such picture. shut: with the opening in the roof (0), or without it, and how much at
// least comes from the blurred picture.
vec3 roundSeen(vec3 p, vec3 d, float soft, vec3 beside, float shut) {
  int i = p.z < uDoor.w + 0.001 ? 1 : 0;  // the further room's wall with the passage is in that room, however it is rounded
  vec3 q = p - uMiddle[i], ends = (uReach[i] - q * sign(d)) / abs(d);
  if (uRound || abs(q.z) > uReach[i].z + 0.01) return beside;
  // Where the look ends on the bare walls, as it is seen from the middle. What lies nearer to the place than to the middle is thrown about less, seen from there: beside a dark
  // corner the wall shows the corner, and not the floor that lies in the light.
  float far = min(ends.x, min(ends.y, ends.z));
  d = q + d * far;
  far = soft * clamp(1.3 * far / length(d) - 0.3, shut, 1.0);
  d /= dot(abs(d), vec3(1.0));
  vec2 at = uRoundAt[i].xy + uRoundAt[i].zw * (d.y < 0.0 ? (1.0 - abs(d.zx)) * sign(d.xz + 1e-7) : d.xz);
  at.x += 2.0 * ${BESIDE} * ceil(shut) * uRoundAt[i].z;
  return mix(textureLod(uLight, at + vec2(uRoundAt[i].z * ${BESIDE}, 0.0), 0.0).rgb, textureLod(uLight, at, 0.0).rgb, far);
}
`;

/** For the main shader, after what it knows of lamps: what the pictures without the opening in the roof leave out. */
export const SKYWARD = /* glsl */ `
// How much of what matt paint at p sends on along v it has from the opening in the roof of the room at q, where it lies: its two halves count as a lamp each, just over the ceiling. From the passage they are
// seen through its mouth, and the further in the less of them.
float skyward(vec3 p, vec3 q, vec3 v, vec3 n, float rough, float f0) {
  vec4 roof = uRoof[uDoor.y > 0.0 && q.z < uDoor.w ? 1 : 0];
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    vec3 l = vec3(roof.x, uHigh.y + 0.1, roof.y + (float(i) - 0.5) * roof.w) - p;
    float far = dot(l, l), under = q.z == p.z ? 1.0 : smoothstep(-0.4, 0.4, uDoor.y - p.y - l.y * (q.z - p.z) / l.z);
    l *= inversesqrt(far);
    sum += under * max(l.y, 0.0) / far * sheen(v, l, n, rough * rough, f0);
  }
  return 2.0 * roof.z * roof.w * sum;
}
`;

/** Blurs the box a room was drawn on, and lays it out flat. */
export const ROUND_FRAGMENT = (pressed: string, stuffs: number) => /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform samplerCube uBox;
uniform vec4 uTone[${stuffs}];
uniform vec3 uSkyLit;
uniform float uUsual;
uniform bool uNear;                  // for what lies near to the wall: hardly blurred
uniform bool uSunny;                 // dark walls look for the sun's patches at rest (photo-shaders.ts, looked)
uniform bool uShut;                  // without the opening in the roof
uniform vec4 uHole;                  // which that is, from the middle of the room: its own middle, and half its size
uniform float uUp;                   // and how far over that the ceiling hangs
${pressed}
// One of so many ways, which go out evenly to all sides, and what is seen along one: no more of the room than lit, and of the sky than most.
vec3 wayOf(int i, int many) {
  float y = 1.0 - (2.0 * float(i) + 1.0) / float(many), turn = 2.39996323 * float(i), far = sqrt(1.0 - y * y);
  return vec3(far * cos(turn), y, far * sin(turn));
}
vec3 seen(vec3 d, float blur, float lit, float most) {
  if (uShut && d.y > 0.0) {
    // In its place goes on what the ceiling is half a metre beside it: nearer, some of the opening would come in with the blur.
    vec2 q = d.xz * uUp / d.y - uHole.xy;
    float inside = max(abs(q.x) / (uHole.z + 0.5), abs(q.y) / (uHole.w + 0.5));
    if (inside < 1.0) d = normalize(vec3(uHole.xy + q / max(inside, 1e-3), uUp).xzy);
  }
  vec4 c = textureLod(uBox, d, blur);
  return min(released(c.rgb), vec3(lit)) + min(c.a * uSkyLit, vec3(most));
}
void main() {
  // Over an edge of the square it goes on where the same edge comes back in, the other way round.
  vec2 at = (vUv * ${ROUND.toFixed(1)} - ${HALF}) / ${WIDE};
  if (abs(at.x) > 1.0) at = vec2(sign(at.x) * (2.0 - abs(at.x)), -at.y);
  if (abs(at.y) > 1.0) at = vec2(-at.x, sign(at.y) * (2.0 - abs(at.y)));
  vec3 n = vec3(at.x, 1.0 - abs(at.x) - abs(at.y), at.y);
  if (n.y < 0.0) n.xz = (1.0 - abs(n.zx)) * mix(vec2(-1.0), vec2(1.0), step(0.0, n.xz));
  n = normalize(n);
  // At rest no ray brings a dark wall more than a few times the light that lies there (photo-shaders.ts, most): what is brighter counts for as much here. But the
  // sun's patches it has in full.
  vec3 all = vec3(0.0), sum = vec3(0.0);
  for (int i = 0; i < 128; i++) all += seen(wayOf(i, 128), 2.0, 1e3, 1e3) / 128.0;
  vec4 wall = uTone[${id("wall")}];
  float dark = smoothstep(0.36, 0.46, wall.a) * smoothstep(0.36, 0.24, wall.g), most = uUsual * 2.0;
  most = mix(most, min(most, 0.01 * uUsual + 4.0 * max(all.r, max(all.g, all.b))), dark);
  float lit = uSunny && dark > 0.0 ? 1e3 : most;
  if (uNear) {
    if (uShut) {
      // As blurred as the other, but by looks of its own: from further up the box the opening would come in all the same.
      vec3 x = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), z = cross(n, x);
      for (int i = 0; i < 24; i++) sum += seen(normalize(n + 0.05 * sqrt(float(i) + 0.5) * (cos(2.39996323 * float(i)) * x + sin(2.39996323 * float(i)) * z)), 1.0, lit, most) / 24.0;
    } else sum = seen(n, 2.5, lit, most);
    outColor = vec4(sum, 1.0);
    return;
  }
  // Thrown about as the rays are by paint as rough as this that is looked at straight on (facet).
  float a = pow(max(wall.a, 0.35), 4.0), much = 0.0;
  for (int i = 0; i < 512; i++) {
    vec3 d = wayOf(i, 512);
    float c = max(dot(n, d), 0.0), k = (0.5 + 0.5 * c) * (a - 1.0) + 1.0, counts = c / ((c + sqrt(a + (1.0 - a) * c * c)) * k * k);
    sum += counts * seen(d, 1.0, lit, most);
    much += counts;
  }
  outColor = vec4(sum / much, 1.0);
}`;
