// The dark joint at the foot of a wall, as a walk shows it (D1080). Part of `photo-shaders.ts`.

import { JOINT } from "../solid";
import { f } from "./words";

/** A look that ends in the joint starts anew so far before the wall, and so high over the joint. */
const BEFORE = { off: 0.05, over: 0.004 };

export const FOOT = /* glsl */ `
const float JOINT_HIGH = ${f(JOINT.high)};
// How much of a dot that is so high on a wall, its middle y over the floor, the joint fills.
float jointShare(float y, float high) { return clamp((min(y + 0.5 * high, JOINT_HIGH) - max(y - 0.5 * high, 0.0)) / high, 0.0, 1.0); }
// On the move a dot looks once, and a line thinner than a dot would break up into dashes. So the joint is told by how much of a dot it fills, on the wall over it and on the floor
// before it as well. y: how high the look d passes the wall's face, which faces n; wide: how much is looked at as one.
float jointIn(float y, vec3 d, vec3 n, float wide) {
  float steep = d.y / min(dot(d, n), -0.02);
  return jointShare(y, max(wide, 1e-4) * sqrt(1.0 + steep * steep));
}
// The same for a look that ends at p in the joint's dark back.
float jointAt(vec3 p, vec3 d, vec3 n, float wide) { return jointIn(p.y + ${f(JOINT.deep)} * d.y / min(dot(d, n), -0.02), d, n, wide); }
// The same for one that ends on the floor: n is the way the wall faces that it would have met further on. In the passage there is none.
float jointBefore(vec3 p, vec3 d, float wide, out vec3 n) {
  vec4 room = wallsAt(p);
  vec2 way = d.xz + vec2(equal(d.xz, vec2(0.0))) * 1e-6, t = vec2((way.x > 0.0 ? room.y : room.x) - p.x, (way.y > 0.0 ? room.w : room.z) - p.z) / way;
  bool first = t.x < t.y;
  n = first ? vec3(-sign(way.x), 0.0, 0.0) : vec3(0.0, 0.0, -sign(way.y));
  float far = min(t.x, t.y);
  return far < 0.0 ? 0.0 : jointIn(far * d.y, d, n, wide);
}
// Where to look for the wall over the joint, from before it.
vec3 overJoint(vec3 p, vec3 n) { return vec3(p.x, JOINT_HIGH + ${f(BEFORE.over)}, p.z) + ${f(BEFORE.off)} * n; }
`;
