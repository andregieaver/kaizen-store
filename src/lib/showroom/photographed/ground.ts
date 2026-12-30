// The lawn at the foot of the terrace in the sunny court (D1080). Its camera stood on a path, five metres from where that lawn begins now, and saw it aslant: a dot of the photograph is as
// long as a finger there, seen from close to the glass. So what the same camera saw at its own foot lies over it, from straight above (`services/light/outside/foot.py`), as light and as green
// or as dry as the photograph is at each place, and on it leaves as thick as the photograph has them. It gives way blade by blade to the photograph where that is as fine as a screen.

import { EDGE, GARDEN, HEAD, LAWN } from "./outdoors";

/** How wide the picture is, in metres, and how far past the terrace's edge it goes. */
export const TILE = 3, REACH = 8;

/** `sheet`: how the leaves lie in their picture (`SHEET` in `terrace.ts`). */
export const ground = (sheet: { across: number; wide: number; high: number }) => /* glsl */ `${HEAD}
${GARDEN}
uniform sampler2D uGround, uLeaves;
const vec3 GREEN = vec3(0.253, 0.266, 0.090), SEEN = vec3(0.25, 0.65, 0.1);
// What the photograph has there, without what its lens threw over its darkest places (garden.ts).
vec3 photo_(vec2 ways, float soft) {
  vec3 c = pressed(garden(ways, soft));
  c = max(c - vec3(0.010, 0.010, 0.012), 0.3 * c);
  return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.02);
}
// By how much a place is redder and paler than the greenest grass in the sun.
float other(vec3 c) { return max(c.r / max(c.g, 1e-3) - 0.80, 0.0) + max(c.b / max(c.g, 1e-3) - 0.41, 0.0); }
// How much of a place is leaves, by how much redder, paler and brighter it is than the lawn about it; and how brown those are.
vec2 strewn(vec3 c, vec3 lawn) {
  vec3 more = max(c / max(c.g, 1e-3) - lawn / max(lawn.g, 1e-3), 0.0);
  return vec2(0.012 + 0.988 * smoothstep(0.06, 0.36, 1.2 * more.r + 1.5 * more.b + min(0.5 * max(dot(c, SEEN) / dot(lawn, SEEN) - 1.15, 0.0), 0.3)), smoothstep(0.03, 0.35, more.r - 0.7 * more.b));
}
vec2 ways_(vec2 p) { vec3 to = vec3(p.x, ${LAWN.toFixed(3)}, p.y) - uStand.xyz; return degrees(vec2(atan(to.z, to.x), atan(to.y, length(to.xz)))); }
// The leaf of a sheet's cell at a place in it, from -0.5 to 0.5 each way.
vec4 leaf_(float cell, vec2 at, vec2 right, vec2 down) {
  const vec2 SIZE = vec2(${sheet.wide.toFixed(6)}, ${sheet.high.toFixed(6)});
  return textureGrad(uLeaves, (vec2(mod(cell, ${sheet.across.toFixed(1)}), floor(cell / ${sheet.across.toFixed(1)})) + clamp(at, -0.49, 0.49) + 0.5) * SIZE, right * SIZE, down * SIZE);
}
void main() {
  // How much of its picture a dot takes is asked for before anything is left out: after that, and inside a branch, some graphics cards answer with nonsense.
  vec2 p = vPlace.xz, right = dFdx(p), down = dFdy(p);
  // On a walk a place has one look: read as fine as a dot, blades and small leaves would glitter.
  right *= 1.3;
  down *= 1.3;
  float past = max(p.x - ${EDGE.x.toFixed(3)}, p.y - ${EDGE.z.toFixed(3)});
  vec2 ways = ways_(p);
  vec3 there = photo_(ways, 4.0);
  // The finer the photograph, the sooner it takes over. Paving, and what stands on the lawn, stay what they are.
  float left = min(${(REACH - 1).toFixed(1)} - 4.0 * max(uFine, 0.0) + 2.0 * (even(p * 0.6 + 21.0) - 0.5) - past, min(p.y + 9.0 + 1.5 * even(p * 0.9), 3.0 * smoothstep(1.4, 1.8, max(there.r, there.g) / max(there.b, 1e-3))));
  if (left < 0.2) discard;
  // It lies as it lay under the camera, so that the sun in it comes from where the sun here does. Laid twice, the second time moved on, in patches of some two metres: nobody shall find a place in it again.
  const mat2 LAID = mat2(0.988, -0.156, -0.156, -0.988) / ${TILE.toFixed(1)};
  mat2 laid = LAID * mat2(cos(uTurn), sin(uTurn), -sin(uTurn), cos(uTurn));
  vec2 q = laid * p, x = laid * right, y = laid * down;
  vec3 c = mix(textureGrad(uGround, q, x, y).rgb, textureGrad(uGround, q + vec2(0.37, 0.61), x, y).rgb, smoothstep(0.47, 0.53, 0.65 * even(p * 0.55 + 3.0) + 0.35 * even(p * 2.1 + 9.0)));
  // The grass is lit as the photograph's grass is, without what its leaves throw back: that of the greenest places round about counts most, and none on the other side of a shadow's edge.
  vec4 lawn = vec4(0.0);
  float here = log(max(dot(there, SEEN), 1e-4));
  for (int k = 0; k < 5; k++) {
    vec3 beside = photo_(ways + (k == 0 ? vec2(0.0) : vec2(1.5, 0.35) * vec2(cos(1.5708 * float(k) + 0.8), sin(1.5708 * float(k) + 0.8))), 3.4);
    lawn += vec4(beside, 1.0) * exp(-9.0 * other(beside) - 5.0 * max(abs(log(max(dot(beside, SEEN), 1e-4)) - here) - 0.3, 0.0));
  }
  lawn /= max(lawn.a, 1e-6);
  // Where they lie as a carpet there is no green place about: what is under them is grass all the same, and darker.
  lawn.rb = min(lawn.rb, vec2(0.96, 0.43) * lawn.g);
  lawn.rgb *= 1.0 - 0.15 * strewn(there, lawn.rgb).x;
  float high = dot(c, SEEN) / dot(GREEN, SEEN);
  // From aslant grass is paler, and less dark between its blades, than from above.
  c = GREEN * pow(c / GREEN, vec3(0.85));
  // Its leaves, in five layers: each lies in a square of its own, or none does, by how thick they lie there, and is brown where those of the photograph are.
  float on = 0.0;
  for (int k = 0; k < 5; k++) {
    float n = float(k), turn = 0.4 + 1.1 * n, size = 0.14 + 0.012 * n;
    mat2 net = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
    vec2 o = net * p / size + 17.0 * n, cell = floor(o), middle = cell + 0.5 + 0.2 * (vec2(chance(cell + 3.1), chance(cell + 7.7)) - 0.5);
    float wide = mix(0.085, 0.165, chance(cell + 23.9)), way = 6.2832 * chance(cell + 31.7), which = floor(26.99 * chance(cell + 41.1));
    mat2 lies = mat2(cos(way), sin(way), -sin(way), cos(way)) * (1.0 / wide);
    // Dry ones have rolled up, more or less.
    lies = mat2(1.0, 0.0, 0.0, mix(1.0, 2.0, chance(cell + 53.9))) * lies;
    // Its shade falls away from the sun.
    vec2 at = lies * ((o - middle) * size), dx = lies * net * right, dy = lies * net * down, shade = lies * net * (uSun.xz / uSun.y * 0.012);
    // Most of a square is out of its leaf's reach, and is not asked what lies there.
    if (max(abs(at.x), abs(at.y)) > 0.5 + max(abs(shade.x), abs(shade.y))) continue;
    vec2 lie = strewn(photo_(ways_((middle - 17.0 * n) * size * net), 4.0), lawn.rgb);
    if (chance(cell + 0.5) > lie.x) continue;
    float own = chance(cell + 11.3), brown = step(chance(cell + 61.7), 0.3 + 0.65 * lie.y);
    c *= 1.0 - 0.32 * leaf_(which, at + shade, 3.0 * dx + vec2(0.05, 0.0), 3.0 * dy + vec2(0.0, 0.05)).a;
    vec4 t = leaf_(which, at, dx, dy);
    // Blades stand up through it here and there.
    float a = smoothstep(0.25, 0.75, t.a) * smoothstep(0.0, 0.12, 1.55 - high + 0.35 * own);
    // Fresh ones are yellow, then they are pale, and at last brown; each is bent, and has a lighter side.
    vec3 tint = brown > 0.5 ? mix(vec3(0.60, 0.27, 0.15), vec3(1.12, 0.56, 0.36), own) : mix(vec3(1.05, 0.80, 0.18), vec3(1.08, 0.92, 0.64), smoothstep(0.3, 0.5, own));
    float bright = clamp(dot(t.rgb, SEEN) / (which < 23.5 ? 0.27 : 0.14), 0.4, 1.6) * (1.0 + 0.3 * at.y * (way - 3.14));
    c = mix(c, tint * bright, a);
    on = max(on, a);
  }
  // As light as the photograph is there, and the grass of its hue.
  float light = dot(lawn.rgb, SEEN) / dot(GREEN, SEEN);
  c *= mix(vec3(light), lawn.rgb / GREEN, 1.0 - on);
  // Leaves and the tips of the grass go on a little farther than what is dark between them.
  float a = smoothstep(0.0, 0.35, left / 2.0 - 0.5 + 0.35 * clamp(high - 0.6, 0.0, 1.0) + 0.3 * on - 0.3);
  if (a < 0.01) discard;
  // At the kerb it has gone in places, and the earth is bare. The terrace's step keeps some of the sky from it.
  float earth = 0.012 + 0.10 * pow(even(p * 3.7 + 2.0), 2.5) + 0.03 * (even(p * 23.0) - 0.5);
  c = mix(dot(lawn.rgb, SEEN) * vec3(0.95, 0.75, 0.5) * (0.55 + 0.6 * even(p * 70.0) * even(p * 29.0 + 5.0)), c, smoothstep(-0.012, 0.012, past - earth));
  c *= 1.0 - 0.45 * exp(-max(past, 0.0) / 0.11);
  outColor = vec4(pressed(c) * a, a);
}`;
