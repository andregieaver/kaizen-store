// What matt paint mirrors while the visitor walks (D1080). A dark wall gives back about as much of what stands opposite as of the light that
// falls on it, and in a dark room the two are far apart: most of what stands there is dark as well. At rest rays find that out. A walk has none
// to spare for a wall, so each room is drawn once as it is seen all round from its middle, blurred as far as such paint throws it about, and a
// wall asks there for the place its look would go on to. Part of `photo-shaders.ts`; `photo.ts` draws it, over the sheet of light.

import { id } from "./words";

/** How many dots each way such a picture has: all ways there are, laid out flat on a square, and a dot round it to be read between. */
export const ROUND = 32;
/** And each side of the box the room is drawn on first. */
export const ROUND_BOX = 32;
const [HALF, WIDE] = [ROUND / 2, ROUND / 2 - 1].map((v) => v.toFixed(1));
/** Beside the pictures of both rooms lie the same two, hardly blurred: so much further to the side, in halves of such a picture as `uRoundAt` has them. */
const BESIDE = ((2 * ROUND) / (ROUND / 2 - 1)).toFixed(5);

/** For the main shader. */
export const ROUND_SEEN = /* glsl */ `
uniform bool uRound;                 // this is that picture
uniform vec3 uMiddle[2], uReach[2];  // each room's middle, and how far off its bare walls are
uniform vec4 uRoundAt[2];            // where on the sheet of light its picture lies: the middle of that, and half its size
// What a matt surface at p mirrors along d. beside: the light around it, for the passage between the rooms has no such picture.
vec3 roundSeen(vec3 p, vec3 d, float soft, vec3 beside) {
  int i = p.z < uDoor.w + 0.001 ? 1 : 0;  // the further room's wall with the passage is in that room, however it is rounded
  vec3 q = p - uMiddle[i], ends = (uReach[i] - q * sign(d)) / abs(d);
  if (uRound || abs(q.z) > uReach[i].z + 0.01) return beside;
  // Where the look ends on the bare walls, as it is seen from the middle. What lies nearer to the place than to the middle is thrown about less, seen from there: beside a dark
  // corner the wall shows the corner, and not the floor that lies in the light.
  float far = min(ends.x, min(ends.y, ends.z));
  d = q + d * far;
  far = soft * clamp(1.3 * far / length(d) - 0.3, 0.0, 1.0);
  d /= dot(abs(d), vec3(1.0));
  vec2 at = uRoundAt[i].xy + uRoundAt[i].zw * (d.y < 0.0 ? (1.0 - abs(d.zx)) * sign(d.xz + 1e-7) : d.xz);
  return mix(textureLod(uLight, at + vec2(uRoundAt[i].z * ${BESIDE}, 0.0), 0.0).rgb, textureLod(uLight, at, 0.0).rgb, far);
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
${pressed}
// One of so many ways, which go out evenly to all sides, and what is seen along one: no more of the room than lit, and of the sky than most.
vec3 wayOf(int i, int many) {
  float y = 1.0 - (2.0 * float(i) + 1.0) / float(many), turn = 2.39996323 * float(i), far = sqrt(1.0 - y * y);
  return vec3(far * cos(turn), y, far * sin(turn));
}
vec3 seen(vec3 d, float blur, float lit, float most) {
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
    outColor = vec4(seen(n, 2.5, lit, most), 1.0);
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
