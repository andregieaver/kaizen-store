// The service door (D1080): what of it is not in its pieces. Part of `photo-shaders.ts`.

import { HANDLE, LEAF, PIN } from "../solid";
import { f } from "./words";

const [HALF, HIGH, BROAD, OVER] = [LEAF.wide / 2, LEAF.high, LEAF.wide / 2 + LEAF.frame, LEAF.high + LEAF.frame];
/** The middle of the handle's bar, from the leaf's middle towards the lock (`doorHandle` in `solid.ts`). */
const BAR = HALF - LEAF.in - HANDLE.long / 2;

export const DOOR = /* glsl */ `
uniform vec4 uLeaf;                  // the service door: the middle of its leaf at the foot of its wall, and the way from there to its lever (leafNumbers; none: far off)

// Where at the service door a place is: from the leaf's middle towards the lever, and over the floor. What is returned is how far it lies off the wall's face, and tells the door's parts: the
// leaf hangs behind that, and the frame stands before it.
float atDoor(vec3 p, out vec2 at) {
  vec2 off = p.xz - uLeaf.xy;
  at = vec2(dot(off, uLeaf.zw), p.y);
  return abs(off.x * uLeaf.w - off.y * uLeaf.z);
}
// How far outside of its frame a place on its wall is; nothing on the door itself, and metres on any other wall.
float besideDoor(vec2 at, float deep) { return deep < ${f(LEAF.proud + 0.001)} ? max(max(abs(at.x) - ${f(BROAD)}, at.y - ${f(OVER)}), 0.0) : 9.0; }
#if defined(LETTERS) || defined(WORK) || defined(GROUND) || defined(THINGS)
// No word and no work hangs so close to a door that its frame could throw a shadow there, and neither the floor before it nor what is screwed to it has any of that.
float pastDoor(vec3 p, vec3 n, vec3 d, float wide) { return 1.0; }
#else
// How much light from the way d comes past the door's frame and past the bar of its handle, to the wall beside it and to the leaf: both faces are plain, so it is told by where that way leaves them.
// The handle's shadow is a soft one: with several lamps over it, sharp ones would lie side by side on the leaf like bars of their own. Its neck and its end, which come back to the leaf, are in it too:
// without them the bar's would lie on the leaf like a second bar.
float pastDoor(vec3 p, vec3 n, vec3 d, float wide) {
  vec2 on;
  float deep = atDoor(p, on), out_ = dot(d, n);
  if (max(abs(on.x) - ${f(BROAD + 0.1)}, on.y - ${f(OVER + 0.02)}) > 0.0 || deep > ${f(LEAF.back + 0.001)} || abs(dot(n.xz, uLeaf.zw)) + abs(n.y) > 0.5 || out_ < 0.02) return 1.0;
  vec2 slant = vec2(dot(d.xz, uLeaf.zw), d.y) / out_, to = on + (deep + ${f(LEAF.proud)}) * slant, far = ${f(HANDLE.off)} * slant, bar = on + (deep - ${f(LEAF.back)}) * slant + far - vec2(${f(BAR)}, ${f(LEAF.lever)});
  // How far the way passes from the bar, and from the nearer of the two sticks that go from its ends to the leaf: its neck, and the other one, which stops short of it.
  vec2 leg = bar - vec2(sign(bar.x) * ${f(HANDLE.long / 2)}, 0.0);
  float back = clamp(dot(leg, far) / dot(far, far), 0.0, bar.x > 0.0 ? 1.0 : ${f(1 - HANDLE.ends / HANDLE.off)}), rod = min(length(vec2(max(abs(bar.x) - ${f(HANDLE.long / 2)}, 0.0), bar.y * inversesqrt(1.0 + slant.y * slant.y))), length(leg - far * back));
  float soft = 0.0015 + 0.5 * wide, hidden = (1.0 - smoothstep(-soft, soft, max(abs(to.x) - ${f(BROAD)}, to.y - ${f(OVER)}))) * smoothstep(-soft, soft, max(abs(to.x) - ${f(HALF)}, to.y - ${f(HIGH)}));
  return 1.0 - max(0.94 * hidden, 0.75 * (1.0 - smoothstep(${f(HANDLE.round - 0.003)} - soft, ${f(HANDLE.round + 0.003)} + soft, rod)));
}
#endif
`;

/** What is on it, told where it is looked at. After the paint's own words, which it uses. */
export const DOOR_NEAR = /* glsl */ `
// How much of what a dot shows of a piece is taken by a line along the piece's edge. off: how far inside of it the dot's middle is; w: the line's breadth; blur: the dot's.
// A dot on the edge shows only a part of the piece, and the smaller that is, the more of it is line: told without that, a line thinner than a dot is a row of dashes on the move.
float line(float off, float w, float blur) { float half_ = 0.5 * blur + 1e-5; return max(min(w, off + half_) - max(off - half_, 0.0), 0.0) / (min(abs(off), half_) + half_); }
// Sheet steel, painted where it stands: smoother than the wall, glossier and a shade off. on, deep: as atDoor tells them; thin: how broad a dot is, along the wall and up it.
void doorNear(inout Face s, vec3 p, vec3 n, vec2 on, float deep, vec2 thin, float wide) {
  vec3 a = vec3(n.z, 0.0, -n.x);
  vec2 q = vec2(dot(p, a), p.y), cloud = textureLod(uPlaster, q / 1.9 + 0.37, 3.0).ba - 0.5;
  s.tone *= vec3(0.968, 0.966, 0.96) * (1.0 + 0.06 * cloud.x);
  s.rough = min(s.rough, 0.36 + 0.10 * cloud.y);
  s.f0 = 0.04;
  s.n = n;
  // The sides of the frame, towards the leaf and towards the wall.
  if (abs(dot(n.xz, uLeaf.zw)) + abs(n.y) > 0.5) { s.tone *= 1.0 - 0.14 * exp(-p.y / 0.02); return; }
  float side = sign(on.x), toLever = sign(dot(a.xz, uLeaf.zw));
  vec2 in_ = vec2(${f(HALF)} - abs(on.x), ${f(HIGH)} - on.y);
  bool top = in_.y < in_.x, leaf = deep < ${f(LEAF.back + 0.001)};
  float rim = min(in_.x, in_.y), blur = top ? thin.y : thin.x;
  // The wall had a roller. The leaf was laid off up and down with a broad brush, and the frame along its length with a small one.
  vec2 way = top ? vec2(0.0, 1.0) : vec2(side * toLever, 0.0), lean = 0.03 * cloud + 0.035 * (texture(uPlaster, leaf ? q * vec2(0.6, 0.02) : (top ? q.yx : q) * vec2(1.6, 0.03)).r - 0.5) * (leaf ? vec2(1.0, 0.0) : abs(way));
  if (leaf) {
    // It hangs in its frame as doors do, with more air over it than beside it, and least at the lock. There a seal of black rubber shows, pressed flatter here than there, and the leaf's edge is round.
    float seal = (top ? 0.0046 : side > 0.0 ? 0.0027 : 0.0036) + 0.009 * max(textureLod(uPlaster, vec2(top ? on.x : on.y, 0.2 + 0.3 * side) / 2.3, 3.0).a - 0.5, -0.1);
    // Hands that take it by its edge, over the handle, have left a grey that comes and goes there, and rubbed it shiny.
    vec2 dent = (on - vec2(0.12, 0.74)) / 0.021;
    float rubs = step(0.0, side) * exp(-pow((on.y - 1.25) / 0.14, 2.0) - rim / 0.034) * smoothstep(0.40, 0.62, texture(uPlaster, on / vec2(0.23, 0.41)).b + 0.3 * (texture(uPlaster, on / vec2(0.9, 2.7)).g - 0.5));
    s.tone *= 1.0 - vec3(0.30, 0.31, 0.34) * rubs;
    s.rough -= 0.1 * rubs;
    // Shoes that held it open, or kicked it to, have left the grey of their rubber: two strokes of one sole, and one of another. Each sets on hard, bends a little and thins out where the shoe came away.
    for (int i = 0; i < 3; i++) {
      vec4 shoe = i == 0 ? vec4(0.235, 0.135, 0.31, 0.062) : i == 1 ? vec4(0.262, 0.112, 0.37, 0.034) : vec4(-0.13, 0.205, -2.72, 0.045);
      vec2 off = on - shoe.xy, turn = vec2(cos(shoe.z), sin(shoe.z));
      float run = dot(off, turn) / shoe.w, thick = 0.0026 * sqrt(max(1.0 - run * run, 0.0)) * (0.75 - 0.25 * run), far = abs(dot(off, vec2(-turn.y, turn.x)) - 0.12 * shoe.w * run * run);
      if (thick > 0.0) s.tone = mix(s.tone, rubOff(s.tone), (0.55 - 0.4 * run) * (1.0 - smoothstep(0.6 * thick, thick + 0.0006 + wide, far)) * min(1.0, 2.0 * thick / wide + 0.2) * clamp(0.75 + 2.2 * (texture(uPlaster, vec2(run / 11.0, far * 9.0 + shoe.x)).r - 0.5), 0.1, 1.0));
    }
    lean += 0.05 * dent * exp(-dot(dent, dent)) - 0.6 * way * line(rim - seal, 0.0018, blur);
    s.tone *= 1.0 - 0.94 * line(rim, seal, blur);
  } else {
    // The frame's face: folded round at both its edges, a little hollow between them, and welded on the slant in its corners: in one of them the paint has cracked. What was carried through has chipped it.
    vec2 hinge = abs(vec2(-on.x - ${f(HALF + PIN.out)}, abs(on.y - ${f(HIGH / 2)}) - ${f(HIGH / 2 - PIN.from)})) - vec2(${f(PIN.round)}, ${f(PIN.half)});
    float inner = line(-rim, 0.0022, blur);
    lean -= way * (0.6 * (line(${f(LEAF.frame)} + rim, 0.0022, blur) - inner) - 0.05 - ${f(0.1 / LEAF.frame)} * rim);
    float slit = abs(in_.x - in_.y) * 0.71 - 0.0009 * max(texture(uPlaster, vec2(in_.x / 2.1, 0.7)).r - 0.45, 0.0);
    s.tone *= 1.0 - 0.7 * (1.0 - smoothstep(0.0, 0.0002 + thin.x, slit)) * step(max(in_.x, in_.y), 0.0) * step(0.0, side) * min(1.0, 0.0006 / max(thin.x, 0.0006));
    s.tone = mix(s.tone, rubOff(s.tone), 0.6 * inner * smoothstep(0.78, 0.88, texture(uPlaster, vec2(on.y / 8.0, 0.31 * side)).r) * smoothstep(1.3, 0.9, on.y));
    // Its hinges are pieces of their own, of steel (PIN in solid.ts): here is only the shade they lay on the frame behind them.
    s.tone *= 1.0 - 0.5 * exp(-max(max(hinge.x, hinge.y), 0.0) / 0.0016);
  }
  s.n = normalize(n - lean.x * a - vec3(0.0, lean.y, 0.0));
}
`;
